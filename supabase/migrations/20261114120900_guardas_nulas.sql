-- As guardas de papel eram inertes para quem nao esta autenticado.
--
-- is_staff() era:
--
--     select public.current_user_role() in ('owner', 'manager', 'cashier')
--
-- Para quem nao esta autenticado, current_user_role() devolve NULL, e
-- NULL in (...) e NULL -- nao e falso. Entao:
--
--     if not public.is_staff() then recusar(...) end if;
--
-- vira "if not NULL", que e NULL, e o plpgsql trata um IF nulo como falso: a
-- guarda nao dispara e a funcao corre ate ao fim.
--
-- O que estava a impedir a fuga de dados nao era a guarda, era o
-- current_tenant() ser NULL e nao casar com nenhuma linha. Uma camada, onde
-- deviam estar duas. O vendas_em_csv mostrou-o: chamado sem sessao, devolvia
-- o cabecalho do CSV -- corpo executado, zero linhas.
--
-- Nenhum teste apanhou isto porque o anon nao tinha EXECUTE nas funcoes e
-- nunca chegava ao corpo. Os grants estavam a esconder a guarda partida. Era
-- exactamente a situacao de ter duas fechaduras e uma delas aberta sem se
-- saber.

-- As quatro passam a devolver falso, e nunca nulo.
create or replace function public.is_owner()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$ select coalesce(public.current_user_role() = 'owner', false) $fn$;

create or replace function public.is_manager()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$ select coalesce(public.current_user_role() in ('owner', 'manager'), false) $fn$;

create or replace function public.is_staff()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$
    select coalesce(public.current_user_role() in ('owner', 'manager', 'cashier'), false)
$fn$;

create or replace function public.tenant_is_active()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce((
        select exists (
            select 1 from public.tenants
            where id = public.current_tenant() and status in ('active', 'trial')
        )
    ), false)
$fn$;

-- ------------------------------------------- e os grants, outra vez e por bem

-- Um CREATE OR REPLACE devolve o EXECUTE a PUBLIC, por isso o que se tirou na
-- migracao anterior volta sempre que uma funcao e recriada. Daqui em diante o
-- ALTER DEFAULT PRIVILEGES abaixo evita-o nas novas, mas as recriadas tem de
-- ser tratadas a mao.
--
-- Isto e idempotente de proposito: pode ser corrido outra vez sem estragar
-- nada, e e o que convem quando se esta a verificar se ficou bem.

revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public;

grant execute on function
    public.current_tenant(),
    public.current_user_role(),
    public.is_owner(),
    public.is_manager(),
    public.is_staff(),
    public.tenant_is_active()
    to authenticated;

grant execute on function
    public.eu(),
    public.listar_produtos(text, uuid, boolean, integer, integer),
    public.produto_por_id(uuid),
    public.gravar_produto(jsonb),
    public.mudar_estado_do_produto(uuid, boolean),
    public.listar_categorias(),
    public.criar_categoria(text),
    public.listar_clientes(text, boolean, integer, integer),
    public.cliente_por_id(uuid),
    public.gravar_cliente(jsonb),
    public.mudar_estado_do_cliente(uuid, boolean),
    public.listar_vendas(timestamptz, timestamptz, text, integer, integer),
    public.venda_por_id(uuid),
    public.resumo_de_vendas(timestamptz, timestamptz),
    public.registar_venda(jsonb),
    public.cancelar_venda(uuid, text),
    public.listar_stock(boolean, boolean, text, integer, integer),
    public.mover_stock(jsonb),
    public.movimentos_do_produto(uuid, integer, integer),
    public.dividas(),
    public.divida_do_cliente(uuid),
    public.receber_pagamento(jsonb),
    public.relatorio_diario(timestamptz, timestamptz, text),
    public.produtos_mais_vendidos(timestamptz, timestamptz, integer),
    public.valor_do_stock(boolean),
    public.sessao_de_caixa(),
    public.abrir_caixa(text),
    public.esticar_caixa(integer),
    public.fechar_caixa(text),
    public.historico_de_caixa(integer),
    public.listar_perfis(),
    public.mudar_papel(uuid, text),
    public.mudar_acesso(uuid, boolean),
    public.vendas_em_csv(timestamptz, timestamptz)
    to authenticated;

-- ----------------------------------------------------------------- conferir

-- Isto nao muda nada: diz se ficou bem. Se alguma linha aparecer aqui, o anon
-- ainda chega a uma funcao que nao devia, e e preciso saber ANTES de a loja
-- comecar a vender -- nao depois.
select p.proname as funcao_que_o_anon_ainda_alcanca
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and has_function_privilege('anon', p.oid, 'execute')
order by 1;

-- ------------------------------- as tres que recusavam em silencio

-- Estas tres tinham a verificacao de papel dentro do WHERE, e nao numa
-- guarda: a quem nao podia, devolviam uma lista vazia em vez de recusar.
--
-- Nao era uma fuga -- o filtro apanhava todas as linhas -- mas e o mesmo
-- silencio contra o qual o resto deste projeto esta escrito. Uma lista vazia
-- nao se distingue de "a loja nao tem clientes a dever", e quem olha para o
-- ecra nao tem como saber que lhe faltam permissoes.

create or replace function public.listar_categorias()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'As categorias sao do dono e do gerente.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) order by c.name)
        from public.categories c
        where c.tenant_id = public.current_tenant()
    ), '[]'::jsonb);
end $fn$;

create or replace function public.dividas()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'A lista de quem deve e do dono e do gerente.');
    end if;
    return coalesce((
        select jsonb_agg(linha order by linha->>'emDivida' desc)
        from (
            select jsonb_build_object(
                'clienteId', c.id,
                'clienteNome', c.name,
                'telefone', c.phone,
                'emDivida', sum(public.por_receber(s.id)),
                'quantasVendas', count(*),
                'maisAntiga', min(s.sold_at)
            ) as linha
            from public.sales s
            join public.customers c on c.id = s.customer_id
            where s.tenant_id = public.current_tenant()
              and s.payment_method = 'credit'
              and s.status = 'completed'
              and public.por_receber(s.id) > 0
            group by c.id, c.name, c.phone
        ) t
    ), '[]'::jsonb);
end $fn$;

create or replace function public.divida_do_cliente(cliente_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'vendaId', s.id,
            'numero', s.number,
            'vendidaEm', s.sold_at,
            'total', s.total,
            'recebido', s.total - public.por_receber(s.id),
            'emDivida', public.por_receber(s.id),
            'recebimentos', coalesce((
                select jsonb_agg(public.pagamento_em_json(p) order by p.received_at desc)
                from public.credit_payments p where p.sale_id = s.id), '[]'::jsonb)
        ) order by s.sold_at)
        from public.sales s
        where s.tenant_id = public.current_tenant()
          and s.customer_id = cliente_id
          and s.payment_method = 'credit'
          and s.status = 'completed'
          and public.por_receber(s.id) > 0
    ), '[]'::jsonb);
end $fn$;

-- Recriadas, logo com EXECUTE de volta para PUBLIC. Tirar e dar so a quem deve.
revoke execute on function public.listar_categorias(), public.dividas(),
                           public.divida_do_cliente(uuid)
    from public, anon;
grant execute on function public.listar_categorias(), public.dividas(),
                          public.divida_do_cliente(uuid)
    to authenticated;
