-- V1_1__seguranca.sql
--
-- Fecha o acesso direto as tabelas.
--
-- No Supabase, tudo o que esta no esquema `public` e exposto pela Data API
-- (PostgREST). Sem isto, quem tiver a chave anon - que vai dentro do
-- JavaScript, a vista de todos - le e escreve nas tabelas por fora do backend,
-- contornando as regras de stock, os precos e os papeis.
--
-- Com RLS ligado e nenhuma politica criada, qualquer papel que nao seja o dono
-- das tabelas fica sem acesso nenhum. O backend liga-se como dono e nao e
-- afetado: continua a ser ele a decidir tudo.
--
-- Num Postgres normal (desenvolvimento local, testes) isto nao muda nada -
-- tambem ai a aplicacao e dona das tabelas.

alter table profiles enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table product_levels enable row level security;
alter table sales enable row level security;
alter table sale_items enable row level security;
alter table stock_movements enable row level security;

-- Uma vista corre, por omissao, com as permissoes de quem a criou - e isso
-- deixaria ler o stock por cima do RLS das tabelas. Assim passa a correr com
-- as permissoes de quem pergunta.
alter view stock_atual set (security_invoker = on);
