-- As leituras, na forma que os ecras ja esperam.
--
-- Podia-se ler as tabelas directamente pelo PostgREST e remendar a forma em
-- TypeScript. Nao se faz aqui, por uma razao: um Produto junta o produto, os
-- seus niveis, o stock atual (que e uma vista) e o stock de abertura (que e
-- um movimento), e ainda calcula se esta abaixo do minimo. Sao quatro
-- tabelas e uma conta. Isso em TypeScript seria logica de negocio no
-- telemovel, sem nada a prova-la; aqui e SQL, e o mesmo arnes que testa as
-- vendas testa isto.
--
-- Os nomes dos campos sao os que o frontend ja usa. Nao e cosmetica: e o que
-- permite trocar o motor sem mexer nos 177 sitios que chamam a API.

-- A forma Pagina<T> que todas as listas devolvem.
create or replace function public.pagina(conteudo jsonb, pagina integer,
                                         tamanho integer, total bigint)
returns jsonb language sql immutable as $fn$
    select jsonb_build_object(
        'conteudo', coalesce(conteudo, '[]'::jsonb),
        'pagina', pagina,
        'tamanho', tamanho,
        'total', total,
        'totalPaginas', case when tamanho > 0
                             then ceil(total::numeric / tamanho)::int else 0 end)
$fn$;

-- --------------------------------------------------------------------- eu

-- O /me. Devolve o perfil de quem esta a falar, ou nulo se a conta ja nao
-- tem acesso a loja -- e o ecra sabe ler isso como "a sessao nao serve".
create or replace function public.eu()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', u.id, 'nome', u.name,
        'papel', case u.role when 'owner' then 'dono'
                             when 'manager' then 'gerente'
                             else 'caixa' end,
        'dono', u.role = 'owner',
        'ativo', u.active,
        'criadoEm', u.created_at,
        -- A loja vai junto: o ecra precisa do nome e da hora de fecho, e
        -- assim nao gasta um segundo pedido so para os ir buscar.
        'loja', (select jsonb_build_object('id', t.id, 'nome', t.name,
                            'estado', t.status, 'minutoDeFecho', t.session_end_minute)
                 from public.tenants t where t.id = u.tenant_id)
    )
    from public.users u where u.id = auth.uid() and u.active
$fn$;

-- ---------------------------------------------------------------- produtos

create or replace function public.produto_em_json(p public.products)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', p.id,
        'nome', p.name,
        'categoriaId', p.category_id,
        'categoriaNome', (select c.name from public.categories c where c.id = p.category_id),
        'unidadeBase', p.base_unit,
        'stockMinimo', p.low_stock,
        'ativo', p.active,
        'criadoEm', p.created_at,
        -- O stock de abertura e um movimento, nao uma coluna: desde a V6 que
        -- o stock inicial e a primeira linha do livro, como todas as outras.
        'stockInicial', coalesce((select m.base_quantity from public.stock_movements m
                                  where m.product_id = p.id and m.kind = 'opening'), 0),
        'stockAtual', coalesce((select s.quantity from public.current_stock s
                                where s.product_id = p.id), 0),
        'abaixoDoMinimo', coalesce((select s.quantity from public.current_stock s
                                    where s.product_id = p.id), 0) <= p.low_stock,
        'niveis', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', u.id, 'nome', u.name, 'fatorBase', u.factor,
                'precoCompra', u.cost_price, 'precoVenda', u.sale_price,
                'ordem', u.position) order by u.position, u.factor)
            from public.sale_units u where u.product_id = p.id and u.active
        ), '[]'::jsonb)
    )
$fn$;

create or replace function public.listar_produtos(
    q text default null, categoria_id uuid default null,
    ativos boolean default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select count(*) into total from public.products p
    where p.tenant_id = loja
      and (q is null or p.name ilike '%' || q || '%')
      and (categoria_id is null or p.category_id = categoria_id)
      and (ativos is null or p.active = ativos);

    select jsonb_agg(public.produto_em_json(p) order by p.name) into linhas
    from (
        select * from public.products p
        where p.tenant_id = loja
          and (q is null or p.name ilike '%' || q || '%')
          and (categoria_id is null or p.category_id = categoria_id)
          and (ativos is null or p.active = ativos)
        order by p.name
        limit tamanho offset pagina * tamanho
    ) p;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.produto_por_id(produto_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare p public.products;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    select * into p from public.products
    where id = produto_id and tenant_id = public.current_tenant();
    if p.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', produto_id));
    end if;
    return public.produto_em_json(p);
end $fn$;

-- -------------------------------------------------------------- categorias

create or replace function public.listar_categorias()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name)
                              order by c.name), '[]'::jsonb)
    from public.categories c
    where c.tenant_id = public.current_tenant() and public.is_manager()
$fn$;

-- ---------------------------------------------------------------- clientes

create or replace function public.listar_clientes(
    q text default null, ativos boolean default null,
    pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select count(*) into total from public.customers c
    where c.tenant_id = loja
      and (q is null or c.name ilike '%' || q || '%' or c.phone ilike '%' || q || '%')
      and (ativos is null or c.active = ativos);

    select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.name, 'telefone', c.phone, 'nota', c.note,
        'ativo', c.active, 'criadoEm', c.created_at) order by c.name) into linhas
    from (
        select * from public.customers c
        where c.tenant_id = loja
          and (q is null or c.name ilike '%' || q || '%' or c.phone ilike '%' || q || '%')
          and (ativos is null or c.active = ativos)
        order by c.name
        limit tamanho offset pagina * tamanho
    ) c;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

-- ------------------------------------------------------------------- stock

