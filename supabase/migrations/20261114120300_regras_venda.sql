-- Registar e cancelar vendas.
--
-- Isto era o VendaService.criar, e era uma unica transacao: venda, itens e
-- movimentos de stock, ou nada. Aqui continua a ser -- uma funcao plpgsql e
-- uma transacao -- mas quem a chama e o telemovel, por isso tudo o que o
-- Spring verificava antes de entrar no metodo tem de ser verificado aqui
-- dentro: o papel, a caixa, a loja.
--
-- SECURITY DEFINER significa que esta funcao passa por cima das politicas.
-- E preciso -- ninguem tem grant de INSERT em sales -- e e tambem a razao
-- pela qual cada verificacao tem de estar escrita. Aqui nao ha rede.

-- ------------------------------------------------------- traduzir os valores

-- O ecra fala portugues, a base fala ingles. As duas pontas ja eram assim no
-- Java, com um enum a saber os dois nomes; sem Java, as funcoes e que sabem.
-- E o que permite trocar o motor sem mexer numa linha do frontend.
create or replace function public.forma_para_bd(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'dinheiro' then 'cash'
        when 'mpesa'    then 'mpesa'
        when 'emola'    then 'emola'
        when 'cartao'   then 'card'
        when 'fiado'    then 'credit'
    end
$fn$;

create or replace function public.forma_para_api(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'cash'   then 'dinheiro'
        when 'mpesa'  then 'mpesa'
        when 'emola'  then 'emola'
        when 'card'   then 'cartao'
        when 'credit' then 'fiado'
    end
$fn$;

create or replace function public.estado_para_api(valor text)
returns text language sql immutable as $fn$
    select case valor when 'completed' then 'ativa' when 'cancelled' then 'cancelada' end
$fn$;

-- O nome que se mostra, que nao e o valor que se guarda: 'mpesa' e o valor,
-- 'M-Pesa' e o que o recibo diz. Vinha do terceiro campo do enum do Java.
create or replace function public.forma_nome(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'cash'   then 'Dinheiro'
        when 'mpesa'  then 'M-Pesa'
        when 'emola'  then 'e-Mola'
        when 'card'   then 'Cartão'
        when 'credit' then 'Fiado'
    end
$fn$;

-- ---------------------------------------------------- a venda, como o ecra a le

-- O frontend ja sabe ler esta forma: e a que o VendaResposta devolvia. Manter
-- o nome de cada campo e o que permite nao mexer no ecra do balcao.
create or replace function public.venda_em_json(v public.sales)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', v.id,
        'numero', v.number,
        'total', v.total,
        'subtotal', v.subtotal,
        'desconto', v.discount,
        'valorRecebido', v.amount_received,
        'troco', v.change_due,
        'formaPagamento', public.forma_para_api(v.payment_method),
        'formaPagamentoNome', public.forma_nome(v.payment_method),
        'estado', public.estado_para_api(v.status),
        'clienteId', v.customer_id,
        'clienteNome', (select c.name from public.customers c where c.id = v.customer_id),
        -- O lucro da venda: a margem de cada linha, menos o desconto que se
        -- fez sobre o total. O desconto sai do lucro, nao do custo.
        'lucro', coalesce((
            select sum(round((i.unit_price - i.unit_cost) * i.quantity, 2))
            from public.sale_items i where i.sale_id = v.id), 0) - v.discount,
        'vendidaEm', v.sold_at,
        'criadaEm', v.created_at,
        'criadoPor', v.created_by,
        'canceladoPor', v.cancelled_by,
        'canceladoEm', v.cancelled_at,
        'itens', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', i.id,
                'produtoId', i.product_id,
                'nivelId', i.sale_unit_id,
                'produtoNome', i.product_name,
                'nivelNome', i.unit_name,
                'fatorBase', i.factor,
                'quantidade', i.quantity,
                'precoVenda', i.unit_price,
                'precoCompra', i.unit_cost,
                'totalDaLinha', i.line_total
            ) order by i.product_name)
            from public.sale_items i where i.sale_id = v.id
        ), '[]'::jsonb)
    )
$fn$;

-- --------------------------------------------------------- o numero da venda

-- Consome o proximo numero da loja. Bloqueia a linha do contador e avanca-a
-- na mesma transacao: e o unico sitio que atribui numeros, e duas vendas
-- simultaneas serializam-se aqui.
create or replace function public.proximo_numero_de_venda()
returns bigint
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    numero bigint;
begin
    select next_sale_number into numero
    from public.tenant_counters where tenant_id = loja for update;

    if numero is null then
        -- Loja sem contador: so acontece a uma criada por fora das migracoes.
        insert into public.tenant_counters (tenant_id, next_sale_number)
        values (loja, 1)
        on conflict (tenant_id) do nothing;
        select next_sale_number into numero
        from public.tenant_counters where tenant_id = loja for update;
    end if;

    update public.tenant_counters
       set next_sale_number = numero + 1
     where tenant_id = loja;
    return numero;
