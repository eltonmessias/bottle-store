-- O relatorio por onde se ve tudo o que o periodo deu.
--
-- Existe por uma razao concreta: o ecra mostrava os dez produtos mais
-- vendidos, e nao havia como saber o que os outros deram nem quanto foi o
-- total. "Quanto vendi de cada coisa, e quanto e que isso deu" e a primeira
-- pergunta de quem fecha o mes, e nao tinha resposta.
--
-- Tudo numa chamada, de proposito. Sao sete cortes do mesmo periodo e o
-- telemovel da loja nem sempre tem rede: sete pedidos sao sete oportunidades
-- de falhar a meio e um ecra meio desenhado.
--
-- Nada aqui substitui o que ja existia. O relatorio_diario e o
-- produtos_mais_vendidos continuam como estao, e o ecra continua a usa-los
-- para o movimento dia a dia e as formas de pagamento.
--
-- ATENCAO as duas bases, que sao diferentes e tem de ser:
--
--   O relatorio_diario conta DINHEIRO QUE ENTROU: vendas pagas na hora mais
--   os recebimentos de fiado, no dia em que o dinheiro chegou.
--
--   Isto conta MERCADORIA QUE SAIU: todas as vendas concluidas, fiado
--   incluido, no dia em que sairam da loja. E o que responde a "quanto vendi
--   de cada produto" -- uma caixa fiada saiu da prateleira na mesma.
--
-- Os dois numeros nao batem certo, e nao e erro: e a diferenca entre vender
-- e receber. Quem quiser ve-la olha para o Fiado.

