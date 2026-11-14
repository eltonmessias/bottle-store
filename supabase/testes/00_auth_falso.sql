-- Um auth.users suficiente para testar as politicas sem uma conta Supabase.
--
-- No Supabase, o auth.uid() le o sub do JWT que chegou no pedido. Aqui le uma
-- variavel de sessao que o teste poe a mao. E a mesma funcao com o mesmo nome
-- e o mesmo tipo de retorno, por isso as politicas que a usam nao sabem a
-- diferenca -- e sao as politicas que estamos a testar, nao o Auth.
--
-- Isto nunca vai para a base de producao: vive em supabase/testes, nao em
-- supabase/migrations.

create schema if not exists auth;

create table if not exists auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique,
    created_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$ select nullif(current_setting('testes.uid', true), '')::uuid $$;

-- Entrar na pele de alguem, para o resto da sessao.
--
-- O set_config leva false, nao true: true e local a transacao, e o psql faz
-- autocommit, por isso o uid era esquecido antes da consulta seguinte -- e
-- todas as politicas respondiam a um auth.uid() nulo.
create or replace function auth.entrar_como(quem uuid)
returns void
language sql
as $$ select set_config('testes.uid', coalesce(quem::text, ''), false) $$;