end $fn$;

-- Um numero sem zeros atras, para caber numa mensagem: 10 em vez de 10.000.
create or replace function public.numero_limpo(valor numeric)
returns text language sql immutable as $fn$
    select case when valor = trunc(valor)
                then trunc(valor)::bigint::text
                else trim(trailing '0' from valor::text) end
$fn$;

-- ----------------------------------------------------------- a venda, inteira

create or replace function public.registar_venda(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja        uuid := public.current_tenant();
    quem        uuid := auth.uid();
    venda_id    uuid;
    forma_api   text := pedido->>'formaPagamento';
    forma_bd    text := public.forma_para_bd(forma_api);
    cliente     uuid := nullif(pedido->>'clienteId', '')::uuid;
    desconto    numeric := round(coalesce((pedido->>'desconto')::numeric, 0), 2);
    recebido    numeric;
    -- soma_linhas e total_venda, e nao subtotal e total: uma variavel com o
    -- nome de uma coluna da "column reference is ambiguous" no UPDATE la em
    -- baixo, e o plpgsql so se queixa quando a funcao corre, nao quando e
    -- criada. Um erro destes passa a criacao e espera pela primeira venda.
    soma_linhas numeric := 0;
    total_venda numeric;
    troco       numeric := 0;
    sessao      uuid;
    linha       jsonb;
    produto     public.products;
    unidade     public.sale_units;
    qtd         numeric;
    base        numeric;
    valor_linha numeric;
    existente   jsonb;
    por_produto jsonb := '{}'::jsonb;
    pid         text;
    disponivel  numeric;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para vender.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- A caixa. No Java isto barrava a autenticacao: o caixa nao chegava a ter
    -- token com a caixa fechada. O token agora vem do Auth, que nao sabe da
    -- caixa, por isso a regra mudou de sitio -- ele entra, e e aqui que para.
    -- Para a loja o resultado e o mesmo; o dono continua a vender sempre.
    perform public.exigir_caixa_aberta();

    venda_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    -- Idempotente: reenviar a mesma venda devolve a que ja existe, sem criar
    -- movimentos novos. E o que torna seguro reenviar uma venda feita offline,
    -- e e por isso que o id vem do telemovel e nao daqui.
    select public.venda_em_json(s) into existente
    from public.sales s where s.id = venda_id and s.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    if forma_bd is null then
        perform public.recusar('FORMA_INVALIDA',
            format('Forma de pagamento desconhecida: %s.', forma_api));
    end if;
    if jsonb_array_length(coalesce(pedido->'itens', '[]'::jsonb)) = 0 then
        perform public.recusar('VENDA_SEM_ITENS', 'A venda tem de ter pelo menos um item.');
    end if;

    -- Quem fica a dever. Fiar sem dizer a quem nao e divida de ninguem: e
    -- mercadoria que saiu e nunca mais aparece.
    if forma_bd = 'credit' then
        if cliente is null then
            perform public.recusar('FIADO_SEM_CLIENTE',
                'Uma venda fiada tem de ficar em nome de um cliente.');
        end if;
        if not exists (select 1 from public.customers
                       where id = cliente and tenant_id = loja and active) then
            perform public.recusar('CLIENTE_DESATIVADO',
                'Esse cliente nao existe ou esta desativado e nao pode levar fiado.');
        end if;
    end if;

    sessao := (public.caixa_aberta()).id;

    insert into public.sales (id, tenant_id, number, cash_session_id, payment_method,
                              customer_id, status, subtotal, total, discount, sold_at, created_by)
    values (venda_id, loja, public.proximo_numero_de_venda(), sessao, forma_bd,
            cliente, 'completed', 0, 0, desconto,
            coalesce(nullif(pedido->>'vendidaEm','')::timestamptz, now()), quem);

    -- Os produtos sao bloqueados por ordem de id: duas vendas simultaneas com
    -- os mesmos produtos nao se bloqueiam uma a outra.
    for linha in
        select value from jsonb_array_elements(pedido->'itens') value
        order by (value->>'produtoId')
    loop
        select * into produto from public.products
        where id = (linha->>'produtoId')::uuid and tenant_id = loja for update;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', linha->>'produtoId'));
        end if;
        if not produto.active then
            perform public.recusar('PRODUTO_DESATIVADO',
                format('O produto %s esta desativado e nao pode ser vendido.', produto.name));
        end if;

        select * into unidade from public.sale_units
        where id = (linha->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;

        qtd := (linha->>'quantidade')::numeric;
        if qtd is null or qtd <= 0 then
            perform public.recusar('QUANTIDADE_INVALIDA',
                'A quantidade tem de ser maior do que zero.');
        end if;

        base := qtd * unidade.factor;
        valor_linha := round(qtd * unidade.sale_price, 2);
        soma_linhas := soma_linhas + valor_linha;

        -- Copias do momento da venda: o historico nao muda se os precos
        -- mudarem amanha.
        insert into public.sale_items (tenant_id, sale_id, product_id, sale_unit_id,
                                       product_name, unit_name, factor, quantity,
                                       unit_price, unit_cost, line_total)
        values (loja, venda_id, produto.id, unidade.id, produto.name, unidade.name,
                unidade.factor, qtd, unidade.sale_price, unidade.cost_price, valor_linha);

        -- Somado por produto: a mesma venda pode levar duas linhas do mesmo.
        pid := produto.id::text;
        por_produto := jsonb_set(por_produto, array[pid],
            to_jsonb(coalesce((por_produto->>pid)::numeric, 0) + base));
    end loop;

    -- So agora se valida o stock, com tudo somado: duas linhas do mesmo
    -- produto que cabem sozinhas podem nao caber juntas.
    for pid in select jsonb_object_keys(por_produto)
    loop
        base := (por_produto->>pid)::numeric;
        select coalesce(sum(m.base_quantity), 0) into disponivel
        from public.stock_movements m
        where m.product_id = pid::uuid and m.tenant_id = loja;

        if disponivel < base then
            select * into produto from public.products where id = pid::uuid;
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(base)));
        end if;

        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, occurred_at, created_by)
        values (gen_random_uuid(), loja, pid::uuid, 'sale', -base, venda_id, now(), quem);
    end loop;

    -- Total, desconto e troco.
    if desconto > soma_linhas then
        perform public.recusar('DESCONTO_INVALIDO',
            format('O desconto (%s MT) nao pode ser maior do que o total da venda (%s MT).',
                   public.numero_limpo(desconto), public.numero_limpo(soma_linhas)));
    end if;
    total_venda := round(soma_linhas - desconto, 2);

    -- Troco so no dinheiro. No fiado nao ha valor recebido nenhum: o que la
    -- fica por receber e a divida, e vive nos pagamentos, nao aqui.
    if forma_bd = 'cash' then
        recebido := round(coalesce((pedido->>'valorRecebido')::numeric, total_venda), 2);
        if recebido < total_venda then
            perform public.recusar('VALOR_RECEBIDO_INSUFICIENTE',
                format('O valor recebido (%s MT) e menor do que o total a pagar (%s MT).',
                       public.numero_limpo(recebido), public.numero_limpo(total_venda)));
        end if;
        troco := round(recebido - total_venda, 2);
    else
        recebido := null;
        troco := 0;
    end if;

    update public.sales
       set subtotal = round(soma_linhas, 2), total = total_venda,
           amount_received = recebido, change_due = troco
     where id = venda_id;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;

