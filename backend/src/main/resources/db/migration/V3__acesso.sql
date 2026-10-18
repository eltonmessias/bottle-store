-- ---------------------------------------------------------------------------
-- Retirar o acesso sem apagar a pessoa.
--
-- Apagar um perfil nao e opcao: sales.criado_por e stock_movements.criado_por
-- apontam para ele, e e o nome de quem registou cada venda. O que se retira e
-- a entrada na loja -- o historico fica como esta.
--
-- Isto tambem resolve a confusao de ter duas listas: apagar o utilizador no
-- Supabase Auth tira-lhe a forma de iniciar sessao, mas o perfil continua ca,
-- porque sao duas bases diferentes e nao ha chave estrangeira entre elas (o
-- esquema auth e do Supabase e nao existe num Postgres local).
-- ---------------------------------------------------------------------------

alter table profiles add column ativo boolean not null default true;

create index idx_profiles_ativo on profiles (ativo);
