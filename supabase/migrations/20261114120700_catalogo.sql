-- Gravar produtos, clientes e categorias.
--
-- As politicas ja deixam o dono e o gerente escrever nestas tabelas
-- directamente, mas um produto nao e uma linha: e a linha mais os seus
-- niveis de venda mais o movimento de abertura. Gravar isso pelo PostgREST
-- seriam tres pedidos sem transacao entre eles -- e um produto com niveis a
-- meio e pior do que um produto que nao se gravou.

-- --------------------------------------------------------------- produtos

create or replace function public.gravar_produto(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja      uuid := public.current_tenant();
    produto   public.products;
    e_novo    boolean;
    niveis    jsonb := coalesce(pedido->'niveis', '[]'::jsonb);
    nivel     jsonb;
    nomes     text[] := '{}';
    nome_n    text;
    mantidos  uuid[] := '{}';
    nivel_id  uuid;
    abertura  numeric;
    ordem     integer := 0;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem no catalogo.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- No maximo tres niveis, e sem dois com o mesmo nome. Um produto com
    -- "Grade" e "grade" da duas linhas iguais no ecra do balcao.
    if jsonb_array_length(niveis) > 3 then
        perform public.recusar('NIVEIS_INVALIDOS',
            'Um produto pode ter no maximo 3 niveis de venda.');
    end if;
    if jsonb_array_length(niveis) = 0 then
        perform public.recusar('NIVEIS_INVALIDOS',
            'Um produto tem de ter pelo menos um nivel de venda.');
    end if;
    for nivel in select value from jsonb_array_elements(niveis) value
    loop
        nome_n := lower(btrim(nivel->>'nome'));
        if nome_n = any(nomes) then
            perform public.recusar('NIVEIS_INVALIDOS',
                format('Ha dois niveis com o nome "%s".', btrim(nivel->>'nome')));
        end if;
        nomes := nomes || nome_n;
    end loop;

    e_novo := nullif(pedido->>'id', '') is null;

    if e_novo then
        insert into public.products (tenant_id, name, base_unit, low_stock,
                                     category_id, active)
        values (loja, btrim(pedido->>'nome'), btrim(pedido->>'unidadeBase'),
                coalesce((pedido->>'stockMinimo')::numeric, 0),
                nullif(pedido->>'categoriaId', '')::uuid, true)
        returning * into produto;
    else
        update public.products
           set name = btrim(pedido->>'nome'),
               base_unit = btrim(pedido->>'unidadeBase'),
               low_stock = coalesce((pedido->>'stockMinimo')::numeric, 0),
               category_id = nullif(pedido->>'categoriaId', '')::uuid,
               updated_at = now()
         where id = (pedido->>'id')::uuid and tenant_id = loja
        returning * into produto;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', pedido->>'id'));
        end if;
    end if;

    -- Os niveis: os que vem com id sao os que ficam, os que vem sem id sao
    -- novos, e os que ca estavam e nao vieram saem.
    for nivel in select value from jsonb_array_elements(niveis) value
    loop
        ordem := ordem + 1;
        nivel_id := nullif(nivel->>'id', '')::uuid;

        if nivel_id is null then
            insert into public.sale_units (tenant_id, product_id, name, factor,
                                           cost_price, sale_price, position, active)
            values (loja, produto.id, btrim(nivel->>'nome'),
                    (nivel->>'fatorBase')::numeric,
                    coalesce((nivel->>'precoCompra')::numeric, 0),
                    (nivel->>'precoVenda')::numeric, ordem, true)
            returning id into nivel_id;
        else
            update public.sale_units
               set name = btrim(nivel->>'nome'),
                   factor = (nivel->>'fatorBase')::numeric,
                   cost_price = coalesce((nivel->>'precoCompra')::numeric, 0),
                   sale_price = (nivel->>'precoVenda')::numeric,
                   position = ordem, active = true, updated_at = now()
             where id = nivel_id and product_id = produto.id;
            if not found then
                perform public.recusar('NAO_ENCONTRADO',
                    format('Nivel nao encontrado: %s.', nivel_id));
            end if;
        end if;

        mantidos := mantidos || nivel_id;
    end loop;

    -- Um nivel que ja foi usado numa venda nao se apaga: as vendas antigas
    -- apontam para ele. Desativa-se, e deixa de aparecer no balcao sem levar
    -- o historico atras.
    update public.sale_units
       set active = false, updated_at = now()
     where product_id = produto.id and not (id = any(mantidos)) and active;

    delete from public.sale_units
     where product_id = produto.id and not (id = any(mantidos)) and not active
       and not exists (select 1 from public.sale_items i where i.sale_unit_id = sale_units.id);

    -- O stock de abertura e um movimento, e e unico por produto -- ha um
    -- indice que o garante. Mudar o stock inicial e mexer nesse movimento,
    -- nao criar outro.
    abertura := nullif(pedido->>'stockInicial', '')::numeric;
    if abertura is not null then
        if abertura = 0 then
            delete from public.stock_movements
            where product_id = produto.id and kind = 'opening';
        elsif exists (select 1 from public.stock_movements
                      where product_id = produto.id and kind = 'opening') then
            update public.stock_movements
               set base_quantity = abertura
             where product_id = produto.id and kind = 'opening';
        else
            insert into public.stock_movements (id, tenant_id, product_id, kind,
                                                base_quantity, note, occurred_at, created_by)
            values (gen_random_uuid(), loja, produto.id, 'opening', abertura,
                    'Stock de arranque.', now(), auth.uid());
        end if;
    end if;

    return public.produto_por_id(produto.id);
end $fn$;

-- Desativar e reativar. Nao ha apagar: um produto apagado levava com ele as
-- vendas que o citam.
create or replace function public.mudar_estado_do_produto(produto_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem no catalogo.');
    end if;
    update public.products set active = ativo, updated_at = now()
     where id = produto_id and tenant_id = public.current_tenant();
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', produto_id));
    end if;
    return public.produto_por_id(produto_id);
end $fn$;

-- --------------------------------------------------------------- clientes

create or replace function public.gravar_cliente(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    c public.customers;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nos clientes.');
    end if;
    if nullif(btrim(pedido->>'nome'), '') is null then
        perform public.recusar('VALIDACAO', 'O nome do cliente e obrigatorio.');
    end if;

    if nullif(pedido->>'id', '') is null then
        insert into public.customers (tenant_id, name, phone, note, active)
        values (loja, btrim(pedido->>'nome'), nullif(btrim(pedido->>'telefone'), ''),
                nullif(btrim(pedido->>'nota'), ''), true)
        returning * into c;
    else
        update public.customers
           set name = btrim(pedido->>'nome'),
               phone = nullif(btrim(pedido->>'telefone'), ''),
               note = nullif(btrim(pedido->>'nota'), ''),
               updated_at = now()
         where id = (pedido->>'id')::uuid and tenant_id = loja
        returning * into c;
        if c.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Cliente nao encontrado: %s.', pedido->>'id'));
        end if;
    end if;

    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

create or replace function public.mudar_estado_do_cliente(cliente_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare c public.customers;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nos clientes.');
    end if;
    update public.customers set active = ativo, updated_at = now()
     where id = cliente_id and tenant_id = public.current_tenant()
    returning * into c;
    if c.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Cliente nao encontrado: %s.', cliente_id));
    end if;
    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

-- ------------------------------------------------------------- categorias

create or replace function public.criar_categoria(nome text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare c public.categories;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nas categorias.');
    end if;
    if nullif(btrim(nome), '') is null then
        perform public.recusar('VALIDACAO', 'O nome da categoria e obrigatorio.');
    end if;

    insert into public.categories (tenant_id, name)
    values (public.current_tenant(), btrim(nome))
    on conflict do nothing
    returning * into c;

    if c.id is null then
        select * into c from public.categories
        where tenant_id = public.current_tenant() and lower(name) = lower(btrim(nome));
    end if;

    return jsonb_build_object('id', c.id, 'nome', c.name);
end $fn$;

-- ---------------------------------------------------------- utilizadores

-- Mudar o papel e retirar ou devolver o acesso. Criar nao esta aqui: um
-- utilizador novo nasce no auth.users, e isso so a chave de servico pode
-- fazer, numa Edge Function.
create or replace function public.mudar_papel(utilizador_id uuid, papel text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    papel_bd text := case papel when 'dono' then 'owner'
                                when 'gerente' then 'manager'
                                when 'caixa' then 'cashier' end;
    donos integer;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono muda papeis.');
    end if;
    if papel_bd is null then
        perform public.recusar('VALIDACAO', format('Papel desconhecido: %s.', papel));
    end if;

    -- Uma loja sem dono e uma loja onde ninguem pode voltar a dar acesso a
    -- ninguem. O ultimo dono nao se despromove.
    if papel_bd <> 'owner' then
        select count(*) into donos from public.users
        where tenant_id = loja and role = 'owner' and active and id <> utilizador_id;
        if donos = 0 then
            perform public.recusar('ULTIMO_DONO',
                'Esta e a unica conta de dono. Promova outra pessoa primeiro.');
        end if;
    end if;

    update public.users set role = papel_bd, updated_at = now()
     where id = utilizador_id and tenant_id = loja;
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Utilizador nao encontrado: %s.', utilizador_id));
    end if;

    return (select jsonb_build_object('id', u.id, 'nome', u.name, 'papel', papel,
                                      'dono', papel_bd = 'owner', 'ativo', u.active,
                                      'email', u.email, 'criadoEm', u.created_at)
            from public.users u where u.id = utilizador_id);
end $fn$;

create or replace function public.mudar_acesso(utilizador_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    donos integer;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono da e retira acesso.');
    end if;
    if utilizador_id = auth.uid() and not ativo then
        perform public.recusar('NAO_SE_PODE_REMOVER',
            'Nao se pode retirar o acesso a si proprio.');
    end if;

    if not ativo then
        select count(*) into donos from public.users
        where tenant_id = loja and role = 'owner' and active and id <> utilizador_id;
        if donos = 0 then
            perform public.recusar('ULTIMO_DONO',
                'Esta e a unica conta de dono com acesso.');
        end if;
    end if;

    update public.users set active = ativo, updated_at = now()
     where id = utilizador_id and tenant_id = loja;
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Utilizador nao encontrado: %s.', utilizador_id));
    end if;

    return (select jsonb_build_object('id', u.id, 'nome', u.name,
                'papel', case u.role when 'owner' then 'dono'
                                     when 'manager' then 'gerente' else 'caixa' end,
                'dono', u.role = 'owner', 'ativo', u.active,
                'email', u.email, 'criadoEm', u.created_at)
            from public.users u where u.id = utilizador_id);
end $fn$;

grant execute on function
    public.gravar_produto(jsonb), public.mudar_estado_do_produto(uuid, boolean),
    public.gravar_cliente(jsonb), public.mudar_estado_do_cliente(uuid, boolean),
    public.criar_categoria(text),
    public.mudar_papel(uuid, text), public.mudar_acesso(uuid, boolean)
    to authenticated;

-- ------------------------------------------------- o que o adaptador pediu

-- Escrever o adaptador do frontend mostrou tres caminhos que nenhuma funcao
-- servia. Ficam aqui, com o resto do catalogo, em vez de num ficheiro novo.

create or replace function public.cliente_por_id(cliente_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare c public.customers;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    select * into c from public.customers
    where id = cliente_id and tenant_id = public.current_tenant();
    if c.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Cliente nao encontrado: %s.', cliente_id));
    end if;
    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

create or replace function public.historico_de_caixa(limite integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('O historico da caixa e do dono.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note,
            'estado', case when s.closed_at is not null then 'fechada'
                           when s.expires_at <= now() then 'expirada'
                           else 'aberta' end,
            'vendas', (select count(*) from public.sales v where v.cash_session_id = s.id),
            'total', (select coalesce(sum(v.total), 0) from public.sales v
                      where v.cash_session_id = s.id and v.status = 'completed'))
            order by s.opened_at desc)
        from (select * from public.cash_sessions
              where tenant_id = public.current_tenant()
              order by opened_at desc limit limite) s
    ), '[]'::jsonb);
end $fn$;

-- O CSV das vendas. Era um endpoint que devolvia um ficheiro; aqui devolve o
-- texto, e o telemovel e que o transforma em descarga. Mudar isso evita ter
-- de assinar um pedido de download a parte, que com um token no cabecalho
-- nao se faz com um simples link.
create or replace function public.vendas_em_csv(de timestamptz, ate timestamptz)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare linhas text;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A exportacao e do dono.');
    end if;

    select string_agg(
        concat_ws(';', v.number, to_char(v.sold_at, 'YYYY-MM-DD HH24:MI'),
                  public.forma_nome(v.payment_method),
                  public.estado_para_api(v.status),
                  replace(coalesce(c.name, ''), ';', ','),
                  replace(v.subtotal::text, '.', ','),
                  replace(v.discount::text, '.', ','),
                  replace(v.total::text, '.', ',')),
        E'\n' order by v.number)
      into linhas
    from public.sales v
    left join public.customers c on c.id = v.customer_id
    where v.tenant_id = public.current_tenant()
      and v.sold_at >= de and v.sold_at < ate;

    -- Ponto e virgula e virgula decimal: e o que o Excel em portugues abre
    -- sem perguntar nada a ninguem.
    return 'Numero;Data;Forma;Estado;Cliente;Subtotal;Desconto;Total' ||
           coalesce(E'\n' || linhas, '');
end $fn$;

grant execute on function public.cliente_por_id(uuid),
                          public.historico_de_caixa(integer),
                          public.vendas_em_csv(timestamptz, timestamptz)
    to authenticated;
