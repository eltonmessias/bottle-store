-- Os papeis que o Supabase cria por si. Localmente criam-se a mao, para que
-- as politicas sejam testadas como o telemovel as encontra -- e nao como o
-- dono da tabela, a quem o RLS nao se aplica e para quem tudo passa.
do $$
begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin noinherit;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin noinherit bypassrls;
    end if;
end $$;

grant usage on schema public to anon, authenticated, service_role;

-- No Supabase o authenticated chega ao auth.uid(); aqui tem de se dizer.
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.entrar_como(uuid) to authenticated;
grant select on auth.users to service_role;