create or replace function public.relatorio_completo(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    fuso text := public.fuso_do_negocio();
    ate_mesmo date := coalesce(ate, de);
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(ate_mesmo);
    -- O periodo imediatamente antes, com o mesmo numero de dias. Comparar
    -- uma semana com um mes nao diz nada a ninguem.
    quantos_dias integer := (ate_mesmo - de) + 1;
    inicio_antes timestamptz := public.inicio_do_dia(de - quantos_dias);
    fim_antes timestamptz := public.inicio_do_dia(de);
    totais jsonb;
    antes jsonb;
    canceladas jsonb;
    produtos jsonb;
    categorias jsonb;
    horas jsonb;
    pessoas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;
    if quantos_dias < 1 then
        perform public.recusar('INTERVALO_INVALIDO', 'O fim e antes do inicio.');
    end if;

    -- ------------------------------------------------------------ totais

    select jsonb_build_object(
               'vendas', coalesce(t.vendas, 0),
               -- Em unidades base, que e a unica medida comparavel entre
               -- quem vende a garrafa e quem vende a caixa. Somar
               -- quantidades de niveis diferentes -- 1 caixa mais 2
               -- garrafas igual a 3 -- nao conta coisa nenhuma.
               'unidades', coalesce(t.unidades, 0),
               'linhas', coalesce(t.linhas, 0),
               -- Bruto e a soma das linhas; liquido e o que o cliente pagou.
               -- A diferenca e o desconto, e separa-se para se poder ver
               -- quanto dele se deu.
               'bruto', coalesce(t.bruto, 0),
               'desconto', coalesce(t.desconto, 0),
               'liquido', coalesce(t.liquido, 0),
               'custo', coalesce(t.custo, 0),
               'lucro', coalesce(t.liquido - t.custo, 0),
               'ticketMedio', case when coalesce(t.vendas, 0) = 0 then 0
                                   else round(t.liquido / t.vendas, 2) end)
      into totais
    from (
        select count(distinct v.id)                                   as vendas,
               coalesce(sum(i.quantity * i.factor), 0)                as unidades,
               count(i.id)                                            as linhas,
               coalesce(sum(i.line_total), 0)                         as bruto,
               coalesce(max(d.desconto), 0)                           as desconto,
               coalesce(sum(i.line_total), 0) - coalesce(max(d.desconto), 0) as liquido,
               coalesce(sum(round(i.unit_cost * i.quantity, 2)), 0)   as custo
        from public.sales v
        left join public.sale_items i on i.sale_id = v.id
        -- O desconto esta na venda e nao na linha: somado no join com os
        -- itens vinha multiplicado pelo numero de linhas.
        cross join lateral (
            select coalesce(sum(v2.discount), 0) as desconto
            from public.sales v2
            where v2.tenant_id = loja and v2.status = 'completed'
              and v2.sold_at >= inicio and v2.sold_at < fim
        ) d
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
    ) t;

    -- ------------------------------------------------- o periodo anterior

    select jsonb_build_object(
               'de', (de - quantos_dias)::text,
               'ate', (de - 1)::text,
               'vendas', coalesce(a.vendas, 0),
               'liquido', coalesce(a.liquido, 0),
               'lucro', coalesce(a.liquido - a.custo, 0))
      into antes
    from (
        select count(distinct v.id) as vendas,
               coalesce(sum(v.total), 0) as liquido,
               coalesce((select sum(round(i.unit_cost * i.quantity, 2))
                         from public.sale_items i
                         join public.sales v2 on v2.id = i.sale_id
                         where i.tenant_id = loja and v2.status = 'completed'
                           and v2.sold_at >= inicio_antes and v2.sold_at < fim_antes), 0) as custo
        from public.sales v
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio_antes and v.sold_at < fim_antes
    ) a;

    -- ------------------------------------------------------- canceladas

    select jsonb_build_object('vendas', count(*), 'valor', coalesce(sum(v.total), 0))
      into canceladas
    from public.sales v
    where v.tenant_id = loja
      and v.status = 'cancelled'
      and v.sold_at >= inicio and v.sold_at < fim;

    -- --------------------------------------------------------- produtos
    --
    -- Todos, sem limite. O desconto da venda nao se reparte pelas linhas --
    -- nao ha forma justa de o fazer -- por isso a receita por produto e a
    -- soma das linhas, antes de desconto. E a mesma regra do
    -- produtos_mais_vendidos, para os dois nao se contradizerem.

    select coalesce(jsonb_agg(jsonb_build_object(
               'produtoId', p.id, 'nome', p.nome, 'unidadeBase', p.unidade_base,
               'categoriaNome', p.categoria,
               'quantidade', p.quantidade, 'vendas', p.vendas,
               'receita', p.receita, 'custo', p.custo,
               'lucro', p.receita - p.custo,
               'niveis', p.niveis)
               order by p.receita desc, p.quantidade desc), '[]'::jsonb)
      into produtos
    from (
        select pr.id, pr.name as nome, pr.base_unit as unidade_base,
               coalesce(c.name, 'Sem categoria') as categoria,
               sum(i.quantity * i.factor) as quantidade,
               count(distinct v.id) as vendas,
               sum(i.line_total) as receita,
               sum(round(i.unit_cost * i.quantity, 2)) as custo,
               -- Como se vendeu: 3 caixas e 12 garrafas le-se melhor do que
               -- 84 garrafas, e e o que o dono reconhece da prateleira.
               (select jsonb_agg(jsonb_build_object('nome', n.unit_name,
                                                    'quantidade', n.quantidade)
                                 order by n.quantidade desc)
                from (select i2.unit_name, sum(i2.quantity) as quantidade
                      from public.sale_items i2
                      join public.sales v2 on v2.id = i2.sale_id
                      where i2.tenant_id = loja and i2.product_id = pr.id
                        and v2.status = 'completed'
                        and v2.sold_at >= inicio and v2.sold_at < fim
                      group by i2.unit_name) n) as niveis
        from public.sale_items i
        join public.sales v     on v.id = i.sale_id
        join public.products pr on pr.id = i.product_id
        left join public.categories c on c.id = pr.category_id
        where i.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by pr.id, pr.name, pr.base_unit, c.name
    ) p;

    -- -------------------------------------------------------- categorias

    select coalesce(jsonb_agg(jsonb_build_object(
               'nome', g.categoria, 'produtos', g.produtos,
               'quantidade', g.quantidade, 'receita', g.receita,
               'lucro', g.receita - g.custo)
               order by g.receita desc), '[]'::jsonb)
      into categorias
    from (
        select coalesce(c.name, 'Sem categoria') as categoria,
               count(distinct pr.id) as produtos,
               sum(i.quantity * i.factor) as quantidade,
               sum(i.line_total) as receita,
               sum(round(i.unit_cost * i.quantity, 2)) as custo
        from public.sale_items i
        join public.sales v     on v.id = i.sale_id
        join public.products pr on pr.id = i.product_id
        left join public.categories c on c.id = pr.category_id
        where i.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by coalesce(c.name, 'Sem categoria')
    ) g;

    -- ------------------------------------------------------------- horas
    --
    -- A hora e a da loja, nao a de UTC: uma venda das 20h de Maputo e as 18h
    -- em UTC, e um relatorio de horas de ponta errado por duas horas manda
    -- reforcar o turno na altura errada.

    select coalesce(jsonb_agg(jsonb_build_object(
               'hora', h.hora, 'vendas', h.vendas, 'liquido', h.liquido)
               order by h.hora), '[]'::jsonb)
      into horas
    from (
        select extract(hour from (v.sold_at at time zone fuso))::int as hora,
               count(*) as vendas,
               sum(v.total) as liquido
        from public.sales v
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by 1
    ) h;

    -- ----------------------------------------------------------- pessoas

    select coalesce(jsonb_agg(jsonb_build_object(
               'utilizadorId', q.id, 'nome', coalesce(q.nome, 'Sem registo'),
               'vendas', q.vendas, 'liquido', q.liquido, 'desconto', q.desconto)
               order by q.liquido desc), '[]'::jsonb)
      into pessoas
    from (
        select u.id, u.name as nome,
               count(*) as vendas,
               sum(v.total) as liquido,
               sum(v.discount) as desconto
        from public.sales v
        left join public.users u on u.id = v.created_by
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by u.id, u.name
    ) q;

    return jsonb_build_object(
        'periodo', jsonb_build_object('de', de::text, 'ate', ate_mesmo::text,
                                      'dias', quantos_dias),
        'totais', totais,
        'anterior', antes,
        'canceladas', canceladas,
        'produtos', produtos,
        'porCategoria', categorias,
        'porHora', horas,
        'porPessoa', pessoas);
end $fn$;

-- O EXECUTE nao se herda: uma funcao nova nasce aberta ao PUBLIC, e isso
-- inclui o anon. Fecha-se, e abre-se so ao authenticated -- quem nao for
-- dono leva a recusa de dentro da funcao.
revoke execute on function public.relatorio_completo(date, date) from public, anon;
grant execute on function public.relatorio_completo(date, date) to authenticated;