-- -------------------------------------------------------------- cancelar

-- Cancelar muda o estado e cria movimentos de devolucao que repoem exatamente
-- o que a venda retirou. A venda nunca e apagada: fica no livro, cancelada,
-- com quem a cancelou e quando.
--
-- Cancelar uma venda ja cancelada nao faz nada -- assim um segundo toque ou
-- um reenvio nao repoe o stock duas vezes.
create or replace function public.cancelar_venda(venda_id uuid, motivo text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja  uuid := public.current_tenant();
    venda public.sales;
    item  public.sale_items;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente cancelam vendas.');
    end if;

    select * into venda from public.sales
    where id = venda_id and tenant_id = loja for update;

    if venda.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Venda nao encontrada: %s.', venda_id));
    end if;
    if venda.status = 'cancelled' then
        return public.venda_em_json(venda);
    end if;

    update public.sales
       set status = 'cancelled', cancelled_by = auth.uid(),
           cancelled_at = now(), cancel_reason = nullif(btrim(motivo), '')
     where id = venda_id;

    for item in select * from public.sale_items where sale_id = venda_id
    loop
        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, sale_item_id, note, occurred_at, created_by)
        values (gen_random_uuid(), loja, item.product_id, 'return',
                item.quantity * item.factor, venda_id, item.id,
                'Cancelamento da venda', now(), auth.uid());
    end loop;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;

grant execute on function public.registar_venda(jsonb),
                          public.cancelar_venda(uuid, text),
                          public.venda_em_json(public.sales)
    to authenticated;
