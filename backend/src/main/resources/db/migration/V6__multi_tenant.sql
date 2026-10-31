-- ---------------------------------------------------------------------------
-- V6__multi_tenant.sql
--
-- A loja deixa de ser implicita e passa a ser uma linha na base de dados.
--
-- Tres coisas acontecem aqui, por esta ordem:
--
--   1. Nasce `tenants`, e tudo o que existe passa a pertencer a uma loja.
--   2. O esquema passa a ingles e aproxima-se do modelo desenhado: o stock
--      inicial deixa de ser coluna e torna-se um movimento `opening`, os
--      niveis passam a `sale_units`, as vendas ganham numero por loja.
--   3. Entram as politicas de RLS por loja -- antes o RLS estava ligado sem
--      nenhuma politica, o que fechava a porta a todos menos ao dono das
--      tabelas; agora ha uma regra a dizer QUAL a loja que cada sessao ve.
--
-- Porque e que os nomes vao a ingles e o codigo Java fica em portugues: o
-- esquema e a parte que sobrevive a aplicacao e que outras ferramentas leem
-- (relatorios, BI, quem vier depois). O mapeamento faz-se em @Column, uma vez.
--
-- O que NAO vai a enum do Postgres: os estados de duas pontas ficam booleanos
-- (`active`), porque um enum de dois valores nao paga o que custa a alterar.
-- Os restantes ficam `text` com `check`, como ja estavam -- acrescentar um
-- valor a um check e uma linha; a um enum do Postgres, uma cerimonia.
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1. A loja
-- ===========================================================================

