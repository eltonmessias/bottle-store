-- A forma de cada resposta, contra o que o frontend espera.
--
-- Este ficheiro existe por causa das categorias. A listar_categorias
-- devolvia um array simples e o ecra pedia Pagina<Categoria>, por isso o
-- data.conteudo era undefined e a lista aparecia vazia -- sem erro nenhum. A
-- chamada devolvia 200, o react-query guardava o resultado, e quem criava uma
-- categoria via o pedido ter sucesso e a categoria nao aparecer.
--
-- Os 217 testes anteriores verificavam valores: o stock da 139, a receita da
-- 480. Nenhum verificava a FORMA, e a forma e metade do contrato. Um numero
-- certo dentro de um envelope errado nao chega ao ecra.
--
-- A lista de quem espera o que foi tirada dos hooks, um a um:
--
--   Pagina<T>   /products /customers /stock /stock/movements/:id
--               /profiles /sales /categories
--   array       /credit/debts /reports/top-products /credit/customers/:id
--   objeto      /me /sales/summary /reports/daily /reports/stock-value
--               /cash-session

\set ON_ERROR_STOP on

-- Uma pagina tem de ter as cinco chaves, e o conteudo tem de ser um array.
-- Faltar uma chave e o que faz uma lista aparecer vazia em vez de falhar.
create or replace function pg_temp.e_pagina(nome text, resposta jsonb)
returns void language plpgsql as $$
declare falta text;
begin
    foreach falta in array array['conteudo', 'pagina', 'tamanho', 'total', 'totalPaginas']
    loop
        if not (resposta ? falta) then
            raise exception 'FALHOU: % -- nao e uma pagina, falta a chave "%" (veio %)',
                nome, falta, left(resposta::text, 80);
        end if;
    end loop;
    if jsonb_typeof(resposta->'conteudo') is distinct from 'array' then
        raise exception 'FALHOU: % -- o conteudo devia ser um array, e %',
            nome, jsonb_typeof(resposta->'conteudo');
    end if;
    raise notice 'ok  % e uma pagina', nome;
end $$;

create or replace function pg_temp.e_array(nome text, resposta jsonb)
returns void language plpgsql as $$
begin
    if jsonb_typeof(resposta) is distinct from 'array' then
        raise exception 'FALHOU: % -- devia ser um array, e % (veio %)',
            nome, jsonb_typeof(resposta), left(resposta::text, 80);
    end if;
    raise notice 'ok  % e um array', nome;
end $$;

create or replace function pg_temp.tem_chaves(nome text, resposta jsonb, chaves text[])
returns void language plpgsql as $$
declare chave text;
begin
    foreach chave in array chaves
    loop
        if not (resposta ? chave) then
            raise exception 'FALHOU: % -- falta a chave "%" (veio %)',
                nome, chave, left(resposta::text, 80);
        end if;
    end loop;
    raise notice 'ok  % tem as chaves que o ecra le', nome;
end $$;

set role authenticated;
select auth.entrar_como('cafe0000-0000-0000-0000-000000000001');

-- ------------------------------------------------------------- as paginas
select pg_temp.e_pagina('/products', public.listar_produtos());
select pg_temp.e_pagina('/categories', public.listar_categorias());
select pg_temp.e_pagina('/customers', public.listar_clientes());
select pg_temp.e_pagina('/stock', public.listar_stock());
select pg_temp.e_pagina('/stock/movements/:id',
    public.movimentos_do_produto('c0000000-0000-0000-0000-000000000001'));
select pg_temp.e_pagina('/profiles', public.listar_perfis());
select pg_temp.e_pagina('/sales', public.listar_vendas(public.hoje_na_loja() - 30, public.hoje_na_loja()));

-- --------------------------------------------------------------- os arrays
select pg_temp.e_array('/credit/debts', public.dividas());
select pg_temp.e_array('/credit/customers/:id',
    public.divida_do_cliente('cd000000-0000-0000-0000-000000000001'));
