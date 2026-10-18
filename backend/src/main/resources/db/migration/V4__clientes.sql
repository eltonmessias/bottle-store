-- ---------------------------------------------------------------------------
-- customers: quem compra, para a venda poder ter dono.
--
-- Primeira peca da Parte 2. Por si so serve para saber a quem se vendeu; e a
-- base do fiado, que precisa de uma divida por cliente.
--
-- O cliente nunca se apaga, pela mesma razao do produto e do perfil: a venda
-- que ficou em seu nome tem de continuar a apontar para alguem. Desativa-se.
-- ---------------------------------------------------------------------------

create table customers (
    id uuid primary key default gen_random_uuid(),
    nome text not null,
    telefone text,
    nota text,
    ativo boolean not null default true,
    criado_em timestamptz not null default now()
);

-- Dois clientes com o mesmo nome na mesma loja sao um engano, nao um caso.
create unique index idx_customers_nome on customers (lower(nome));

create index idx_customers_ativo on customers (ativo);

-- A mesma linha de sempre: sem isto a tabela fica exposta pela Data API do
-- Supabase a quem tiver a chave anon.
alter table customers enable row level security;
