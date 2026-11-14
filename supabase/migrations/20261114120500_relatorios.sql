-- Os relatorios.
--
-- Eram consultas nativas no RelatorioRepository -- ja eram SQL, e a unica
-- coisa que o Java lhes fazia era passar o tenantId e verificar que quem
-- perguntava era o dono. O tenantId passa a vir do current_tenant() e a
-- verificacao passa a estar aqui dentro.
--
-- Sao SECURITY DEFINER porque leem sale_items e credit_payments ao mesmo
-- tempo, e um relatorio do dono nao devia depender de treze politicas
-- baterem todas certo -- basta uma estar errada para o numero sair mais
-- baixo sem ninguem dar por isso. O filtro da loja esta escrito em cada
-- consulta, a mao, como estava no Java.

-- O dinheiro que entrou mesmo, dia a dia.
--
-- Uma venda paga na altura conta no dia em que se vendeu. Uma venda fiada
-- conta no dia em que o cliente pagou, e so a parte que pagou -- o desconto e
-- o lucro sao repartidos na mesma proporcao. Mercadoria que saiu e ainda nao
-- foi paga nao e receita de dia nenhum.
create or replace function public.relatorio_diario(
    de timestamptz, ate timestamptz, fuso text default 'Africa/Maputo')
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    dias jsonb;
    formas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'vendas', d.vendas, 'receita', d.receita,
               'desconto', d.desconto, 'lucro', d.lucro) order by d.dia), '[]'::jsonb)
      into dias
    from (
        select por_venda.dia,
               count(*) as vendas,
               coalesce(sum(por_venda.total), 0)    as receita,
               coalesce(sum(por_venda.desconto), 0) as desconto,
               coalesce(sum(por_venda.lucro), 0)    as lucro
        from (
            select (v.sold_at at time zone fuso)::date as dia,
                   v.id,
                   v.total,
                   v.discount as desconto,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                       - v.discount as lucro
            from public.sales v
            left join public.sale_items i on i.sale_id = v.id
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= de and v.sold_at < ate
            group by 1, v.id, v.total, v.discount

            union all

            select (r.received_at at time zone fuso)::date as dia,
                   r.id,
                   r.amount as total,
                   round(v.discount * (r.amount / nullif(v.total, 0)), 2) as desconto,
                   round((coalesce(linhas.lucro, 0) - v.discount)
                         * (r.amount / nullif(v.total, 0)), 2) as lucro
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            left join (
                select i.sale_id,
                       sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)) as lucro
                from public.sale_items i
                where i.tenant_id = loja
                group by i.sale_id
            ) linhas on linhas.sale_id = v.id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= de and r.received_at < ate
        ) por_venda
        group by por_venda.dia
    ) d;

    select coalesce(jsonb_agg(jsonb_build_object(
               'formaPagamento', public.forma_para_api(f.payment_method),
               'vendas', f.vendas, 'receita', f.receita) order by f.receita desc), '[]'::jsonb)
      into formas
    from (
        select entradas.payment_method,
               count(*) as vendas,
               coalesce(sum(entradas.valor), 0) as receita
        from (
            select v.payment_method, v.total as valor
            from public.sales v
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= de and v.sold_at < ate

            union all

            select r.payment_method, r.amount
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= de and r.received_at < ate
        ) entradas
        group by entradas.payment_method
    ) f;

    return jsonb_build_object('dias', dias, 'formasDePagamento', formas);
end $fn$;

-- O que mais saiu, por unidades base -- e nao por numero de linhas, senao uma
-- grade e uma garrafa valiam o mesmo.
create or replace function public.produtos_mais_vendidos(
    de timestamptz, ate timestamptz, limite integer default 10)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare loja uuid := public.current_tenant();
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;
    if limite is null or limite < 1 or limite > 100 then
        perform public.recusar('LIMITE_INVALIDO', 'Peca entre 1 e 100 produtos.');
    end if;

    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'produtoId', t.id, 'nome', t.name, 'unidadeBase', t.base_unit,
            'unidadesBase', t.unidades, 'receita', t.receita,
            'lucro', t.lucro, 'vendas', t.vendas)
            order by t.unidades desc, t.receita desc)
        from (
            select p.id, p.name, p.base_unit,
                   coalesce(sum(i.quantity * i.factor), 0) as unidades,
                   coalesce(sum(i.line_total), 0) as receita,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0) as lucro,
                   count(distinct v.id) as vendas
            from public.sale_items i
            join public.sales v    on v.id = i.sale_id
            join public.products p on p.id = i.product_id
            where i.tenant_id = loja
              and v.status = 'completed'
              and v.sold_at >= de and v.sold_at < ate
            group by p.id, p.name, p.base_unit
            order by unidades desc, receita desc
            limit limite
        ) t
    ), '[]'::jsonb);
end $fn$;

-- Quanto vale o que esta na prateleira.
--
-- O custo por unidade base vem do nivel de maior fator -- e por ai que a
-- mercadoria entra, compra-se a caixa. O valor de venda vem do nivel de menor
-- fator, que e como se vende ao balcao. Sao dois niveis diferentes do mesmo
-- produto, e e de proposito.
create or replace function public.valor_do_stock(apenas_ativos boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    linhas jsonb;
    custo numeric;
    venda numeric;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;

    -- Um CTE e nao uma tabela temporaria: uma funcao STABLE nao pode criar
    -- tabelas, e stable e o que esta funcao deve ser -- so le.
    with valores as (
        select p.id, p.name as nome, p.base_unit as unidade, s.quantity as stock,
               coalesce(c.custo_unitario, 0) as custo_unitario,
               coalesce(c.venda_unitaria, 0) as venda_unitaria,
               round(s.quantity * coalesce(c.custo_unitario, 0), 2) as valor_de_custo,
               round(s.quantity * coalesce(c.venda_unitaria, 0), 2) as valor_de_venda
        from public.products p
        join public.current_stock s on s.product_id = p.id
        left join (
            select su.product_id,
                   (array_agg(su.cost_price order by su.factor desc))[1]
                       / (array_agg(su.factor order by su.factor desc))[1] as custo_unitario,
                   (array_agg(su.sale_price order by su.factor asc))[1]
                       / (array_agg(su.factor order by su.factor asc))[1] as venda_unitaria
            from public.sale_units su
            where su.tenant_id = loja
            group by su.product_id
        ) c on c.product_id = p.id
        where p.tenant_id = loja
          and (apenas_ativos = false or p.active = true)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
               'produtoId', v.id, 'nome', v.nome, 'unidadeBase', v.unidade,
               'stock', v.stock, 'custoUnitario', v.custo_unitario,
               'vendaUnitaria', v.venda_unitaria,
               'valorDeCusto', v.valor_de_custo, 'valorDeVenda', v.valor_de_venda)
               order by v.valor_de_custo desc, v.nome), '[]'::jsonb),
           coalesce(sum(v.valor_de_custo), 0), coalesce(sum(v.valor_de_venda), 0)
      into linhas, custo, venda
    from valores v;

    return jsonb_build_object(
        'produtos', linhas, 'totalDeCusto', custo, 'totalDeVenda', venda);
end $fn$;

grant execute on function public.relatorio_diario(timestamptz, timestamptz, text),
                          public.produtos_mais_vendidos(timestamptz, timestamptz, integer),
                          public.valor_do_stock(boolean)
    to authenticated;
