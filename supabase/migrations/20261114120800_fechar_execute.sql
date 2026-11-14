-- Fechar o EXECUTE das funcoes.
--
-- Em Postgres, criar uma funcao concede EXECUTE a PUBLIC por omissao. Nao e
-- um detalhe: significa que todas as funcoes deste esquema ficaram
-- executaveis pelo papel anon -- quem tem a chave publica, que vai dentro do
-- pacote que o telemovel descarrega.
--
-- O revoke que existia na migracao das politicas nao chegava, porque corria
-- ANTES de estas funcoes serem criadas. Um "revoke all on all functions" so
-- apanha as que ja existem.
--
-- Isto era explorável, e nao em teoria. Com a chave publica e um id de venda:
--
--   por_receber('<id>')                     devolvia o que falta receber
--   venda_em_json(<linha forjada>)          devolvia os itens da venda,
--                                           com o unit_cost -- os precos de
--                                           compra da loja
--
-- As duas sao SECURITY DEFINER e nao verificavam o papel de quem chamava,
-- porque foram escritas para serem chamadas de dentro de outras funcoes. O
-- que faltava era impedir que fossem chamadas de fora.
--
-- A correcao tem tres partes, e as tres sao necessarias:

-- 1. Tirar o EXECUTE a todos, em todas as funcoes que ja existem.
revoke execute on all functions in schema public from public, anon, authenticated;

-- 2. Impedir que a proxima funcao criada repita o problema. Sem isto, quem
--    acrescentar uma funcao daqui a seis meses reabre o buraco sem saber.
alter default privileges in schema public revoke execute on functions from public;

-- 3. Devolver o EXECUTE so a quem precisa, funcao a funcao.

-- As ajudantes das politicas RLS. Tem de ficar executaveis pelo
-- authenticated, e isto nao e opcional: uma expressao de politica e avaliada
-- com os privilegios de quem faz a consulta, por isso sem EXECUTE aqui todas
-- as consultas passavam a falhar com "permission denied for function".
grant execute on function
    public.current_tenant(),
    public.current_user_role(),
    public.is_owner(),
    public.is_manager(),
    public.is_staff(),
    public.tenant_is_active()
    to authenticated;

-- O que a aplicacao chama. E a lista do encaminhador do lib/api.ts, e nada
-- mais: as funcoes internas -- venda_em_json, movimento_em_json,
-- produto_em_json, por_receber, caixa_aberta, proximo_numero_de_venda,
-- pagina, as de traducao -- deixam de ser chamaveis de fora. Nao precisam de
-- o ser: correm de dentro de funcoes SECURITY DEFINER, e ai o EXECUTE de
-- quem chamou nao conta.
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

-- E uma trava a mais nas duas que vazavam, para o caso de alguem lhes voltar
-- a dar EXECUTE sem pensar. Defesa em profundidade: a funcao passa a recusar
-- por si, e nao so por nao ser alcancavel.
create or replace function public.por_receber(venda_id uuid)
returns numeric
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare falta numeric;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    select s.total - coalesce((select sum(p.amount) from public.credit_payments p
                               where p.sale_id = s.id), 0)
      into falta
    from public.sales s
    where s.id = venda_id and s.tenant_id = public.current_tenant();
    return falta;
end $fn$;

create or replace function public.venda_em_json(v public.sales)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    -- A loja da linha tem de ser a de quem pergunta. Sem isto, uma linha
    -- forjada com o id de uma venda de outra loja trazia os itens dela.
    if v.tenant_id is distinct from public.current_tenant() then
        perform public.recusar('NAO_ENCONTRADO', 'Venda nao encontrada.');
    end if;

    return jsonb_build_object(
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
    );
end $fn$;

create or replace function public.movimento_em_json(m public.stock_movements)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('O livro de stock e do dono e do gerente.');
    end if;
    if m.tenant_id is distinct from public.current_tenant() then
        perform public.recusar('NAO_ENCONTRADO', 'Movimento nao encontrado.');
    end if;

    return jsonb_build_object(
        'id', m.id,
        'produtoId', m.product_id,
        'tipo', case m.kind
                    when 'opening'    then 'abertura'
                    when 'purchase'   then 'entrada'
                    when 'sale'       then 'venda'
                    when 'return'     then 'devolucao'
                    when 'adjustment' then 'ajuste'
                end,
        'qtdBase', m.base_quantity,
        'nota', m.note,
        'vendaId', m.sale_id,
        'ocorridoEm', m.occurred_at,
        'criadoEm', m.created_at,
        'criadoPor', m.created_by,
        'stockAtual', (select coalesce(sum(x.base_quantity), 0)
                       from public.stock_movements x
                       where x.product_id = m.product_id and x.tenant_id = m.tenant_id)
    );
end $fn$;

-- As tres acima foram recriadas, e um CREATE OR REPLACE devolve o EXECUTE a
-- PUBLIC. Tirar outra vez.
revoke execute on function public.por_receber(uuid),
                           public.venda_em_json(public.sales),
                           public.movimento_em_json(public.stock_movements)
    from public, anon, authenticated;