create or replace function public.listar_stock(
    apenas_ativos boolean default true, abaixo_do_minimo boolean default false,
    q text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('O stock e do dono e do gerente.');
    end if;

    select count(*) into total
    from public.products p
    join public.current_stock s on s.product_id = p.id
    where p.tenant_id = loja
      and (apenas_ativos = false or p.active)
      and (q is null or p.name ilike '%' || q || '%')
      and (abaixo_do_minimo = false or s.quantity <= p.low_stock);

    select jsonb_agg(jsonb_build_object(
        'produtoId', t.id, 'nome', t.nome, 'unidadeBase', t.unidade,
        'stock', t.stock, 'stockMinimo', t.minimo,
        'abaixoDoMinimo', t.abaixo, 'ativo', t.ativo) order by t.nome) into linhas
    from (
        select p.id, p.name as nome, p.base_unit as unidade, s.quantity as stock,
               p.low_stock as minimo, s.quantity <= p.low_stock as abaixo, p.active as ativo
        from public.products p
        join public.current_stock s on s.product_id = p.id
        where p.tenant_id = loja
          and (apenas_ativos = false or p.active)
          and (q is null or p.name ilike '%' || q || '%')
          and (abaixo_do_minimo = false or s.quantity <= p.low_stock)
        order by p.name
        limit tamanho offset pagina * tamanho
    ) t;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.movimentos_do_produto(
    produto_id uuid, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('O livro de stock e do dono e do gerente.');
    end if;

    select count(*) into total from public.stock_movements
    where product_id = produto_id and tenant_id = loja;

    select jsonb_agg(public.movimento_em_json(m) order by m.occurred_at desc) into linhas
    from (
        select * from public.stock_movements
        where product_id = produto_id and tenant_id = loja
        order by occurred_at desc
        limit tamanho offset pagina * tamanho
    ) m;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

-- ------------------------------------------------------------------ vendas

create or replace function public.listar_vendas(
    de timestamptz default null, ate timestamptz default null,
    estado text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    estado_bd text := case estado when 'ativa' then 'completed'
                                  when 'cancelada' then 'cancelled' end;
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*) into total from public.sales v
    where v.tenant_id = loja
      and (de is null or v.sold_at >= de)
      and (ate is null or v.sold_at < ate)
      and (estado_bd is null or v.status = estado_bd);

    select jsonb_agg(public.venda_em_json(v) order by v.sold_at desc) into linhas
    from (
        select * from public.sales v
        where v.tenant_id = loja
          and (de is null or v.sold_at >= de)
          and (ate is null or v.sold_at < ate)
          and (estado_bd is null or v.status = estado_bd)
        order by v.sold_at desc
        limit tamanho offset pagina * tamanho
    ) v;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.venda_por_id(venda_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare v public.sales;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;
    select * into v from public.sales
    where id = venda_id and tenant_id = public.current_tenant();
    if v.id is null then
        perform public.recusar('NAO_ENCONTRADO', format('Venda nao encontrada: %s.', venda_id));
    end if;
    return public.venda_em_json(v);
end $fn$;

create or replace function public.resumo_de_vendas(de timestamptz, ate timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    quantas bigint; recebido numeric; canceladas bigint;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*), coalesce(sum(total), 0) into quantas, recebido
    from public.sales
    where tenant_id = loja and status = 'completed'
      and sold_at >= de and sold_at < ate;

    select count(*) into canceladas
    from public.sales
    where tenant_id = loja and status = 'cancelled'
      and sold_at >= de and sold_at < ate;

    return jsonb_build_object(
        'quantas', quantas,
        'recebido', recebido,
        'media', case when quantas = 0 then 0 else round(recebido / quantas, 2) end,
        'canceladas', canceladas);
end $fn$;

-- ----------------------------------------------------------- utilizadores

create or replace function public.listar_perfis()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare linhas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A equipa e do dono.');
    end if;

    select jsonb_agg(jsonb_build_object(
        'id', u.id, 'nome', u.name,
        'papel', case u.role when 'owner' then 'dono'
                             when 'manager' then 'gerente' else 'caixa' end,
        'dono', u.role = 'owner', 'ativo', u.active,
        'email', u.email, 'criadoEm', u.created_at) order by u.name) into linhas
    from public.users u where u.tenant_id = public.current_tenant();

    return public.pagina(linhas, 0, 100,
        (select count(*) from public.users where tenant_id = public.current_tenant()));
end $fn$;

-- ------------------------------------------------------- a sessao de caixa

-- O estado e decidido aqui e nao no telemovel: comparar datas contra o
-- relogio de um telemovel e deixar a caixa depender de quem acertou as
-- horas. 'aberta', 'expirada' ou 'fechada' chega feito.
create or replace function public.sessao_de_caixa()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare s public.cash_sessions;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select * into s from public.cash_sessions
    where tenant_id = public.current_tenant()
    order by opened_at desc limit 1;

    if s.id is null then
        return jsonb_build_object('estado', 'fechada', 'sessao', null);
    end if;

    return jsonb_build_object(
        'estado', case when s.closed_at is not null then 'fechada'
                       when s.expires_at <= now() then 'expirada'
                       else 'aberta' end,
        'sessao', jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note));
end $fn$;

grant execute on function
    public.eu(), public.produto_em_json(public.products),
    public.listar_produtos(text, uuid, boolean, integer, integer),
    public.produto_por_id(uuid), public.listar_categorias(),
    public.listar_clientes(text, boolean, integer, integer),
    public.listar_stock(boolean, boolean, text, integer, integer),
    public.movimentos_do_produto(uuid, integer, integer),
    public.listar_vendas(timestamptz, timestamptz, text, integer, integer),
    public.venda_por_id(uuid),
    public.resumo_de_vendas(timestamptz, timestamptz),
    public.listar_perfis(), public.sessao_de_caixa(),
    public.pagina(jsonb, integer, integer, bigint)
    to authenticated;
