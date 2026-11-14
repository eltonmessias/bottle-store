-- A loja e a conta do dono.
--
-- Cola isto no SQL Editor e corre. Nao ha nada para substituir: o teu
-- utilizador e lido do auth.users, que e onde o Supabase o pos quando o
-- criaste em Authentication -> Users.
--
-- Pode correr mais do que uma vez sem estragar nada.

begin;

insert into public.tenants (id, name, status, plan, session_end_minute)
values ('00000000-0000-0000-0000-000000000001', 'Big Brother', 'active', 'free', 1080)
on conflict (id) do nothing;

insert into public.tenant_counters (tenant_id, next_sale_number)
values ('00000000-0000-0000-0000-000000000001', 1)
on conflict (tenant_id) do nothing;

-- O dono e a conta mais antiga do Auth -- a primeira que criaste. O nome sai
-- da parte do email antes do @, e muda-se depois na aplicacao.
insert into public.users (id, tenant_id, name, role, email, active)
select u.id,
       '00000000-0000-0000-0000-000000000001',
       initcap(split_part(u.email, '@', 1)),
       'owner',
       u.email,
       true
from auth.users u
order by u.created_at
limit 1
on conflict (id) do update
   set tenant_id = excluded.tenant_id,
       role = 'owner',
       active = true;

commit;

-- Isto tem de mostrar uma linha, com 'owner' e 'Big Brother'. Se vier vazio,
-- nao ha nenhuma conta em Authentication -> Users.
select u.name as nome, u.role as papel, u.email, t.name as loja
from public.users u
join public.tenants t on t.id = u.tenant_id;
