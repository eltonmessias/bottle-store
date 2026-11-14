-- Os filtros por data perdiam o dia inteiro.
--
-- Os ecras mandam datas sem hora -- de='2026-11-14', ate='2026-11-14' -- e
-- foi sempre assim. O que convertia isso num intervalo era o controlador:
--
--     inicio = de,      as 00:00 em Africa/Maputo
--     fim    = ate + 1 dia, as 00:00 em Africa/Maputo   (exclusivo)
--
-- As minhas funcoes receberam timestamptz e fizeram "sold_at < ate". Com os
-- dois dias iguais, isso e ">= meia-noite e < meia-noite": intervalo vazio.
-- O ecra de Vendas abre sempre em hoje-a-hoje, por isso nao mostrava venda
-- nenhuma -- nem as de hoje, nem as de nenhum dia.
--
-- E o fuso faltava tambem. Maputo e UTC+2: uma venda a 01:00 do dia 14 em
-- Maputo e as 23:00 do dia 13 em UTC. Filtrar por meia-noite UTC punha-a no
-- dia errado -- e nao e um erro que se veja, e uma venda que aparece no
-- relatorio de ontem.
--
-- As cinco funcoes passam a receber DATE e a fazer a conversao por dentro,
-- como o controlador fazia. O frontend nao muda: continua a mandar
-- '2026-11-14'.

-- As antigas tem de ser largadas: um CREATE OR REPLACE com tipos de
-- parametro diferentes nao substitui, cria uma sobrecarga -- e depois o
-- PostgREST nao sabe qual escolher e recusa as duas.
drop function if exists public.listar_vendas(timestamptz, timestamptz, text, integer, integer);
drop function if exists public.resumo_de_vendas(timestamptz, timestamptz);
drop function if exists public.relatorio_diario(timestamptz, timestamptz, text);
drop function if exists public.produtos_mais_vendidos(timestamptz, timestamptz, integer);
drop function if exists public.vendas_em_csv(timestamptz, timestamptz);

-- O fuso do negocio, num sitio so. Esta loja fecha as 18h de Maputo, e e em
-- Maputo que um dia comeca e acaba para quem conta o dinheiro.
create or replace function public.fuso_do_negocio()
returns text language sql immutable as $fn$ select 'Africa/Maputo'::text $fn$;

-- O instante em que o dia comeca, no fuso da loja.
create or replace function public.inicio_do_dia(dia date)
returns timestamptz
language sql stable as $fn$
    select (dia::text || ' 00:00')::timestamp at time zone public.fuso_do_negocio()
$fn$;

-- O fim do dia, exclusivo: o inicio do dia seguinte. Exclusivo de proposito,
-- porque "ate as 23:59:59" perde o que acontecer no ultimo segundo, e numa
-- loja isso acaba por acontecer.
create or replace function public.fim_do_dia(dia date)
returns timestamptz
language sql stable as $fn$
    select public.inicio_do_dia(dia + 1)
$fn$;

-- --------------------------------------------------------------- as vendas

create or replace function public.listar_vendas(
    de date default null, ate date default null,
    estado text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := case when de is null then null else public.inicio_do_dia(de) end;
    fim timestamptz := case when ate is null then null
                            else public.fim_do_dia(coalesce(ate, de)) end;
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
      and (inicio is null or v.sold_at >= inicio)
      and (fim is null or v.sold_at < fim)
      and (estado_bd is null or v.status = estado_bd);

    select jsonb_agg(public.venda_em_json(v) order by v.sold_at desc) into linhas
    from (
        select * from public.sales v
        where v.tenant_id = loja
          and (inicio is null or v.sold_at >= inicio)
          and (fim is null or v.sold_at < fim)
          and (estado_bd is null or v.status = estado_bd)
        order by v.sold_at desc
        limit tamanho offset pagina * tamanho
    ) v;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.resumo_de_vendas(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
    quantas bigint; recebido numeric; canceladas bigint;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*), coalesce(sum(total), 0) into quantas, recebido
    from public.sales
    where tenant_id = loja and status = 'completed'
      and sold_at >= inicio and sold_at < fim;

    select count(*) into canceladas
    from public.sales
    where tenant_id = loja and status = 'cancelled'
      and sold_at >= inicio and sold_at < fim;

    return jsonb_build_object(
        'quantas', quantas,
        'recebido', recebido,
        'media', case when quantas = 0 then 0 else round(recebido / quantas, 2) end,
        'canceladas', canceladas);
end $fn$;

-- ----------------------------------------------------------- os relatorios

create or replace function public.relatorio_diario(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    fuso text := public.fuso_do_negocio();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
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
                   v.id, v.total, v.discount as desconto,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                       - v.discount as lucro
            from public.sales v
            left join public.sale_items i on i.sale_id = v.id
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= inicio and v.sold_at < fim
            group by 1, v.id, v.total, v.discount

            union all

            select (r.received_at at time zone fuso)::date as dia,
                   r.id, r.amount as total,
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
              and r.received_at >= inicio and r.received_at < fim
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
              and v.sold_at >= inicio and v.sold_at < fim

            union all

            select r.payment_method, r.amount
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= inicio and r.received_at < fim
        ) entradas
        group by entradas.payment_method
    ) f;

    return jsonb_build_object('dias', dias, 'formasDePagamento', formas);
end $fn$;

create or replace function public.produtos_mais_vendidos(
    de date, ate date default null, limite integer default 10)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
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
              and v.sold_at >= inicio and v.sold_at < fim
            group by p.id, p.name, p.base_unit
            order by unidades desc, receita desc
            limit limite
        ) t
    ), '[]'::jsonb);
end $fn$;

create or replace function public.vendas_em_csv(de date, ate date default null)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
    linhas text;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A exportacao e do dono.');
    end if;

    select string_agg(
        concat_ws(';', v.number,
                  to_char(v.sold_at at time zone public.fuso_do_negocio(),
                          'YYYY-MM-DD HH24:MI'),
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
      and v.sold_at >= inicio and v.sold_at < fim;

    return 'Numero;Data;Forma;Estado;Cliente;Subtotal;Desconto;Total' ||
           coalesce(E'\n' || linhas, '');
end $fn$;

-- As cinco sao novas funcoes, logo com EXECUTE para PUBLIC. Fechar e dar.
revoke execute on all functions in schema public from public, anon;
grant execute on function
    public.fuso_do_negocio(), public.inicio_do_dia(date), public.fim_do_dia(date),
    public.listar_vendas(date, date, text, integer, integer),
    public.resumo_de_vendas(date, date),
    public.relatorio_diario(date, date),
    public.produtos_mais_vendidos(date, date, integer),
    public.vendas_em_csv(date, date)
    to authenticated;

-- O dia de hoje para esta loja, que nao e o current_date.
--
-- O current_date e a data do servidor, em UTC. Entre a meia-noite e as 2h de
-- Maputo isso e um dia atras -- e e precisamente a hora a que uma bottle
-- store esta cheia. Quem escrever uma consulta com current_date acerta
-- vinte e duas horas por dia.
--
-- O frontend ja fazia isto certo: o hoje() dele e calculado com
-- timeZone: 'Africa/Maputo'. Isto e o mesmo do lado da base, para nao haver
-- duas respostas a pergunta "que dia e hoje".
create or replace function public.hoje_na_loja()
returns date
language sql stable as $fn$
    select (now() at time zone public.fuso_do_negocio())::date
$fn$;

revoke execute on function public.hoje_na_loja() from public, anon;
grant execute on function public.hoje_na_loja() to authenticated;