create table tenants (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    status text not null default 'active'
        check (status in ('active', 'trial', 'suspended')),
    plan text not null default 'free',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- A loja que ja existia. Tudo o que esta na base passa a ser dela.
insert into tenants (id, name, status, plan)
values ('00000000-0000-0000-0000-000000000001', 'Big Brother', 'active', 'owner');

-- Numeros de venda por loja. Uma sequence global dava numeros com buracos em
-- cada loja, e um numero de venda com buracos e um problema contabilistico,
-- nao uma questao de gosto.
create table tenant_counters (
    tenant_id uuid primary key references tenants (id) on delete cascade,
    next_sale_number bigint not null default 1
);

-- ===========================================================================
-- 2. profiles -> users
-- ===========================================================================

alter table profiles rename to users;

alter table users rename column nome to name;
alter table users rename column papel to role;
alter table users rename column ativo to active;
alter table users rename column criado_em to created_at;

alter table users rename constraint profiles_papel_check to users_role_check;
alter index idx_profiles_ativo rename to idx_users_active;

alter table users add column tenant_id uuid references tenants (id);
alter table users add column email text;
alter table users add column password_hash text;
alter table users add column last_login_at timestamptz;
alter table users add column updated_at timestamptz not null default now();

-- `auth_id` e o `sub` do token do Supabase. Ate agora era o proprio id da
-- linha; passa a coluna propria para que a autenticacao local possa chegar
-- sem mexer nas chaves estrangeiras de `sales.created_by`.
alter table users add column auth_id uuid;
update users set auth_id = id, tenant_id = '00000000-0000-0000-0000-000000000001';

alter table users alter column tenant_id set not null;
create unique index idx_users_auth on users (auth_id) where auth_id is not null;

-- O email e o login: unico em todas as lojas, porque quem o escreve no ecra
-- de entrada ainda nao disse a que loja pertence. Fica nulavel enquanto a
-- autenticacao e do Supabase, que guarda o email do seu lado.
create unique index idx_users_email on users (lower(email)) where email is not null;
create index idx_users_tenant on users (tenant_id, active);

-- Os papeis em ingles, como o resto do esquema.
alter table users drop constraint users_role_check;
update users set role = case role
    when 'dono' then 'owner'
    when 'gerente' then 'manager'
    when 'caixa' then 'cashier'
    else role end;
alter table users alter column role set default 'cashier';
alter table users add constraint users_role_check
    check (role in ('owner', 'manager', 'cashier'));

-- ===========================================================================
-- 3. categories
-- ===========================================================================

alter table categories rename column nome to name;
alter table categories add column tenant_id uuid references tenants (id);
alter table categories add column active boolean not null default true;
alter table categories add column created_at timestamptz not null default now();
alter table categories add column updated_at timestamptz not null default now();

update categories set tenant_id = '00000000-0000-0000-0000-000000000001';
alter table categories alter column tenant_id set not null;

-- O nome era unico em toda a base; passa a ser unico dentro da loja. Duas
-- lojas podem ambas ter "Cerveja" -- e de esperar que tenham.
alter table categories drop constraint categories_nome_key;
create unique index idx_categories_name on categories (tenant_id, lower(name));

-- ===========================================================================
-- 4. products
-- ===========================================================================

alter table products rename column nome to name;
alter table products rename column categoria_id to category_id;
alter table products rename column unidade_base to base_unit;
alter table products rename column stock_minimo to low_stock;
alter table products rename column ativo to active;
alter table products rename column criado_em to created_at;
alter index idx_products_categoria rename to idx_products_category;

alter table products add column tenant_id uuid references tenants (id);
alter table products add column updated_at timestamptz not null default now();

update products set tenant_id = '00000000-0000-0000-0000-000000000001';
alter table products alter column tenant_id set not null;

create unique index idx_products_name on products (tenant_id, lower(name));
create index idx_products_tenant on products (tenant_id, active);

-- ===========================================================================
-- 5. product_levels -> sale_units
-- ===========================================================================

alter table product_levels rename to sale_units;

alter table sale_units rename column produto_id to product_id;
alter table sale_units rename column nome to name;
alter table sale_units rename column fator_base to factor;
alter table sale_units rename column preco_compra to cost_price;
alter table sale_units rename column preco_venda to sale_price;
alter table sale_units rename column ordem to position;

alter table sale_units rename constraint product_levels_fator_base_check
    to sale_units_factor_check;
alter table sale_units rename constraint product_levels_preco_venda_check
    to sale_units_sale_price_check;
alter index idx_levels_produto rename to idx_sale_units_product;

alter table sale_units add column tenant_id uuid references tenants (id);
alter table sale_units add column active boolean not null default true;
alter table sale_units add column created_at timestamptz not null default now();
alter table sale_units add column updated_at timestamptz not null default now();

update sale_units set tenant_id = '00000000-0000-0000-0000-000000000001';
alter table sale_units alter column tenant_id set not null;

-- Dois niveis com o mesmo nome no mesmo produto sao um engano de dedo.
create unique index idx_sale_units_name on sale_units (product_id, lower(name));

-- ===========================================================================
-- 6. customers
-- ===========================================================================

alter table customers rename column nome to name;
alter table customers rename column telefone to phone;
alter table customers rename column nota to note;
alter table customers rename column ativo to active;
alter table customers rename column criado_em to created_at;
alter index idx_customers_ativo rename to idx_customers_active;

alter table customers add column tenant_id uuid references tenants (id);
alter table customers add column updated_at timestamptz not null default now();

update customers set tenant_id = '00000000-0000-0000-0000-000000000001';
alter table customers alter column tenant_id set not null;

drop index idx_customers_nome;
create unique index idx_customers_name on customers (tenant_id, lower(name));
create index idx_customers_phone on customers (tenant_id, phone);

-- ===========================================================================
-- 7. cash_sessions
--
-- A caixa fica aqui porque `sales` precisa de lhe apontar. Por decidir, e
-- deixado em aberto de proposito: se a sessao e por dia ou por pessoa. O
-- indice unico de baixo impoe uma sessao aberta por loja, que e a leitura
-- mais apertada -- se for por pessoa, troca-se por (tenant_id, opened_by).
--
-- O valor esperado em caixa NAO esta aqui: e a soma das vendas em dinheiro da
-- sessao mais o fundo de maneio. Guardar um numero que se sabe derivar e
-- arranjar maneira de ele ficar desactualizado.
-- ===========================================================================

create table cash_sessions (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references tenants (id),
    opened_by uuid not null references users (id),
    opened_at timestamptz not null default now(),
    opening_float numeric(12,2) not null default 0,
    closed_by uuid references users (id),
    closed_at timestamptz,
    counted_cash numeric(12,2),
    note text,
    created_at timestamptz not null default now(),
    check (closed_at is null or closed_at >= opened_at)
);

create index idx_cash_sessions_tenant on cash_sessions (tenant_id, opened_at);
create unique index idx_cash_sessions_aberta on cash_sessions (tenant_id)
    where closed_at is null;

-- ===========================================================================
-- 8. sales
-- ===========================================================================

alter table sales rename column cliente_id to customer_id;
alter table sales rename column forma_pagamento to payment_method;
alter table sales rename column desconto to discount;
alter table sales rename column valor_recebido to amount_received;
alter table sales rename column troco to change_due;
alter table sales rename column estado to status;
alter table sales rename column criado_por to created_by;
alter table sales rename column criado_em to created_at;

alter table sales rename constraint sales_forma_pagamento_check
    to sales_payment_method_check;
alter table sales rename constraint sales_estado_check to sales_status_check;
alter index idx_sales_criado_em rename to idx_sales_created_at;
alter index idx_sales_cliente rename to idx_sales_customer;

alter table sales add column tenant_id uuid references tenants (id);
alter table sales add column number bigint;
alter table sales add column subtotal numeric(12,2);
alter table sales add column cash_session_id uuid references cash_sessions (id);
alter table sales add column cancelled_by uuid references users (id);
alter table sales add column cancelled_at timestamptz;
alter table sales add column cancel_reason text;

-- `sold_at` e a hora do balcao; `created_at` e a hora em que a linha chegou a
-- base. Numa venda offline que sincroniza no dia seguinte sao dias diferentes,
-- e o relatorio tem de contar pelo balcao.
alter table sales add column sold_at timestamptz;

update sales set tenant_id = '00000000-0000-0000-0000-000000000001',
                 sold_at = created_at,
                 subtotal = total + discount;

alter table sales alter column tenant_id set not null;
alter table sales alter column sold_at set not null;
alter table sales alter column subtotal set not null;

-- Numeracao por loja, pela ordem em que as vendas aconteceram.
with numeradas as (
    select id, row_number() over (
        partition by tenant_id order by sold_at, id) as n
    from sales
)
update sales set number = numeradas.n
from numeradas where sales.id = numeradas.id;

alter table sales alter column number set not null;
create unique index idx_sales_number on sales (tenant_id, number);
create index idx_sales_tenant_sold on sales (tenant_id, sold_at);
create index idx_sales_tenant_customer on sales (tenant_id, customer_id, status);

insert into tenant_counters (tenant_id, next_sale_number)
select tenant_id, max(number) + 1 from sales group by tenant_id;

insert into tenant_counters (tenant_id, next_sale_number)
select id, 1 from tenants
on conflict (tenant_id) do nothing;

-- Estados e formas de pagamento em ingles.
alter table sales drop constraint sales_status_check;
update sales set status = case status
    when 'ativa' then 'completed'
    when 'cancelada' then 'cancelled'
    else status end;
alter table sales alter column status set default 'completed';
alter table sales add constraint sales_status_check
    check (status in ('completed', 'cancelled'));

alter table sales drop constraint sales_payment_method_check;
update sales set payment_method = case payment_method
    when 'dinheiro' then 'cash'
    when 'cartao' then 'card'
    when 'fiado' then 'credit'
    else payment_method end;
alter table sales add constraint sales_payment_method_check
    check (payment_method in ('cash', 'mpesa', 'emola', 'card', 'credit'));

-- Fiar sem dizer a quem e mercadoria que sai e nunca mais aparece. A regra
-- vivia so no backend; passa a viver tambem aqui, onde nao se esquece.
alter table sales add constraint sales_credit_needs_customer
    check (payment_method <> 'credit' or customer_id is not null);

-- ===========================================================================
-- 9. sale_items
-- ===========================================================================

alter table sale_items rename column venda_id to sale_id;
alter table sale_items rename column produto_id to product_id;
alter table sale_items rename column nivel_id to sale_unit_id;
alter table sale_items rename column nivel_nome to unit_name;
alter table sale_items rename column fator_base to factor;
alter table sale_items rename column quantidade to quantity;
alter table sale_items rename column preco_venda to unit_price;
alter table sale_items rename column preco_compra to unit_cost;

alter table sale_items rename constraint sale_items_quantidade_check
    to sale_items_quantity_check;
alter index idx_items_venda rename to idx_sale_items_sale;
alter index idx_items_produto rename to idx_sale_items_product;

alter table sale_items add column tenant_id uuid references tenants (id);
alter table sale_items add column product_name text;
alter table sale_items add column line_total numeric(12,2);

-- O nome do produto passa a ser copiado, como ja eram o preco e o fator:
-- renomear "Castle Lite" amanha nao deve reescrever a factura de hoje.
update sale_items si
set tenant_id = '00000000-0000-0000-0000-000000000001',
    product_name = p.name,
    line_total = round(si.quantity * si.unit_price, 2)
from products p where p.id = si.product_id;

alter table sale_items alter column tenant_id set not null;
alter table sale_items alter column product_name set not null;
alter table sale_items alter column line_total set not null;

-- `tenant_id` aqui e redundante com `sale_id` de proposito: sem ele, a
-- politica de RLS de sale_items tinha de fazer join a sales em cada linha
-- lida, e um relatorio de um mes sentia-o. Denormalizacao ao servico da
-- seguranca, nao do conforto.
create index idx_sale_items_tenant on sale_items (tenant_id, product_id);

-- ===========================================================================
-- 10. stock_movements
-- ===========================================================================

alter table stock_movements rename column produto_id to product_id;
alter table stock_movements rename column tipo to kind;
alter table stock_movements rename column qtd_base to base_quantity;
alter table stock_movements rename column venda_id to sale_id;
alter table stock_movements rename column nota to note;
alter table stock_movements rename column criado_por to created_by;
alter table stock_movements rename column criado_em to created_at;

alter table stock_movements rename constraint stock_movements_tipo_check
    to stock_movements_kind_check;
alter index idx_mov_produto rename to idx_stock_movements_product;
alter index idx_mov_venda rename to idx_stock_movements_sale;
alter index idx_mov_criado_em rename to idx_stock_movements_created_at;

alter table stock_movements add column tenant_id uuid references tenants (id);
alter table stock_movements add column unit_cost numeric(12,2);
alter table stock_movements add column sale_item_id uuid references sale_items (id);
alter table stock_movements add column occurred_at timestamptz;

update stock_movements set tenant_id = '00000000-0000-0000-0000-000000000001',
                           occurred_at = created_at;

alter table stock_movements alter column tenant_id set not null;
alter table stock_movements alter column occurred_at set not null;

alter table stock_movements drop constraint stock_movements_kind_check;
update stock_movements set kind = case kind
    when 'entrada' then 'purchase'
    when 'venda' then 'sale'
    when 'devolucao' then 'return'
    when 'ajuste' then 'adjustment'
    else kind end;
alter table stock_movements add constraint stock_movements_kind_check
    check (kind in ('opening', 'purchase', 'sale', 'return', 'adjustment'));

-- Um movimento de zero nao e um movimento.
alter table stock_movements add constraint stock_movements_quantity_not_zero
    check (base_quantity <> 0);

create index idx_stock_movements_tenant
    on stock_movements (tenant_id, product_id, occurred_at);

-- ---------------------------------------------------------------------------
-- O stock inicial deixa de ser coluna e torna-se o primeiro movimento.
--
-- Era a ultima excepcao a regra de que o stock e a soma do ledger: havia um
-- numero que se somava por fora e que se podia editar. Agora a conta e uma
-- soma e nada mais, e mexer no stock de arranque passa a ser um movimento
-- como outro qualquer -- com data, autor e nota.
-- ---------------------------------------------------------------------------

insert into stock_movements (
    id, tenant_id, product_id, kind, base_quantity, note,
    occurred_at, created_by, created_at)
select gen_random_uuid(), p.tenant_id, p.id, 'opening', p.stock_inicial,
       'Stock de arranque, antes de haver ledger.',
       p.created_at, null, p.created_at
from products p
where p.stock_inicial <> 0;

drop view stock_atual;
alter table products drop column stock_inicial;

-- Uma so abertura por produto: a segunda seria um stock inicial a dobrar.
create unique index idx_stock_movements_opening
    on stock_movements (product_id) where kind = 'opening';

-- ---------------------------------------------------------------------------
-- current_stock: agora e so a soma do ledger.
-- ---------------------------------------------------------------------------
create view current_stock as
select p.tenant_id,
       p.id as product_id,
       coalesce(sum(m.base_quantity), 0) as quantity
from products p
         left join stock_movements m on m.product_id = p.id
group by p.tenant_id, p.id;

alter view current_stock set (security_invoker = on);

-- ===========================================================================
-- 11. credit_payments
-- ===========================================================================

alter table credit_payments rename column venda_id to sale_id;
alter table credit_payments rename column valor to amount;
alter table credit_payments rename column forma_pagamento to payment_method;
alter table credit_payments rename column nota to note;
alter table credit_payments rename column criado_por to created_by;
alter table credit_payments rename column criado_em to created_at;

alter table credit_payments rename constraint credit_payments_valor_check
    to credit_payments_amount_check;
alter table credit_payments rename constraint credit_payments_forma_pagamento_check
    to credit_payments_payment_method_check;
alter index idx_pagamentos_venda rename to idx_credit_payments_sale;
alter index idx_pagamentos_criado_em rename to idx_credit_payments_created_at;

alter table credit_payments add column tenant_id uuid references tenants (id);
alter table credit_payments add column received_at timestamptz;

update credit_payments set tenant_id = '00000000-0000-0000-0000-000000000001',
                           received_at = created_at;

alter table credit_payments alter column tenant_id set not null;
alter table credit_payments alter column received_at set not null;

alter table credit_payments drop constraint credit_payments_payment_method_check;
update credit_payments set payment_method = case payment_method
    when 'dinheiro' then 'cash'
    when 'cartao' then 'card'
    else payment_method end;
-- Nunca 'credit': nao se paga um fiado com fiado.
alter table credit_payments add constraint credit_payments_payment_method_check
    check (payment_method in ('cash', 'mpesa', 'emola', 'card'));

create index idx_credit_payments_tenant on credit_payments (tenant_id, received_at);

-- ===========================================================================
-- 12. stock_balances e audit_log
--
-- As duas tabelas que ainda nao tem codigo que as escreva. Ficam criadas
-- porque o esquema e o contrato, e porque uma migracao a mais depois custa
-- mais do que estas linhas agora.
-- ===========================================================================

-- Saldo de stock no fim de cada mes fechado. E cache: apaga-se e recalcula-se
-- a partir do ledger sem perder nada. Existe para que o relatorio de hoje nao
-- tenha de somar tres anos de movimentos.
create table stock_balances (
    tenant_id uuid not null references tenants (id),
    product_id uuid not null references products (id),
    period_end date not null,
    base_quantity numeric(12,3) not null,
    computed_at timestamptz not null default now(),
    primary key (tenant_id, product_id, period_end)
);

-- Quem mudou o que. Um facto: nunca se altera nem se apaga.
create table audit_log (
    id uuid primary key default gen_random_uuid(),
    tenant_id uuid not null references tenants (id),
    actor_id uuid references users (id),
    action text not null,
    entity_type text not null,
    entity_id uuid,
    before jsonb,
    after jsonb,
    created_at timestamptz not null default now()
);

create index idx_audit_log_tenant on audit_log (tenant_id, created_at desc);
create index idx_audit_log_entity on audit_log (entity_type, entity_id);

-- ===========================================================================
-- 13. RLS por loja
--
-- Ate agora o RLS estava ligado sem politicas: fechava a porta a todos menos
-- ao dono das tabelas, e o backend e o dono. Servia para tapar a Data API do
-- Supabase, nao para separar lojas.
--
-- Agora ha uma politica, e ela le `app.tenant_id` da sessao. O backend pousa
-- esse valor no inicio de cada transacao.
--
-- Nota honesta sobre o alcance disto: o dono das tabelas ignora o RLS a nao
-- ser que se faca `force row level security`. Nao se faz aqui de proposito --
-- forcado, qualquer transacao que se esqueca de pousar o `app.tenant_id` (o
-- Flyway, um job, um psql de madrugada) passa a ver zero linhas em vez de dar
-- erro, que e a pior forma de falhar. O isolamento a serio esta em @TenantId
-- do Hibernate, que mete `tenant_id = ?` em cada consulta. Isto e a segunda
-- linha de defesa, e passa a primeira no dia em que a aplicacao se ligar com
-- um papel proprio em vez do dono -- que e o passo seguinte, nao este.
-- ===========================================================================

create or replace function current_tenant() returns uuid
    language sql stable
    as $$ select nullif(current_setting('app.tenant_id', true), '')::uuid $$;

alter table tenants enable row level security;
alter table tenant_counters enable row level security;
alter table users enable row level security;
alter table categories enable row level security;
alter table products enable row level security;
alter table sale_units enable row level security;
alter table customers enable row level security;
alter table cash_sessions enable row level security;
alter table sales enable row level security;
alter table sale_items enable row level security;
alter table stock_movements enable row level security;
alter table credit_payments enable row level security;
alter table stock_balances enable row level security;
alter table audit_log enable row level security;

create policy tenant_isolation on tenants
    using (id = current_tenant());

create policy tenant_isolation on tenant_counters
    using (tenant_id = current_tenant());
create policy tenant_isolation on users
    using (tenant_id = current_tenant());
create policy tenant_isolation on categories
    using (tenant_id = current_tenant());
create policy tenant_isolation on products
    using (tenant_id = current_tenant());
create policy tenant_isolation on sale_units
    using (tenant_id = current_tenant());
create policy tenant_isolation on customers
    using (tenant_id = current_tenant());
create policy tenant_isolation on cash_sessions
    using (tenant_id = current_tenant());
create policy tenant_isolation on sales
    using (tenant_id = current_tenant());
create policy tenant_isolation on sale_items
    using (tenant_id = current_tenant());
create policy tenant_isolation on stock_movements
    using (tenant_id = current_tenant());
create policy tenant_isolation on credit_payments
    using (tenant_id = current_tenant());
create policy tenant_isolation on stock_balances
    using (tenant_id = current_tenant());
create policy tenant_isolation on audit_log
    using (tenant_id = current_tenant());