select pg_temp.e_array('/reports/top-products',
    public.produtos_mais_vendidos(public.hoje_na_loja() - 30, public.hoje_na_loja()));

-- -------------------------------------------------------------- os objetos
select pg_temp.tem_chaves('/me', public.eu(),
    array['id', 'nome', 'papel', 'dono', 'ativo', 'loja']);
select pg_temp.tem_chaves('/sales/summary',
    public.resumo_de_vendas(public.hoje_na_loja() - 30, public.hoje_na_loja()),
    array['quantas', 'recebido', 'media', 'canceladas']);
select pg_temp.tem_chaves('/reports/daily',
    public.relatorio_diario(public.hoje_na_loja() - 30, public.hoje_na_loja()),
    array['dias', 'formasDePagamento']);
select pg_temp.tem_chaves('/reports/stock-value', public.valor_do_stock(),
    array['produtos', 'totalDeCusto', 'totalDeVenda']);
-- A interface SessaoDeCaixa do frontend e plana, e esta lista e ela.
select pg_temp.tem_chaves('/cash-session', public.sessao_de_caixa(),
    array['id', 'estado', 'abertaPor', 'abertaEm', 'expiraEm',
          'fechadaPor', 'fechadaEm', 'nota']);

-- E as tres de escrita tem de devolver a MESMA forma: os hooks fazem
-- cache.setQueryData com o que recebem, por isso uma forma diferente aqui
-- escreve-se na cache e o ecra fica sem dados.
select pg_temp.tem_chaves('POST /cash-session/extend', public.esticar_caixa(1),
    array['id', 'estado', 'abertaPor', 'abertaEm', 'expiraEm',
          'fechadaPor', 'fechadaEm', 'nota']);

-- ------------------------------------------- e as chaves de cada linha
-- Um envelope certo com uma linha a que falta uma chave da o mesmo problema
-- mais fundo: o produto aparece na lista e o preco aparece vazio.
select pg_temp.tem_chaves('um produto', public.listar_produtos()->'conteudo'->0,
    array['id', 'nome', 'categoriaId', 'categoriaNome', 'unidadeBase',
          'stockMinimo', 'stockInicial', 'stockAtual', 'abaixoDoMinimo',
          'ativo', 'niveis']);

select pg_temp.tem_chaves('um nivel de venda',
    public.listar_produtos()->'conteudo'->0->'niveis'->0,
    array['id', 'nome', 'fatorBase', 'precoCompra', 'precoVenda', 'ordem']);

select pg_temp.tem_chaves('uma venda',
    public.listar_vendas(public.hoje_na_loja() - 30, public.hoje_na_loja())->'conteudo'->0,
    array['id', 'numero', 'subtotal', 'desconto', 'total', 'formaPagamento',
          'formaPagamentoNome', 'clienteId', 'clienteNome', 'valorRecebido',
          'troco', 'estado', 'lucro', 'criadoPor', 'criadoEm', 'itens']);

select pg_temp.tem_chaves('um item de venda',
    public.listar_vendas(public.hoje_na_loja() - 30, public.hoje_na_loja())->'conteudo'->0->'itens'->0,
    array['id', 'produtoId', 'nivelId', 'produtoNome', 'nivelNome',
          'fatorBase', 'quantidade', 'precoVenda', 'precoCompra', 'totalDaLinha']);

select pg_temp.tem_chaves('uma linha de stock',
    public.listar_stock()->'conteudo'->0,
    array['produtoId', 'nome', 'unidadeBase', 'stock', 'stockMinimo',
          'abaixoDoMinimo', 'ativo']);

select pg_temp.tem_chaves('um utilizador', public.listar_perfis()->'conteudo'->0,
    array['id', 'nome', 'papel', 'dono', 'ativo', 'criadoEm']);

select pg_temp.tem_chaves('um cliente', public.listar_clientes()->'conteudo'->0,
    array['id', 'nome', 'telefone', 'nota', 'ativo', 'criadoEm']);

reset role;
