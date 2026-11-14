-- As categorias devolviam um array simples, e o ecra espera uma pagina.
--
-- O hook e este, e nunca mudou:
--
--     pedir<Pagina<Categoria>>('/categories', { parametros: { size: 100 } })
--
-- Com um array simples, o data.conteudo e undefined e a lista aparece vazia.
-- Sem erro nenhum: a chamada devolve 200, o react-query guarda o resultado, e
-- a caixa de escolha de categoria fica so com "Todas". Quem cria uma
-- categoria ve o pedido ter sucesso e a categoria nao aparecer.
--
-- Varri as outras todas antes de corrigir esta, para nao andar a emendar uma
-- e esperar pelo proximo relato:
--
--   esperam Pagina<T>   /products /customers /stock /stock/movements/:id
--                       /profiles /sales /categories
--   esperam array       /credit/debts /reports/top-products
--                       /credit/customers/:id
--
-- Das dez, so esta estava trocada. As outras nove ja batiam.

create or replace function public.listar_categorias(
    pagina integer default 0, tamanho integer default 100)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As categorias sao do dono e do gerente.');
    end if;

    select count(*) into total from public.categories where tenant_id = loja;

    select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) order by c.name)
      into linhas
    from (
        select * from public.categories
        where tenant_id = loja
        order by name
        limit tamanho offset pagina * tamanho
    ) c;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

-- A antiga, sem parametros, tem de sair: com as duas o PostgREST nao sabe
-- qual escolher quando o pedido nao traz argumentos, e recusa as duas.
drop function if exists public.listar_categorias();

revoke execute on function public.listar_categorias(integer, integer) from public, anon;
grant execute on function public.listar_categorias(integer, integer) to authenticated;

-- ------------------------------------------ criadaEm vs criadoEm

-- A interface Venda do frontend tem 'criadoEm'; a venda_em_json emitia
-- 'criadaEm'. Concordancia de genero a mais: a venda e feminina, a chave e
-- que nao. O ecra lia undefined e mostrava a data como "—".
--
-- Apanhado pelo teste de formas, nao por um relato: e o tipo de erro que nao
-- da erro. Nenhuma das 217 afirmacoes anteriores verificava as chaves das
-- respostas -- verificavam os valores, que estavam todos certos dentro de um
-- envelope com um nome trocado.
create or replace function public.venda_em_json(v public.sales)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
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
        'criadoEm', v.created_at,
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

revoke execute on function public.venda_em_json(public.sales) from public, anon, authenticated;
