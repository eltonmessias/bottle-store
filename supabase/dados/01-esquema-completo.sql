-- Todas as migracoes, por ordem, num ficheiro so.
-- Gerado por juntar supabase/migrations/*.sql -- nao editar aqui.

-- ==============================================================
-- 20261114120000_esquema.sql
-- ==============================================================
-- O esquema da loja, para Supabase.
--
-- Vem das migracoes V1 a V7 do esquema anterior, aplicadas por ordem a uma base
-- limpa e extraidas de la com pg_dump: e o esquema que estava a correr, nao
-- uma reconstrucao de memoria.
--
-- Tres coisas mudam, e todas por causa do Supabase Auth:
--
--   users.id passa a ser o id do auth.users. Antes era um id nosso com uma
--   coluna auth_id a apontar para o Supabase; agora e a mesma chave, o que
--   poupa um salto em cada politica RLS -- e as politicas correm em todas as
--   linhas de todas as consultas.
--
--   users.password_hash desaparece. A password passa a viver no auth.users,
--   cifrada pelo Supabase. Nao ha duas verdades sobre a mesma password.
--
--   users.auth_id desaparece com ela, por ser agora o proprio id.
--
-- O resto -- o livro de stock, a numeracao por loja, os factos imutaveis --
-- fica como estava. Nada disto dependia da aplicacao que estava a frente.

-- ----------------------------------------------------------- tabelas

CREATE TABLE public.audit_log (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    actor_id uuid,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid,
    before jsonb,
    after jsonb,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.cash_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    tenant_id uuid NOT NULL,
    opened_by uuid NOT NULL,
    opened_at timestamp with time zone DEFAULT now() NOT NULL,
    closed_by uuid,
    closed_at timestamp with time zone,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    CONSTRAINT cash_sessions_check CHECK (((closed_at IS NULL) OR (closed_at >= opened_at))),
    CONSTRAINT cash_sessions_expiry_after_opening CHECK ((expires_at > opened_at))
);

CREATE TABLE public.categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    tenant_id uuid NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.credit_payments (
    id uuid NOT NULL,
    sale_id uuid NOT NULL,
    amount numeric(12,2) NOT NULL,
    payment_method text NOT NULL,
    note text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid NOT NULL,
    received_at timestamp with time zone NOT NULL,
    CONSTRAINT credit_payments_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT credit_payments_payment_method_check CHECK ((payment_method = ANY (ARRAY['cash'::text, 'mpesa'::text, 'emola'::text, 'card'::text])))
);

CREATE TABLE public.products (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    category_id uuid,
    base_unit text DEFAULT 'unidade'::text NOT NULL,
    low_stock numeric(12,3) DEFAULT 0 NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.stock_movements (
    id uuid NOT NULL,
    product_id uuid NOT NULL,
    kind text NOT NULL,
    base_quantity numeric(12,3) NOT NULL,
    sale_id uuid,
    note text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid NOT NULL,
    unit_cost numeric(12,2),
    sale_item_id uuid,
    occurred_at timestamp with time zone NOT NULL,
    CONSTRAINT stock_movements_kind_check CHECK ((kind = ANY (ARRAY['opening'::text, 'purchase'::text, 'sale'::text, 'return'::text, 'adjustment'::text]))),
    CONSTRAINT stock_movements_quantity_not_zero CHECK ((base_quantity <> (0)::numeric))
);

CREATE TABLE public.customers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    phone text,
    note text,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    tenant_id uuid NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.sale_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    sale_id uuid NOT NULL,
    product_id uuid NOT NULL,
    sale_unit_id uuid,
    unit_name text NOT NULL,
    factor numeric(12,3) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    unit_cost numeric(12,2) DEFAULT 0 NOT NULL,
    tenant_id uuid NOT NULL,
    product_name text NOT NULL,
    line_total numeric(12,2) NOT NULL,
    CONSTRAINT sale_items_quantity_check CHECK ((quantity > (0)::numeric))
);

CREATE TABLE public.sale_units (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    product_id uuid NOT NULL,
    name text NOT NULL,
    factor numeric(12,3) NOT NULL,
    cost_price numeric(12,2) DEFAULT 0 NOT NULL,
    sale_price numeric(12,2) NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    tenant_id uuid NOT NULL,
    active boolean DEFAULT true NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT sale_units_factor_check CHECK ((factor > (0)::numeric)),
    CONSTRAINT sale_units_sale_price_check CHECK ((sale_price >= (0)::numeric))
);

CREATE TABLE public.sales (
    id uuid NOT NULL,
    total numeric(12,2) NOT NULL,
    discount numeric(12,2) DEFAULT 0 NOT NULL,
    payment_method text NOT NULL,
    amount_received numeric(12,2),
    change_due numeric(12,2) DEFAULT 0 NOT NULL,
    status text DEFAULT 'completed'::text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    customer_id uuid,
    tenant_id uuid NOT NULL,
    number bigint NOT NULL,
    subtotal numeric(12,2) NOT NULL,
    cash_session_id uuid,
    cancelled_by uuid,
    cancelled_at timestamp with time zone,
    cancel_reason text,
    sold_at timestamp with time zone NOT NULL,
    CONSTRAINT sales_credit_needs_customer CHECK (((payment_method <> 'credit'::text) OR (customer_id IS NOT NULL))),
    CONSTRAINT sales_payment_method_check CHECK ((payment_method = ANY (ARRAY['cash'::text, 'mpesa'::text, 'emola'::text, 'card'::text, 'credit'::text]))),
    CONSTRAINT sales_status_check CHECK ((status = ANY (ARRAY['completed'::text, 'cancelled'::text])))
);

CREATE TABLE public.stock_balances (
    tenant_id uuid NOT NULL,
    product_id uuid NOT NULL,
    period_end date NOT NULL,
    base_quantity numeric(12,3) NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.tenant_counters (
    tenant_id uuid NOT NULL,
    next_sale_number bigint DEFAULT 1 NOT NULL
);

CREATE TABLE public.tenants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    status text DEFAULT 'active'::text NOT NULL,
    plan text DEFAULT 'free'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    session_end_minute smallint DEFAULT 1080 NOT NULL,
    CONSTRAINT tenants_session_end_minute_check CHECK (((session_end_minute >= 0) AND (session_end_minute <= 1439))),
    CONSTRAINT tenants_status_check CHECK ((status = ANY (ARRAY['active'::text, 'trial'::text, 'suspended'::text])))
);

CREATE TABLE public.users (
    id uuid NOT NULL,
    name text NOT NULL,
    role text DEFAULT 'cashier'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    active boolean DEFAULT true NOT NULL,
    tenant_id uuid NOT NULL,
    email text,
    last_login_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['owner'::text, 'manager'::text, 'cashier'::text])))
);

-- ------------------------------------------- chaves primarias e unicas

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.cash_sessions
    ADD CONSTRAINT cash_sessions_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.credit_payments
    ADD CONSTRAINT credit_payments_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sale_units
    ADD CONSTRAINT sale_units_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.stock_balances
    ADD CONSTRAINT stock_balances_pkey PRIMARY KEY (tenant_id, product_id, period_end);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.tenant_counters
    ADD CONSTRAINT tenant_counters_pkey PRIMARY KEY (tenant_id);
ALTER TABLE ONLY public.tenants
    ADD CONSTRAINT tenants_pkey PRIMARY KEY (id);

-- ------------------------------------------------------ chaves externas

ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES public.users(id);
ALTER TABLE ONLY public.audit_log
    ADD CONSTRAINT audit_log_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.cash_sessions
    ADD CONSTRAINT cash_sessions_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.cash_sessions
    ADD CONSTRAINT cash_sessions_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.cash_sessions
    ADD CONSTRAINT cash_sessions_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.categories
    ADD CONSTRAINT categories_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.credit_payments
    ADD CONSTRAINT credit_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.credit_payments
    ADD CONSTRAINT credit_payments_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.credit_payments
    ADD CONSTRAINT credit_payments_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id);
ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.sale_units
    ADD CONSTRAINT sale_units_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.categories(id);
ALTER TABLE ONLY public.products
    ADD CONSTRAINT products_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_unit_id_fkey FOREIGN KEY (sale_unit_id) REFERENCES public.sale_units(id);
ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);
ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.sale_items
    ADD CONSTRAINT sale_items_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.sale_units
    ADD CONSTRAINT sale_units_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_cancelled_by_fkey FOREIGN KEY (cancelled_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_cash_session_id_fkey FOREIGN KEY (cash_session_id) REFERENCES public.cash_sessions(id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES public.customers(id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.sales
    ADD CONSTRAINT sales_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.stock_balances
    ADD CONSTRAINT stock_balances_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);
ALTER TABLE ONLY public.stock_balances
    ADD CONSTRAINT stock_balances_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_sale_item_id_fkey FOREIGN KEY (sale_item_id) REFERENCES public.sale_items(id);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);
ALTER TABLE ONLY public.stock_movements
    ADD CONSTRAINT stock_movements_sale_id_fkey FOREIGN KEY (sale_id) REFERENCES public.sales(id);
ALTER TABLE ONLY public.tenant_counters
    ADD CONSTRAINT tenant_counters_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id);

-- ------------------------------------------------------------- indices

CREATE INDEX idx_audit_log_entity ON public.audit_log USING btree (entity_type, entity_id);
CREATE INDEX idx_audit_log_tenant ON public.audit_log USING btree (tenant_id, created_at DESC);
CREATE UNIQUE INDEX idx_cash_sessions_aberta ON public.cash_sessions USING btree (tenant_id) WHERE (closed_at IS NULL);
CREATE INDEX idx_cash_sessions_tenant ON public.cash_sessions USING btree (tenant_id, opened_at);
CREATE UNIQUE INDEX idx_categories_name ON public.categories USING btree (tenant_id, lower(name));
CREATE INDEX idx_credit_payments_created_at ON public.credit_payments USING btree (created_at);
CREATE INDEX idx_credit_payments_sale ON public.credit_payments USING btree (sale_id);
CREATE INDEX idx_credit_payments_tenant ON public.credit_payments USING btree (tenant_id, received_at);
CREATE INDEX idx_customers_active ON public.customers USING btree (active);
CREATE UNIQUE INDEX idx_customers_name ON public.customers USING btree (tenant_id, lower(name));
CREATE INDEX idx_customers_phone ON public.customers USING btree (tenant_id, phone);
CREATE INDEX idx_products_category ON public.products USING btree (category_id);
CREATE UNIQUE INDEX idx_products_name ON public.products USING btree (tenant_id, lower(name));
CREATE INDEX idx_products_tenant ON public.products USING btree (tenant_id, active);
CREATE INDEX idx_sale_items_product ON public.sale_items USING btree (product_id);
CREATE INDEX idx_sale_items_sale ON public.sale_items USING btree (sale_id);
CREATE INDEX idx_sale_items_tenant ON public.sale_items USING btree (tenant_id, product_id);
CREATE UNIQUE INDEX idx_sale_units_name ON public.sale_units USING btree (product_id, lower(name));
CREATE INDEX idx_sale_units_product ON public.sale_units USING btree (product_id);
CREATE INDEX idx_sales_created_at ON public.sales USING btree (created_at);
CREATE INDEX idx_sales_customer ON public.sales USING btree (customer_id);
CREATE UNIQUE INDEX idx_sales_number ON public.sales USING btree (tenant_id, number);
CREATE INDEX idx_sales_tenant_customer ON public.sales USING btree (tenant_id, customer_id, status);
CREATE INDEX idx_sales_tenant_sold ON public.sales USING btree (tenant_id, sold_at);
CREATE INDEX idx_stock_movements_created_at ON public.stock_movements USING btree (created_at);
CREATE UNIQUE INDEX idx_stock_movements_opening ON public.stock_movements USING btree (product_id) WHERE (kind = 'opening'::text);
CREATE INDEX idx_stock_movements_product ON public.stock_movements USING btree (product_id);
CREATE INDEX idx_stock_movements_sale ON public.stock_movements USING btree (sale_id);
CREATE INDEX idx_stock_movements_tenant ON public.stock_movements USING btree (tenant_id, product_id, occurred_at);
CREATE INDEX idx_users_active ON public.users USING btree (active);
CREATE UNIQUE INDEX idx_users_email ON public.users USING btree (lower(email)) WHERE (email IS NOT NULL);
CREATE INDEX idx_users_tenant ON public.users USING btree (tenant_id, active);

-- -------------------------------------------------------------- vistas

CREATE VIEW public.current_stock WITH (security_invoker='on') AS
 SELECT p.tenant_id,
    p.id AS product_id,
    COALESCE(sum(m.base_quantity), (0)::numeric) AS quantity
   FROM (public.products p
     LEFT JOIN public.stock_movements m ON ((m.product_id = p.id)))
  GROUP BY p.tenant_id, p.id;

CREATE VIEW public.open_cash_session WITH (security_invoker='on') AS
 SELECT id,
    tenant_id,
    opened_by,
    opened_at,
    closed_by,
    closed_at,
    note,
    created_at,
    expires_at
   FROM public.cash_sessions s
  WHERE ((closed_at IS NULL) AND (expires_at > now()));


-- ----------------------------------------------- a ligacao ao Supabase Auth

-- Cada utilizador da loja e um utilizador do Auth, com a mesma chave.
-- ON DELETE CASCADE: apagar a conta no Auth apaga a linha daqui. Nao apaga
-- nada do que essa pessoa registou -- as vendas e os movimentos apontam para
-- ela com ON DELETE NO ACTION, por isso o Postgres recusa apagar quem ja
-- vendeu. Quem sai perde o acesso (active = false), nao a assinatura do que
-- fez.
ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_id_fkey FOREIGN KEY (id)
    REFERENCES auth.users(id) ON DELETE CASCADE;

-- ==============================================================
-- 20261114120100_rls.sql
-- ==============================================================
-- Quem pode ver e mexer em que, imposto pelo Postgres.
--
-- Antes isto vivia na aplicacao, ao lado de cada operacao, que olhava para o
-- papel antes de deixar entrar. Agora o telemovel fala com o Postgres
-- directamente, e uma verificacao feita no telemovel nao vale nada -- quem
-- sabe o endereco e a chave anonima faz o pedido a mao. A regra tem de estar
-- onde os dados estao.
--
-- A matriz e a mesma que ja se impunha, conferida operacao a operacao:
--
--                            dono  gerente  caixa
--   produtos, precos (ler)     x       x       x
--   produtos (mexer)           x       x
--   clientes (ler)             x       x       x
--   clientes (mexer)           x       x
--   categorias                 x       x
--   vender                     x       x       x
--   ver e cancelar vendas      x       x
--   stock e movimentos         x       x
--   fiado: dividas todas       x       x
--   fiado: de um cliente       x       x       x
--   relatorios                 x
--   utilizadores               x
--   sessao de caixa            x
--
-- Duas coisas a reparar nesta tabela, porque nao sao obvias:
--
--   O caixa vende mas nao ve vendas. Nem as suas. Era assim antes e
--   mantem-se: ele registra e segue, nao folheia o dia.
--
--   O caixa ve o stock mas nao os movimentos. O stock chega-lhe no produto
--   (era o stockAtual do ProdutoResposta); o livro que o explica, nao. Por
--   isso a vista current_stock e security definer e filtra a loja por
--   dentro, em vez de depender da politica de quem pergunta.

-- ------------------------------------------------------------- quem pergunta

-- A loja de quem esta a falar.
--
-- SECURITY DEFINER e obrigatorio, nao preferencia: esta funcao e usada nas
-- politicas da propria tabela users, e uma consulta a users de dentro de uma
-- politica de users entra em recursao infinita. Correndo como dona da tabela,
-- a consulta de dentro nao passa pelas politicas e a recursao nao acontece.
--
-- O search_path fixo vai com ela. Uma funcao SECURITY DEFINER sem search_path
-- fixo corre com o do caller, e quem puder criar um esquema seu a frente do
-- public passa a decidir que tabela e que esta funcao le.
--
-- active na condicao: a quem perdeu o acesso a funcao devolve null, e
-- tenant_id = null e falso para todas as linhas. Perder o acesso fecha a
-- porta na consulta seguinte, sem ser preciso expirar o token.
create or replace function public.current_tenant()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select tenant_id from public.users where id = auth.uid() and active
$$;

-- O papel de quem esta a falar: owner, manager, cashier, ou null.
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select role from public.users where id = auth.uid() and active
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() = 'owner' $$;

-- Dono ou gerente: e o corte que aparece mais vezes na matriz.
create or replace function public.is_manager()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() in ('owner', 'manager') $$;

-- Qualquer pessoa com acesso a esta loja.
create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$ select public.current_user_role() in ('owner', 'manager', 'cashier') $$;

-- A loja esta a funcionar? Uma loja suspensa nao le nem escreve nada.
create or replace function public.tenant_is_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1 from public.tenants
        where id = public.current_tenant() and status in ('active', 'trial')
    )
$$;

-- ------------------------------------------------------- fora com as antigas

-- As politicas antigas eram uma por tabela, so com USING. USING nao e
-- verificado num INSERT: enquanto era a aplicacao a por o tenant_id isso nunca
-- se notou, porque nenhum cliente escrevia directamente. Agora o telemovel
-- escreve, e uma politica so com USING deixa-o inserir uma linha com o
-- tenant_id de outra loja. Sao substituidas por politicas por comando.
do $$
declare t text;
begin
    foreach t in array array[
        'tenants', 'users', 'categories', 'products', 'sale_units', 'customers',
        'sales', 'sale_items', 'stock_movements', 'credit_payments',
        'cash_sessions', 'stock_balances', 'audit_log', 'tenant_counters'
    ]
    loop
        execute format('drop policy if exists tenant_isolation on public.%I', t);
        execute format('alter table public.%I enable row level security', t);
    end loop;
end $$;

-- ---------------------------------------------------------------- a propria loja

-- Toda a gente le a sua loja: o ecra precisa do nome e da hora de fecho.
create policy loja_ler on public.tenants
    for select using (id = public.current_tenant() and public.is_staff());

-- Mudar a hora de fecho e do dono.
create policy loja_mudar on public.tenants
    for update using (id = public.current_tenant() and public.is_owner())
    with check (id = public.current_tenant() and public.is_owner());

-- ------------------------------------------------------------------ utilizadores

-- Cada um ve-se a si. E o /me, e vale mesmo a quem nao e dono.
create policy utilizador_ve_se on public.users
    for select using (id = auth.uid());

-- O dono ve a equipa toda.
create policy utilizadores_ler on public.users
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- Mudar papel, retirar e devolver acesso: do dono.
--
-- Criar nao esta aqui. Um utilizador novo nasce no auth.users, e isso so a
-- chave de servico pode fazer -- numa Edge Function, nunca no telemovel. A
-- linha desta tabela nasce com ele, pelo gatilho.
create policy utilizadores_mudar on public.users
    for update using (tenant_id = public.current_tenant() and public.is_owner())
    with check (tenant_id = public.current_tenant() and public.is_owner());

-- --------------------------------------------------------------------- catalogo

create policy categorias_ler on public.categories
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy categorias_criar on public.categories
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

-- O caixa le produtos e precos: e o que ele tem no balcao. O stock vem-lhe
-- pela vista current_stock, que o traz somado e sem o historico.
create policy produtos_ler on public.products
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy produtos_criar on public.products
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy produtos_mudar on public.products
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

create policy unidades_ler on public.sale_units
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy unidades_criar on public.sale_units
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy unidades_mudar on public.sale_units
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

-- Apagar um produto e desativa-lo (active = false). Nao ha DELETE em lado
-- nenhum do catalogo: um produto apagado levava com ele as vendas que o
-- citam, e o historico da loja nao se apaga para arrumar uma lista.

-- --------------------------------------------------------------------- clientes

create policy clientes_ler on public.customers
    for select using (tenant_id = public.current_tenant() and public.is_staff());

create policy clientes_criar on public.customers
    for insert with check (
        tenant_id = public.current_tenant() and public.is_manager()
        and public.tenant_is_active());

create policy clientes_mudar on public.customers
    for update using (tenant_id = public.current_tenant() and public.is_manager())
    with check (tenant_id = public.current_tenant() and public.is_manager());

-- ----------------------------------------------------------------------- vendas

-- Ler vendas e do dono e do gerente. O caixa vende e segue.
create policy vendas_ler on public.sales
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy itens_ler on public.sale_items
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- Nao ha politica de INSERT, de UPDATE nem de DELETE em sales, sale_items,
-- stock_movements, credit_payments, cash_sessions nem tenant_counters, e isso
-- e deliberado: sem politica, o Postgres recusa. Estas tabelas sao factos, e
-- um facto nao se escreve a mao a partir de um telemovel -- escreve-se pelas
-- funcoes que impoem as regras (registar_venda, cancelar_venda, mover_stock,
-- receber_pagamento, abrir_caixa...), que correm como donas e validam o
-- stock, a caixa e a numeracao antes de gravar.
--
-- E isto que mantem a garantia que antes vinha de ter o SQL todo do lado de
-- dentro: ninguem insere uma venda sem o movimento de stock que lhe pertence.

-- ------------------------------------------------------------------------ stock

create policy movimentos_ler on public.stock_movements
    for select using (tenant_id = public.current_tenant() and public.is_manager());

create policy saldos_ler on public.stock_balances
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- ------------------------------------------------------------------------ fiado

-- As dividas todas sao do dono e do gerente. O caixa ve a de um cliente de
-- cada vez, e por uma funcao -- nao por esta tabela.
create policy pagamentos_ler on public.credit_payments
    for select using (tenant_id = public.current_tenant() and public.is_manager());

-- -------------------------------------------------------------- sessao de caixa

-- O historico da caixa e do dono, como sempre foi.
create policy caixa_ler on public.cash_sessions
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- ---------------------------------------------------------------------- auditoria

create policy auditoria_ler on public.audit_log
    for select using (tenant_id = public.current_tenant() and public.is_owner());

-- O contador de vendas nao se le nem se escreve de fora: so a funcao que
-- atribui numeros lhe toca. Fica com RLS ligado e sem politica nenhuma.

-- ------------------------------------------------- as duas vistas, outra vez

-- As duas vistas vieram do esquema anterior com security_invoker='on', porque
-- la ja se tinha decidido quem podia perguntar antes de chegar ao SQL.
-- Aqui nao: com invoker, a vista corre com as politicas de quem pergunta, e o
-- caixa -- que nao ve stock_movements -- receberia zero em todos os produtos.
-- Zero nao e um erro visivel: e uma loja que parece vazia.
--
-- Passam a correr como suas donas, com a loja filtrada por dentro. A vista
-- deixa de depender da politica de quem pergunta e passa a impor a sua.

create or replace view public.current_stock
    with (security_invoker = 'off') as
select p.tenant_id,
       p.id as product_id,
       coalesce(sum(m.base_quantity), 0::numeric) as quantity
  from public.products p
  left join public.stock_movements m on m.product_id = p.id
 where p.tenant_id = public.current_tenant()
   and public.is_staff()
 group by p.tenant_id, p.id;

-- A caixa aberta e a unica coisa da caixa que o caixa precisa de saber: se
-- pode vender. O historico continua a ser so do dono, pela tabela.
create or replace view public.open_cash_session
    with (security_invoker = 'off') as
select id, tenant_id, opened_by, opened_at, closed_by, closed_at, note,
       created_at, expires_at
  from public.cash_sessions
 where tenant_id = public.current_tenant()
   and public.is_staff()
   and closed_at is null
   and expires_at > now();

-- ------------------------------------------------------------------- os grants

-- As politicas dizem quais linhas; os grants dizem se a tabela se ve. Faltar
-- um grant da "permission denied for table", que nao se parece nada com uma
-- politica a recusar, e manda-se depurar a politica errada durante uma hora.
--
-- O papel authenticated e o de quem entrou; o anon e de quem nao entrou.
-- Nesta aplicacao nada e publico: o anon nao leva nada. Uma loja nao tem
-- pagina aberta ao publico, tem pessoal.

revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;

grant select on public.tenants, public.users, public.categories,
               public.products, public.sale_units, public.customers,
               public.sales, public.sale_items, public.stock_movements,
               public.stock_balances, public.credit_payments,
               public.cash_sessions, public.audit_log
    to authenticated;

grant select on public.current_stock, public.open_cash_session to authenticated;

grant insert on public.categories, public.products, public.sale_units,
                public.customers
    to authenticated;

grant update on public.tenants, public.users, public.products,
                public.sale_units, public.customers
    to authenticated;

-- O tenant_counters nao aparece em nenhum destes: nem grant, nem politica.
-- Duas fechaduras na mesma porta, e de proposito -- quem conseguisse avancar
-- o contador a mao reciclava numeros de venda, e duas vendas com o mesmo
-- numero sao uma loja sem livro.

-- Ninguem apaga nada por aqui. Desativa-se (active = false) e os factos
-- ficam. Nao ha um unico grant de DELETE nesta aplicacao.

-- ==============================================================
-- 20261114120200_regras_caixa.sql
-- ==============================================================
-- A sessao de caixa, e os erros que toda a gente usa.
--
-- O que antes era uma excecao com um codigo, aqui e um RAISE com o codigo
-- no hint. O PostgREST devolve {code, message, details, hint} ao telemovel,
-- e e o hint que leva o nosso codigo de negocio -- STOCK_INSUFICIENTE,
-- CAIXA_FECHADA -- para o ecra poder dizer a coisa certa em vez de "erro".
--
-- O errcode escolhe o estado HTTP: 42501 sai 403 e P0001 sai 400. A caixa
-- fechada e 403 de proposito, como sempre foi: um 401 punha o frontend a
-- tentar autenticar outra vez, em ciclo, por uma porta que nao se abre com
-- credenciais nenhumas.

-- ------------------------------------------------------------------- recusar

create or replace function public.recusar(codigo text, mensagem text)
returns void language plpgsql as $$
begin
    raise exception '%', mensagem using errcode = 'P0001', hint = codigo;
end $$;

create or replace function public.recusar_sem_permissao(mensagem text)
returns void language plpgsql as $$
begin
    raise exception '%', mensagem using errcode = '42501', hint = 'SEM_PERMISSAO';
end $$;

-- ------------------------------------------------------------ a caixa aberta

-- A sessao vale enquanto nao foi fechada e nao expirou. E derivada, como o
-- stock e a soma do livro: nao ha nada agendado a fecha-la. Um job pode estar
-- em baixo, correr no fuso errado ou falhar sem ninguem reparar, e nesse dia
-- a caixa ficava aberta a noite toda. Uma comparacao de datas nao falha.
create or replace function public.caixa_aberta()
returns public.cash_sessions
language sql stable security definer set search_path = public, pg_temp
as $$
    select * from public.cash_sessions
    where tenant_id = public.current_tenant()
      and closed_at is null
      and expires_at > now()
    order by opened_at desc
    limit 1
$$;

-- O dono vende sempre: a caixa nunca o barra, senao ninguem a abria.
create or replace function public.exigir_caixa_aberta()
returns void
language plpgsql stable security definer set search_path = public, pg_temp
as $$
begin
    if public.is_owner() then
        return;
    end if;
    if (public.caixa_aberta()).id is null then
        raise exception 'A caixa está fechada. Peça ao dono para a abrir.'
            using errcode = '42501', hint = 'CAIXA_FECHADA';
    end if;
end $$;

-- A hora a que a caixa se fecha por si: a proxima vez que der a hora de
-- fecho da loja. A hora vive na loja e nao no codigo -- 18h e a hora desta
-- loja, e a primeira que venda ate as 22h nao devia obrigar a mexer no
-- codigo de ninguem.
--
-- Guardada em minutos depois da meia-noite, num inteiro, e nao como time:
-- um time apanha o fuso de quem o le e 18:00 chegava como 20:00.
create or replace function public.proxima_hora_de_fecho(momento timestamptz)
returns timestamptz
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
    minuto smallint;
    hoje timestamptz;
begin
    select session_end_minute into minuto
    from public.tenants where id = public.current_tenant();

    if minuto is null then
        minuto := 1080;  -- 18h00, se a loja nao disser outra coisa
    end if;

    hoje := date_trunc('day', momento) + (minuto || ' minutes')::interval;
    if hoje <= momento then
        hoje := hoje + interval '1 day';
    end if;
    return hoje;
end $$;

-- ------------------------------------------------------------ abrir e fechar

create or replace function public.abrir_caixa(nota text default null)
returns public.cash_sessions
language plpgsql security definer set search_path = public, pg_temp
as $$
declare
    loja uuid := public.current_tenant();
    nova public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Só o dono abre a caixa.');
    end if;

    -- Ja aberta: devolve-se a que esta, em vez de criar outra. Dois toques no
    -- botao nao sao duas caixas.
    nova := public.caixa_aberta();
    if nova.id is not null then
        return nova;
    end if;

    insert into public.cash_sessions (tenant_id, opened_by, expires_at, note)
    values (loja, auth.uid(), public.proxima_hora_de_fecho(now()), nullif(btrim(nota), ''))
    returning * into nova;
    return nova;
end $$;

-- Esticar conta-se a partir do fim, nao de agora: as 18h05, esticar duas
-- horas e vender ate as 20h, nao ate as 20h05.
--
-- Uma caixa expirada ainda se estica -- continua a ser a do dia, e e isso que
-- o dono faz as 18h05. Uma caixa fechada a mao nao: fechar e um facto, e para
-- voltar a vender abre-se outra.
create or replace function public.esticar_caixa(horas integer)
returns public.cash_sessions
language plpgsql security definer set search_path = public, pg_temp
as $$
declare sessao public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Só o dono estica a caixa.');
    end if;
    if horas is null or horas < 1 or horas > 12 then
        perform public.recusar('HORAS_INVALIDAS',
            'Estique a caixa entre 1 e 12 horas.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA',
            'Não há caixa para esticar. Abra uma.');
    end if;

    update public.cash_sessions
       set expires_at = greatest(now(), expires_at) + (horas || ' hours')::interval
     where id = sessao.id
    returning * into sessao;
    return sessao;
end $$;

create or replace function public.fechar_caixa(nota text default null)
returns public.cash_sessions
language plpgsql security definer set search_path = public, pg_temp
as $$
declare sessao public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Só o dono fecha a caixa.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA', 'A caixa já está fechada.');
    end if;

    update public.cash_sessions
       set closed_at = now(),
           closed_by = auth.uid(),
           note = coalesce(nullif(btrim(nota), ''), note)
     where id = sessao.id
    returning * into sessao;
    return sessao;
end $$;

grant execute on function public.caixa_aberta(), public.abrir_caixa(text),
                          public.esticar_caixa(integer), public.fechar_caixa(text)
    to authenticated;

-- ==============================================================
-- 20261114120300_regras_venda.sql
-- ==============================================================
-- Registar e cancelar vendas.
--
-- Registar uma venda sempre foi uma unica transacao: venda, itens e
-- movimentos de stock, ou nada. Aqui continua a ser -- uma funcao plpgsql e
-- uma transacao -- mas quem a chama e o telemovel, por isso tudo o que antes
-- era verificado antes de entrar tem de ser verificado aqui dentro: o papel,
-- a caixa, a loja.
--
-- SECURITY DEFINER significa que esta funcao passa por cima das politicas.
-- E preciso -- ninguem tem grant de INSERT em sales -- e e tambem a razao
-- pela qual cada verificacao tem de estar escrita. Aqui nao ha rede.

-- ------------------------------------------------------- traduzir os valores

-- O ecra fala portugues, a base fala ingles. As duas pontas ja eram assim, com
-- um enum a saber os dois nomes; agora sao as funcoes que os sabem. E o que
-- permite trocar o motor sem mexer numa linha do frontend.
create or replace function public.forma_para_bd(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'dinheiro' then 'cash'
        when 'mpesa'    then 'mpesa'
        when 'emola'    then 'emola'
        when 'cartao'   then 'card'
        when 'fiado'    then 'credit'
    end
$fn$;

create or replace function public.forma_para_api(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'cash'   then 'dinheiro'
        when 'mpesa'  then 'mpesa'
        when 'emola'  then 'emola'
        when 'card'   then 'cartao'
        when 'credit' then 'fiado'
    end
$fn$;

create or replace function public.estado_para_api(valor text)
returns text language sql immutable as $fn$
    select case valor when 'completed' then 'ativa' when 'cancelled' then 'cancelada' end
$fn$;

-- O nome que se mostra, que nao e o valor que se guarda: 'mpesa' e o valor,
-- 'M-Pesa' e o que o recibo diz. Vinha do terceiro campo do enum antigo.
create or replace function public.forma_nome(valor text)
returns text language sql immutable as $fn$
    select case valor
        when 'cash'   then 'Dinheiro'
        when 'mpesa'  then 'M-Pesa'
        when 'emola'  then 'e-Mola'
        when 'card'   then 'Cartão'
        when 'credit' then 'Fiado'
    end
$fn$;

-- ---------------------------------------------------- a venda, como o ecra a le

-- O frontend ja sabe ler esta forma: e a que o VendaResposta devolvia. Manter
-- o nome de cada campo e o que permite nao mexer no ecra do balcao.
create or replace function public.venda_em_json(v public.sales)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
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
        -- O lucro da venda: a margem de cada linha, menos o desconto que se
        -- fez sobre o total. O desconto sai do lucro, nao do custo.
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
    )
$fn$;

-- --------------------------------------------------------- o numero da venda

-- Consome o proximo numero da loja. Bloqueia a linha do contador e avanca-a
-- na mesma transacao: e o unico sitio que atribui numeros, e duas vendas
-- simultaneas serializam-se aqui.
create or replace function public.proximo_numero_de_venda()
returns bigint
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    numero bigint;
begin
    select next_sale_number into numero
    from public.tenant_counters where tenant_id = loja for update;

    if numero is null then
        -- Loja sem contador: so acontece a uma criada por fora das migracoes.
        insert into public.tenant_counters (tenant_id, next_sale_number)
        values (loja, 1)
        on conflict (tenant_id) do nothing;
        select next_sale_number into numero
        from public.tenant_counters where tenant_id = loja for update;
    end if;

    update public.tenant_counters
       set next_sale_number = numero + 1
     where tenant_id = loja;
    return numero;
end $fn$;

-- Um numero sem zeros atras, para caber numa mensagem: 10 em vez de 10.000.
create or replace function public.numero_limpo(valor numeric)
returns text language sql immutable as $fn$
    select case when valor = trunc(valor)
                then trunc(valor)::bigint::text
                else trim(trailing '0' from valor::text) end
$fn$;

-- ----------------------------------------------------------- a venda, inteira

create or replace function public.registar_venda(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja        uuid := public.current_tenant();
    quem        uuid := auth.uid();
    venda_id    uuid;
    forma_api   text := pedido->>'formaPagamento';
    forma_bd    text := public.forma_para_bd(forma_api);
    cliente     uuid := nullif(pedido->>'clienteId', '')::uuid;
    desconto    numeric := round(coalesce((pedido->>'desconto')::numeric, 0), 2);
    recebido    numeric;
    -- soma_linhas e total_venda, e nao subtotal e total: uma variavel com o
    -- nome de uma coluna da "column reference is ambiguous" no UPDATE la em
    -- baixo, e o plpgsql so se queixa quando a funcao corre, nao quando e
    -- criada. Um erro destes passa a criacao e espera pela primeira venda.
    soma_linhas numeric := 0;
    total_venda numeric;
    troco       numeric := 0;
    sessao      uuid;
    linha       jsonb;
    produto     public.products;
    unidade     public.sale_units;
    qtd         numeric;
    base        numeric;
    valor_linha numeric;
    existente   jsonb;
    por_produto jsonb := '{}'::jsonb;
    pid         text;
    disponivel  numeric;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para vender.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- A caixa. Antes isto barrava a autenticacao: o caixa nao chegava a ter
    -- token com a caixa fechada. O token agora vem do Auth, que nao sabe da
    -- caixa, por isso a regra mudou de sitio -- ele entra, e e aqui que para.
    -- Para a loja o resultado e o mesmo; o dono continua a vender sempre.
    perform public.exigir_caixa_aberta();

    venda_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    -- Idempotente: reenviar a mesma venda devolve a que ja existe, sem criar
    -- movimentos novos. E o que torna seguro reenviar uma venda feita offline,
    -- e e por isso que o id vem do telemovel e nao daqui.
    select public.venda_em_json(s) into existente
    from public.sales s where s.id = venda_id and s.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    if forma_bd is null then
        perform public.recusar('FORMA_INVALIDA',
            format('Forma de pagamento desconhecida: %s.', forma_api));
    end if;
    if jsonb_array_length(coalesce(pedido->'itens', '[]'::jsonb)) = 0 then
        perform public.recusar('VENDA_SEM_ITENS', 'A venda tem de ter pelo menos um item.');
    end if;

    -- Quem fica a dever. Fiar sem dizer a quem nao e divida de ninguem: e
    -- mercadoria que saiu e nunca mais aparece.
    if forma_bd = 'credit' then
        if cliente is null then
            perform public.recusar('FIADO_SEM_CLIENTE',
                'Uma venda fiada tem de ficar em nome de um cliente.');
        end if;
        if not exists (select 1 from public.customers
                       where id = cliente and tenant_id = loja and active) then
            perform public.recusar('CLIENTE_DESATIVADO',
                'Esse cliente nao existe ou esta desativado e nao pode levar fiado.');
        end if;
    end if;

    sessao := (public.caixa_aberta()).id;

    insert into public.sales (id, tenant_id, number, cash_session_id, payment_method,
                              customer_id, status, subtotal, total, discount, sold_at, created_by)
    values (venda_id, loja, public.proximo_numero_de_venda(), sessao, forma_bd,
            cliente, 'completed', 0, 0, desconto,
            coalesce(nullif(pedido->>'vendidaEm','')::timestamptz, now()), quem);

    -- Os produtos sao bloqueados por ordem de id: duas vendas simultaneas com
    -- os mesmos produtos nao se bloqueiam uma a outra.
    for linha in
        select value from jsonb_array_elements(pedido->'itens') value
        order by (value->>'produtoId')
    loop
        select * into produto from public.products
        where id = (linha->>'produtoId')::uuid and tenant_id = loja for update;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', linha->>'produtoId'));
        end if;
        if not produto.active then
            perform public.recusar('PRODUTO_DESATIVADO',
                format('O produto %s esta desativado e nao pode ser vendido.', produto.name));
        end if;

        select * into unidade from public.sale_units
        where id = (linha->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;

        qtd := (linha->>'quantidade')::numeric;
        if qtd is null or qtd <= 0 then
            perform public.recusar('QUANTIDADE_INVALIDA',
                'A quantidade tem de ser maior do que zero.');
        end if;

        base := qtd * unidade.factor;
        valor_linha := round(qtd * unidade.sale_price, 2);
        soma_linhas := soma_linhas + valor_linha;

        -- Copias do momento da venda: o historico nao muda se os precos
        -- mudarem amanha.
        insert into public.sale_items (tenant_id, sale_id, product_id, sale_unit_id,
                                       product_name, unit_name, factor, quantity,
                                       unit_price, unit_cost, line_total)
        values (loja, venda_id, produto.id, unidade.id, produto.name, unidade.name,
                unidade.factor, qtd, unidade.sale_price, unidade.cost_price, valor_linha);

        -- Somado por produto: a mesma venda pode levar duas linhas do mesmo.
        pid := produto.id::text;
        por_produto := jsonb_set(por_produto, array[pid],
            to_jsonb(coalesce((por_produto->>pid)::numeric, 0) + base));
    end loop;

    -- So agora se valida o stock, com tudo somado: duas linhas do mesmo
    -- produto que cabem sozinhas podem nao caber juntas.
    for pid in select jsonb_object_keys(por_produto)
    loop
        base := (por_produto->>pid)::numeric;
        select coalesce(sum(m.base_quantity), 0) into disponivel
        from public.stock_movements m
        where m.product_id = pid::uuid and m.tenant_id = loja;

        if disponivel < base then
            select * into produto from public.products where id = pid::uuid;
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(base)));
        end if;

        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, occurred_at, created_by)
        values (gen_random_uuid(), loja, pid::uuid, 'sale', -base, venda_id, now(), quem);
    end loop;

    -- Total, desconto e troco.
    if desconto > soma_linhas then
        perform public.recusar('DESCONTO_INVALIDO',
            format('O desconto (%s MT) nao pode ser maior do que o total da venda (%s MT).',
                   public.numero_limpo(desconto), public.numero_limpo(soma_linhas)));
    end if;
    total_venda := round(soma_linhas - desconto, 2);

    -- Troco so no dinheiro. No fiado nao ha valor recebido nenhum: o que la
    -- fica por receber e a divida, e vive nos pagamentos, nao aqui.
    if forma_bd = 'cash' then
        recebido := round(coalesce((pedido->>'valorRecebido')::numeric, total_venda), 2);
        if recebido < total_venda then
            perform public.recusar('VALOR_RECEBIDO_INSUFICIENTE',
                format('O valor recebido (%s MT) e menor do que o total a pagar (%s MT).',
                       public.numero_limpo(recebido), public.numero_limpo(total_venda)));
        end if;
        troco := round(recebido - total_venda, 2);
    else
        recebido := null;
        troco := 0;
    end if;

    update public.sales
       set subtotal = round(soma_linhas, 2), total = total_venda,
           amount_received = recebido, change_due = troco
     where id = venda_id;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;

-- -------------------------------------------------------------- cancelar

-- Cancelar muda o estado e cria movimentos de devolucao que repoem exatamente
-- o que a venda retirou. A venda nunca e apagada: fica no livro, cancelada,
-- com quem a cancelou e quando.
--
-- Cancelar uma venda ja cancelada nao faz nada -- assim um segundo toque ou
-- um reenvio nao repoe o stock duas vezes.
create or replace function public.cancelar_venda(venda_id uuid, motivo text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja  uuid := public.current_tenant();
    venda public.sales;
    item  public.sale_items;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente cancelam vendas.');
    end if;

    select * into venda from public.sales
    where id = venda_id and tenant_id = loja for update;

    if venda.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Venda nao encontrada: %s.', venda_id));
    end if;
    if venda.status = 'cancelled' then
        return public.venda_em_json(venda);
    end if;

    update public.sales
       set status = 'cancelled', cancelled_by = auth.uid(),
           cancelled_at = now(), cancel_reason = nullif(btrim(motivo), '')
     where id = venda_id;

    for item in select * from public.sale_items where sale_id = venda_id
    loop
        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, sale_item_id, note, occurred_at, created_by)
        values (gen_random_uuid(), loja, item.product_id, 'return',
                item.quantity * item.factor, venda_id, item.id,
                'Cancelamento da venda', now(), auth.uid());
    end loop;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;

grant execute on function public.registar_venda(jsonb),
                          public.cancelar_venda(uuid, text),
                          public.venda_em_json(public.sales)
    to authenticated;

-- ==============================================================
-- 20261114120400_regras_stock_fiado.sql
-- ==============================================================
-- Entradas e ajustes de stock, e os recebimentos de fiado.
--
-- Eram o StockService.registarEntradaOuAjuste e o CreditoService.registar.
-- As duas sao escritas que o telemovel faz e que tem de ser verificadas aqui
-- dentro, pela mesma razao das vendas: o grant de INSERT nestas tabelas nao
-- existe para ninguem.

-- ----------------------------------------------- entradas e ajustes de stock

-- Devolve o movimento e o stock que ficou, que e o que o ecra mostra a
-- seguir -- poupa-lhe uma segunda ida a base so para reler o numero.
create or replace function public.movimento_em_json(m public.stock_movements)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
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
    )
$fn$;

create or replace function public.mover_stock(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja       uuid := public.current_tenant();
    mov_id     uuid;
    tipo_api   text := pedido->>'tipo';
    tipo_bd    text;
    produto    public.products;
    unidade    public.sale_units;
    qtd_base   numeric;
    disponivel numeric;
    existente  jsonb;
    novo       public.stock_movements;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'So o dono e o gerente mexem no stock.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- Por aqui so entram entradas e ajustes. As vendas e as devolucoes sao
    -- criadas pelo registo de vendas, e deixar abrir essa porta aqui seria
    -- deixar mexer no stock de uma venda sem mexer na venda.
    tipo_bd := case tipo_api
                   when 'entrada' then 'purchase'
                   when 'ajuste'  then 'adjustment'
               end;
    if tipo_bd is null then
        perform public.recusar('TIPO_NAO_PERMITIDO',
            'Por aqui so se registam entradas e ajustes. As vendas e '
            || 'devolucoes sao criadas pelo registo de vendas.');
    end if;

    mov_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    select public.movimento_em_json(m) into existente
    from public.stock_movements m where m.id = mov_id and m.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    select * into produto from public.products
    where id = (pedido->>'produtoId')::uuid and tenant_id = loja for update;
    if produto.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', pedido->>'produtoId'));
    end if;

    -- A quantidade pode vir num nivel de venda (3 grades) ou ja em unidades
    -- base. O livro so conhece unidades base.
    qtd_base := (pedido->>'quantidade')::numeric;
    if nullif(pedido->>'nivelId', '') is not null then
        select * into unidade from public.sale_units
        where id = (pedido->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;
        qtd_base := qtd_base * unidade.factor;
    end if;

    if qtd_base is null or qtd_base = 0 then
        perform public.recusar('QUANTIDADE_INVALIDA',
            'A quantidade do movimento nao pode ser zero.');
    end if;
    if tipo_bd = 'purchase' and qtd_base < 0 then
        perform public.recusar('QUANTIDADE_INVALIDA',
            'Uma entrada de mercadoria tem de ter quantidade positiva. '
            || 'Para retirar stock, use um ajuste.');
    end if;

    -- Um ajuste negativo nao pode deixar o stock abaixo de zero. O livro
    -- admite linhas negativas; a soma nao.
    if qtd_base < 0 then
        select coalesce(sum(base_quantity), 0) into disponivel
        from public.stock_movements
        where product_id = produto.id and tenant_id = loja;

        if disponivel + qtd_base < 0 then
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(-qtd_base)));
        end if;
    end if;

    insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                        unit_cost, note, occurred_at, created_by)
    values (mov_id, loja, produto.id, tipo_bd, qtd_base,
            nullif(pedido->>'precoCompra', '')::numeric,
            nullif(btrim(pedido->>'nota'), ''),
            coalesce(nullif(pedido->>'ocorridoEm','')::timestamptz, now()),
            auth.uid())
    returning * into novo;

    return public.movimento_em_json(novo);
end $fn$;

-- ----------------------------------------------------- recebimentos de fiado

create or replace function public.pagamento_em_json(p public.credit_payments)
returns jsonb language sql stable as $fn$
    select jsonb_build_object(
        'id', p.id,
        'vendaId', p.sale_id,
        'valor', p.amount,
        'formaPagamento', public.forma_para_api(p.payment_method),
        'nota', p.note,
        'recebidoEm', p.received_at,
        'criadoEm', p.created_at,
        'criadoPor', p.created_by
    )
$fn$;

-- O que falta receber de uma venda fiada.
create or replace function public.por_receber(venda_id uuid)
returns numeric
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select s.total - coalesce((select sum(p.amount) from public.credit_payments p
                               where p.sale_id = s.id), 0)
    from public.sales s where s.id = venda_id
$fn$;

create or replace function public.receber_pagamento(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja      uuid := public.current_tenant();
    pag_id    uuid;
    venda     public.sales;
    forma_bd  text := public.forma_para_bd(pedido->>'formaPagamento');
    valor     numeric := round((pedido->>'valor')::numeric, 2);
    falta     numeric;
    existente jsonb;
    novo      public.credit_payments;
begin
    -- O caixa recebe fiado: e ele que esta ao balcao quando o cliente passa
    -- para pagar. Ver a lista de quem deve e que e do dono e do gerente.
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para receber.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    pag_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    select public.pagamento_em_json(p) into existente
    from public.credit_payments p where p.id = pag_id and p.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    select * into venda from public.sales
    where id = (pedido->>'vendaId')::uuid and tenant_id = loja for update;

    if venda.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Venda nao encontrada: %s.', pedido->>'vendaId'));
    end if;
    if venda.payment_method <> 'credit' then
        perform public.recusar('VENDA_NAO_E_FIADA',
            'Esta venda foi paga na altura; nao ha nada a receber dela.');
    end if;
    if venda.status = 'cancelled' then
        perform public.recusar('VENDA_CANCELADA',
            'Esta venda foi cancelada: a mercadoria voltou e nao ha divida.');
    end if;
    if forma_bd is null or forma_bd = 'credit' then
        perform public.recusar('FIADO_NAO_PAGA_FIADO',
            'O recebimento tem de ser em dinheiro, M-Pesa, e-Mola ou cartao.');
    end if;
    if valor is null or valor <= 0 then
        perform public.recusar('VALOR_INVALIDO',
            'O valor recebido tem de ser maior do que zero.');
    end if;

    falta := public.por_receber(venda.id);
    if valor > falta then
        perform public.recusar('RECEBIMENTO_A_MAIS',
            format('Esta venda so tem %s MT por receber.', public.numero_limpo(falta)));
    end if;

    insert into public.credit_payments (id, tenant_id, sale_id, amount, payment_method,
                                        note, received_at, created_by)
    values (pag_id, loja, venda.id, valor, forma_bd,
            nullif(btrim(pedido->>'nota'), ''),
            coalesce(nullif(pedido->>'recebidoEm','')::timestamptz, now()),
            auth.uid())
    returning * into novo;

    return public.pagamento_em_json(novo);
end $fn$;

-- ------------------------------------------------------- quem deve, e quanto

-- A lista de dividas, do maior para o menor. Uma venda fiada esta por saldar
-- enquanto o total menos o recebido for positivo; as canceladas nao contam,
-- porque a mercadoria voltou.
create or replace function public.dividas()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(linha order by linha->>'emDivida' desc), '[]'::jsonb)
    from (
        select jsonb_build_object(
            'clienteId', c.id,
            'clienteNome', c.name,
            'telefone', c.phone,
            'emDivida', sum(public.por_receber(s.id)),
            'quantasVendas', count(*),
            'maisAntiga', min(s.sold_at)
        ) as linha
        from public.sales s
        join public.customers c on c.id = s.customer_id
        where s.tenant_id = public.current_tenant()
          and s.payment_method = 'credit'
          and s.status = 'completed'
          and public.por_receber(s.id) > 0
          and public.is_manager()
        group by c.id, c.name, c.phone
    ) t
$fn$;

-- O que um cliente deve, venda a venda, da mais antiga para a mais nova.
-- Esta e aberta ao caixa: e o que ele precisa quando o cliente aparece ao
-- balcao para pagar. A lista toda, essa, continua a ser do dono.
create or replace function public.divida_do_cliente(cliente_id uuid)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(jsonb_build_object(
        'vendaId', s.id,
        'numero', s.number,
        'vendidaEm', s.sold_at,
        'total', s.total,
        'recebido', s.total - public.por_receber(s.id),
        'emDivida', public.por_receber(s.id),
        'recebimentos', coalesce((
            select jsonb_agg(public.pagamento_em_json(p) order by p.received_at desc)
            from public.credit_payments p where p.sale_id = s.id), '[]'::jsonb)
    ) order by s.sold_at), '[]'::jsonb)
    from public.sales s
    where s.tenant_id = public.current_tenant()
      and s.customer_id = cliente_id
      and s.payment_method = 'credit'
      and s.status = 'completed'
      and public.por_receber(s.id) > 0
      and public.is_staff()
$fn$;

grant execute on function public.mover_stock(jsonb),
                          public.receber_pagamento(jsonb),
                          public.dividas(),
                          public.divida_do_cliente(uuid),
                          public.por_receber(uuid),
                          public.movimento_em_json(public.stock_movements),
                          public.pagamento_em_json(public.credit_payments)
    to authenticated;

-- ==============================================================
-- 20261114120500_relatorios.sql
-- ==============================================================
-- Os relatorios.
--
-- Ja eram consultas em SQL escrito a mao, e a unica coisa que a aplicacao lhes
-- fazia era passar o tenantId e verificar que quem perguntava era o dono. O
-- tenantId passa a vir do current_tenant() e a verificacao passa a estar aqui
-- dentro.
--
-- Sao SECURITY DEFINER porque leem sale_items e credit_payments ao mesmo
-- tempo, e um relatorio do dono nao devia depender de treze politicas
-- baterem todas certo -- basta uma estar errada para o numero sair mais
-- baixo sem ninguem dar por isso. O filtro da loja esta escrito em cada
-- consulta, a mao, como ja estava.

-- O dinheiro que entrou mesmo, dia a dia.
--
-- Uma venda paga na altura conta no dia em que se vendeu. Uma venda fiada
-- conta no dia em que o cliente pagou, e so a parte que pagou -- o desconto e
-- o lucro sao repartidos na mesma proporcao. Mercadoria que saiu e ainda nao
-- foi paga nao e receita de dia nenhum.
create or replace function public.relatorio_diario(
    de timestamptz, ate timestamptz, fuso text default 'Africa/Maputo')
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    dias jsonb;
    formas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'vendas', d.vendas, 'receita', d.receita,
               'desconto', d.desconto, 'lucro', d.lucro) order by d.dia), '[]'::jsonb)
      into dias
    from (
        select por_venda.dia,
               count(*) as vendas,
               coalesce(sum(por_venda.total), 0)    as receita,
               coalesce(sum(por_venda.desconto), 0) as desconto,
               coalesce(sum(por_venda.lucro), 0)    as lucro
        from (
            select (v.sold_at at time zone fuso)::date as dia,
                   v.id,
                   v.total,
                   v.discount as desconto,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                       - v.discount as lucro
            from public.sales v
            left join public.sale_items i on i.sale_id = v.id
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= de and v.sold_at < ate
            group by 1, v.id, v.total, v.discount

            union all

            select (r.received_at at time zone fuso)::date as dia,
                   r.id,
                   r.amount as total,
                   round(v.discount * (r.amount / nullif(v.total, 0)), 2) as desconto,
                   round((coalesce(linhas.lucro, 0) - v.discount)
                         * (r.amount / nullif(v.total, 0)), 2) as lucro
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            left join (
                select i.sale_id,
                       sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)) as lucro
                from public.sale_items i
                where i.tenant_id = loja
                group by i.sale_id
            ) linhas on linhas.sale_id = v.id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= de and r.received_at < ate
        ) por_venda
        group by por_venda.dia
    ) d;

    select coalesce(jsonb_agg(jsonb_build_object(
               'formaPagamento', public.forma_para_api(f.payment_method),
               'vendas', f.vendas, 'receita', f.receita) order by f.receita desc), '[]'::jsonb)
      into formas
    from (
        select entradas.payment_method,
               count(*) as vendas,
               coalesce(sum(entradas.valor), 0) as receita
        from (
            select v.payment_method, v.total as valor
            from public.sales v
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= de and v.sold_at < ate

            union all

            select r.payment_method, r.amount
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= de and r.received_at < ate
        ) entradas
        group by entradas.payment_method
    ) f;

    return jsonb_build_object('dias', dias, 'formasDePagamento', formas);
end $fn$;

-- O que mais saiu, por unidades base -- e nao por numero de linhas, senao uma
-- grade e uma garrafa valiam o mesmo.
create or replace function public.produtos_mais_vendidos(
    de timestamptz, ate timestamptz, limite integer default 10)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare loja uuid := public.current_tenant();
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;
    if limite is null or limite < 1 or limite > 100 then
        perform public.recusar('LIMITE_INVALIDO', 'Peca entre 1 e 100 produtos.');
    end if;

    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'produtoId', t.id, 'nome', t.name, 'unidadeBase', t.base_unit,
            'unidadesBase', t.unidades, 'receita', t.receita,
            'lucro', t.lucro, 'vendas', t.vendas)
            order by t.unidades desc, t.receita desc)
        from (
            select p.id, p.name, p.base_unit,
                   coalesce(sum(i.quantity * i.factor), 0) as unidades,
                   coalesce(sum(i.line_total), 0) as receita,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0) as lucro,
                   count(distinct v.id) as vendas
            from public.sale_items i
            join public.sales v    on v.id = i.sale_id
            join public.products p on p.id = i.product_id
            where i.tenant_id = loja
              and v.status = 'completed'
              and v.sold_at >= de and v.sold_at < ate
            group by p.id, p.name, p.base_unit
            order by unidades desc, receita desc
            limit limite
        ) t
    ), '[]'::jsonb);
end $fn$;

-- Quanto vale o que esta na prateleira.
--
-- O custo por unidade base vem do nivel de maior fator -- e por ai que a
-- mercadoria entra, compra-se a caixa. O valor de venda vem do nivel de menor
-- fator, que e como se vende ao balcao. Sao dois niveis diferentes do mesmo
-- produto, e e de proposito.
create or replace function public.valor_do_stock(apenas_ativos boolean default true)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    linhas jsonb;
    custo numeric;
    venda numeric;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;

    -- Um CTE e nao uma tabela temporaria: uma funcao STABLE nao pode criar
    -- tabelas, e stable e o que esta funcao deve ser -- so le.
    with valores as (
        select p.id, p.name as nome, p.base_unit as unidade, s.quantity as stock,
               coalesce(c.custo_unitario, 0) as custo_unitario,
               coalesce(c.venda_unitaria, 0) as venda_unitaria,
               round(s.quantity * coalesce(c.custo_unitario, 0), 2) as valor_de_custo,
               round(s.quantity * coalesce(c.venda_unitaria, 0), 2) as valor_de_venda
        from public.products p
        join public.current_stock s on s.product_id = p.id
        left join (
            select su.product_id,
                   (array_agg(su.cost_price order by su.factor desc))[1]
                       / (array_agg(su.factor order by su.factor desc))[1] as custo_unitario,
                   (array_agg(su.sale_price order by su.factor asc))[1]
                       / (array_agg(su.factor order by su.factor asc))[1] as venda_unitaria
            from public.sale_units su
            where su.tenant_id = loja
            group by su.product_id
        ) c on c.product_id = p.id
        where p.tenant_id = loja
          and (apenas_ativos = false or p.active = true)
    )
    select coalesce(jsonb_agg(jsonb_build_object(
               'produtoId', v.id, 'nome', v.nome, 'unidadeBase', v.unidade,
               'stock', v.stock, 'custoUnitario', v.custo_unitario,
               'vendaUnitaria', v.venda_unitaria,
               'valorDeCusto', v.valor_de_custo, 'valorDeVenda', v.valor_de_venda)
               order by v.valor_de_custo desc, v.nome), '[]'::jsonb),
           coalesce(sum(v.valor_de_custo), 0), coalesce(sum(v.valor_de_venda), 0)
      into linhas, custo, venda
    from valores v;

    return jsonb_build_object(
        'produtos', linhas, 'totalDeCusto', custo, 'totalDeVenda', venda);
end $fn$;

grant execute on function public.relatorio_diario(timestamptz, timestamptz, text),
                          public.produtos_mais_vendidos(timestamptz, timestamptz, integer),
                          public.valor_do_stock(boolean)
    to authenticated;

-- ==============================================================
-- 20261114120600_leituras.sql
-- ==============================================================
-- As leituras, na forma que os ecras ja esperam.
--
-- Podia-se ler as tabelas directamente pelo PostgREST e remendar a forma em
-- TypeScript. Nao se faz aqui, por uma razao: um Produto junta o produto, os
-- seus niveis, o stock atual (que e uma vista) e o stock de abertura (que e
-- um movimento), e ainda calcula se esta abaixo do minimo. Sao quatro
-- tabelas e uma conta. Isso em TypeScript seria logica de negocio no
-- telemovel, sem nada a prova-la; aqui e SQL, e o mesmo arnes que testa as
-- vendas testa isto.
--
-- Os nomes dos campos sao os que o frontend ja usa. Nao e cosmetica: e o que
-- permite trocar o motor sem mexer nos 177 sitios que chamam a API.

-- A forma Pagina<T> que todas as listas devolvem.
create or replace function public.pagina(conteudo jsonb, pagina integer,
                                         tamanho integer, total bigint)
returns jsonb language sql immutable as $fn$
    select jsonb_build_object(
        'conteudo', coalesce(conteudo, '[]'::jsonb),
        'pagina', pagina,
        'tamanho', tamanho,
        'total', total,
        'totalPaginas', case when tamanho > 0
                             then ceil(total::numeric / tamanho)::int else 0 end)
$fn$;

-- --------------------------------------------------------------------- eu

-- O /me. Devolve o perfil de quem esta a falar, ou nulo se a conta ja nao
-- tem acesso a loja -- e o ecra sabe ler isso como "a sessao nao serve".
create or replace function public.eu()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', u.id, 'nome', u.name,
        'papel', case u.role when 'owner' then 'dono'
                             when 'manager' then 'gerente'
                             else 'caixa' end,
        'dono', u.role = 'owner',
        'ativo', u.active,
        'criadoEm', u.created_at,
        -- A loja vai junto: o ecra precisa do nome e da hora de fecho, e
        -- assim nao gasta um segundo pedido so para os ir buscar.
        'loja', (select jsonb_build_object('id', t.id, 'nome', t.name,
                            'estado', t.status, 'minutoDeFecho', t.session_end_minute)
                 from public.tenants t where t.id = u.tenant_id)
    )
    from public.users u where u.id = auth.uid() and u.active
$fn$;

-- ---------------------------------------------------------------- produtos

create or replace function public.produto_em_json(p public.products)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', p.id,
        'nome', p.name,
        'categoriaId', p.category_id,
        'categoriaNome', (select c.name from public.categories c where c.id = p.category_id),
        'unidadeBase', p.base_unit,
        'stockMinimo', p.low_stock,
        'ativo', p.active,
        'criadoEm', p.created_at,
        -- O stock de abertura e um movimento, nao uma coluna: desde a V6 que
        -- o stock inicial e a primeira linha do livro, como todas as outras.
        'stockInicial', coalesce((select m.base_quantity from public.stock_movements m
                                  where m.product_id = p.id and m.kind = 'opening'), 0),
        'stockAtual', coalesce((select s.quantity from public.current_stock s
                                where s.product_id = p.id), 0),
        'abaixoDoMinimo', coalesce((select s.quantity from public.current_stock s
                                    where s.product_id = p.id), 0) <= p.low_stock,
        'niveis', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', u.id, 'nome', u.name, 'fatorBase', u.factor,
                'precoCompra', u.cost_price, 'precoVenda', u.sale_price,
                'ordem', u.position) order by u.position, u.factor)
            from public.sale_units u where u.product_id = p.id and u.active
        ), '[]'::jsonb)
    )
$fn$;

create or replace function public.listar_produtos(
    q text default null, categoria_id uuid default null,
    ativos boolean default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select count(*) into total from public.products p
    where p.tenant_id = loja
      and (q is null or p.name ilike '%' || q || '%')
      and (categoria_id is null or p.category_id = categoria_id)
      and (ativos is null or p.active = ativos);

    select jsonb_agg(public.produto_em_json(p) order by p.name) into linhas
    from (
        select * from public.products p
        where p.tenant_id = loja
          and (q is null or p.name ilike '%' || q || '%')
          and (categoria_id is null or p.category_id = categoria_id)
          and (ativos is null or p.active = ativos)
        order by p.name
        limit tamanho offset pagina * tamanho
    ) p;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.produto_por_id(produto_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare p public.products;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    select * into p from public.products
    where id = produto_id and tenant_id = public.current_tenant();
    if p.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', produto_id));
    end if;
    return public.produto_em_json(p);
end $fn$;

-- -------------------------------------------------------------- categorias

create or replace function public.listar_categorias()
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name)
                              order by c.name), '[]'::jsonb)
    from public.categories c
    where c.tenant_id = public.current_tenant() and public.is_manager()
$fn$;

-- ---------------------------------------------------------------- clientes

create or replace function public.listar_clientes(
    q text default null, ativos boolean default null,
    pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select count(*) into total from public.customers c
    where c.tenant_id = loja
      and (q is null or c.name ilike '%' || q || '%' or c.phone ilike '%' || q || '%')
      and (ativos is null or c.active = ativos);

    select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.name, 'telefone', c.phone, 'nota', c.note,
        'ativo', c.active, 'criadoEm', c.created_at) order by c.name) into linhas
    from (
        select * from public.customers c
        where c.tenant_id = loja
          and (q is null or c.name ilike '%' || q || '%' or c.phone ilike '%' || q || '%')
          and (ativos is null or c.active = ativos)
        order by c.name
        limit tamanho offset pagina * tamanho
    ) c;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

-- ------------------------------------------------------------------- stock

create or replace function public.listar_stock(
    apenas_ativos boolean default true, abaixo_do_minimo boolean default false,
    q text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('O stock e do dono e do gerente.');
    end if;

    select count(*) into total
    from public.products p
    join public.current_stock s on s.product_id = p.id
    where p.tenant_id = loja
      and (apenas_ativos = false or p.active)
      and (q is null or p.name ilike '%' || q || '%')
      and (abaixo_do_minimo = false or s.quantity <= p.low_stock);

    select jsonb_agg(jsonb_build_object(
        'produtoId', t.id, 'nome', t.nome, 'unidadeBase', t.unidade,
        'stock', t.stock, 'stockMinimo', t.minimo,
        'abaixoDoMinimo', t.abaixo, 'ativo', t.ativo) order by t.nome) into linhas
    from (
        select p.id, p.name as nome, p.base_unit as unidade, s.quantity as stock,
               p.low_stock as minimo, s.quantity <= p.low_stock as abaixo, p.active as ativo
        from public.products p
        join public.current_stock s on s.product_id = p.id
        where p.tenant_id = loja
          and (apenas_ativos = false or p.active)
          and (q is null or p.name ilike '%' || q || '%')
          and (abaixo_do_minimo = false or s.quantity <= p.low_stock)
        order by p.name
        limit tamanho offset pagina * tamanho
    ) t;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.movimentos_do_produto(
    produto_id uuid, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('O livro de stock e do dono e do gerente.');
    end if;

    select count(*) into total from public.stock_movements
    where product_id = produto_id and tenant_id = loja;

    select jsonb_agg(public.movimento_em_json(m) order by m.occurred_at desc) into linhas
    from (
        select * from public.stock_movements
        where product_id = produto_id and tenant_id = loja
        order by occurred_at desc
        limit tamanho offset pagina * tamanho
    ) m;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

-- ------------------------------------------------------------------ vendas

create or replace function public.listar_vendas(
    de timestamptz default null, ate timestamptz default null,
    estado text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    estado_bd text := case estado when 'ativa' then 'completed'
                                  when 'cancelada' then 'cancelled' end;
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*) into total from public.sales v
    where v.tenant_id = loja
      and (de is null or v.sold_at >= de)
      and (ate is null or v.sold_at < ate)
      and (estado_bd is null or v.status = estado_bd);

    select jsonb_agg(public.venda_em_json(v) order by v.sold_at desc) into linhas
    from (
        select * from public.sales v
        where v.tenant_id = loja
          and (de is null or v.sold_at >= de)
          and (ate is null or v.sold_at < ate)
          and (estado_bd is null or v.status = estado_bd)
        order by v.sold_at desc
        limit tamanho offset pagina * tamanho
    ) v;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.venda_por_id(venda_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare v public.sales;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;
    select * into v from public.sales
    where id = venda_id and tenant_id = public.current_tenant();
    if v.id is null then
        perform public.recusar('NAO_ENCONTRADO', format('Venda nao encontrada: %s.', venda_id));
    end if;
    return public.venda_em_json(v);
end $fn$;

create or replace function public.resumo_de_vendas(de timestamptz, ate timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    quantas bigint; recebido numeric; canceladas bigint;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*), coalesce(sum(total), 0) into quantas, recebido
    from public.sales
    where tenant_id = loja and status = 'completed'
      and sold_at >= de and sold_at < ate;

    select count(*) into canceladas
    from public.sales
    where tenant_id = loja and status = 'cancelled'
      and sold_at >= de and sold_at < ate;

    return jsonb_build_object(
        'quantas', quantas,
        'recebido', recebido,
        'media', case when quantas = 0 then 0 else round(recebido / quantas, 2) end,
        'canceladas', canceladas);
end $fn$;

-- ----------------------------------------------------------- utilizadores

create or replace function public.listar_perfis()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare linhas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A equipa e do dono.');
    end if;

    select jsonb_agg(jsonb_build_object(
        'id', u.id, 'nome', u.name,
        'papel', case u.role when 'owner' then 'dono'
                             when 'manager' then 'gerente' else 'caixa' end,
        'dono', u.role = 'owner', 'ativo', u.active,
        'email', u.email, 'criadoEm', u.created_at) order by u.name) into linhas
    from public.users u where u.tenant_id = public.current_tenant();

    return public.pagina(linhas, 0, 100,
        (select count(*) from public.users where tenant_id = public.current_tenant()));
end $fn$;

-- ------------------------------------------------------- a sessao de caixa

-- O estado e decidido aqui e nao no telemovel: comparar datas contra o
-- relogio de um telemovel e deixar a caixa depender de quem acertou as
-- horas. 'aberta', 'expirada' ou 'fechada' chega feito.
create or replace function public.sessao_de_caixa()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare s public.cash_sessions;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select * into s from public.cash_sessions
    where tenant_id = public.current_tenant()
    order by opened_at desc limit 1;

    if s.id is null then
        return jsonb_build_object('estado', 'fechada', 'sessao', null);
    end if;

    return jsonb_build_object(
        'estado', case when s.closed_at is not null then 'fechada'
                       when s.expires_at <= now() then 'expirada'
                       else 'aberta' end,
        'sessao', jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note));
end $fn$;

grant execute on function
    public.eu(), public.produto_em_json(public.products),
    public.listar_produtos(text, uuid, boolean, integer, integer),
    public.produto_por_id(uuid), public.listar_categorias(),
    public.listar_clientes(text, boolean, integer, integer),
    public.listar_stock(boolean, boolean, text, integer, integer),
    public.movimentos_do_produto(uuid, integer, integer),
    public.listar_vendas(timestamptz, timestamptz, text, integer, integer),
    public.venda_por_id(uuid),
    public.resumo_de_vendas(timestamptz, timestamptz),
    public.listar_perfis(), public.sessao_de_caixa(),
    public.pagina(jsonb, integer, integer, bigint)
    to authenticated;

-- ==============================================================
-- 20261114120700_catalogo.sql
-- ==============================================================
-- Gravar produtos, clientes e categorias.
--
-- As politicas ja deixam o dono e o gerente escrever nestas tabelas
-- directamente, mas um produto nao e uma linha: e a linha mais os seus
-- niveis de venda mais o movimento de abertura. Gravar isso pelo PostgREST
-- seriam tres pedidos sem transacao entre eles -- e um produto com niveis a
-- meio e pior do que um produto que nao se gravou.

-- --------------------------------------------------------------- produtos

create or replace function public.gravar_produto(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja      uuid := public.current_tenant();
    produto   public.products;
    e_novo    boolean;
    niveis    jsonb := coalesce(pedido->'niveis', '[]'::jsonb);
    nivel     jsonb;
    nomes     text[] := '{}';
    nome_n    text;
    mantidos  uuid[] := '{}';
    nivel_id  uuid;
    abertura  numeric;
    ordem     integer := 0;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem no catalogo.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- No maximo tres niveis, e sem dois com o mesmo nome. Um produto com
    -- "Grade" e "grade" da duas linhas iguais no ecra do balcao.
    if jsonb_array_length(niveis) > 3 then
        perform public.recusar('NIVEIS_INVALIDOS',
            'Um produto pode ter no maximo 3 niveis de venda.');
    end if;
    if jsonb_array_length(niveis) = 0 then
        perform public.recusar('NIVEIS_INVALIDOS',
            'Um produto tem de ter pelo menos um nivel de venda.');
    end if;
    for nivel in select value from jsonb_array_elements(niveis) value
    loop
        nome_n := lower(btrim(nivel->>'nome'));
        if nome_n = any(nomes) then
            perform public.recusar('NIVEIS_INVALIDOS',
                format('Ha dois niveis com o nome "%s".', btrim(nivel->>'nome')));
        end if;
        nomes := nomes || nome_n;
    end loop;

    e_novo := nullif(pedido->>'id', '') is null;

    if e_novo then
        insert into public.products (tenant_id, name, base_unit, low_stock,
                                     category_id, active)
        values (loja, btrim(pedido->>'nome'), btrim(pedido->>'unidadeBase'),
                coalesce((pedido->>'stockMinimo')::numeric, 0),
                nullif(pedido->>'categoriaId', '')::uuid, true)
        returning * into produto;
    else
        update public.products
           set name = btrim(pedido->>'nome'),
               base_unit = btrim(pedido->>'unidadeBase'),
               low_stock = coalesce((pedido->>'stockMinimo')::numeric, 0),
               category_id = nullif(pedido->>'categoriaId', '')::uuid,
               updated_at = now()
         where id = (pedido->>'id')::uuid and tenant_id = loja
        returning * into produto;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', pedido->>'id'));
        end if;
    end if;

    -- Os niveis: os que vem com id sao os que ficam, os que vem sem id sao
    -- novos, e os que ca estavam e nao vieram saem.
    for nivel in select value from jsonb_array_elements(niveis) value
    loop
        ordem := ordem + 1;
        nivel_id := nullif(nivel->>'id', '')::uuid;

        if nivel_id is null then
            insert into public.sale_units (tenant_id, product_id, name, factor,
                                           cost_price, sale_price, position, active)
            values (loja, produto.id, btrim(nivel->>'nome'),
                    (nivel->>'fatorBase')::numeric,
                    coalesce((nivel->>'precoCompra')::numeric, 0),
                    (nivel->>'precoVenda')::numeric, ordem, true)
            returning id into nivel_id;
        else
            update public.sale_units
               set name = btrim(nivel->>'nome'),
                   factor = (nivel->>'fatorBase')::numeric,
                   cost_price = coalesce((nivel->>'precoCompra')::numeric, 0),
                   sale_price = (nivel->>'precoVenda')::numeric,
                   position = ordem, active = true, updated_at = now()
             where id = nivel_id and product_id = produto.id;
            if not found then
                perform public.recusar('NAO_ENCONTRADO',
                    format('Nivel nao encontrado: %s.', nivel_id));
            end if;
        end if;

        mantidos := mantidos || nivel_id;
    end loop;

    -- Um nivel que ja foi usado numa venda nao se apaga: as vendas antigas
    -- apontam para ele. Desativa-se, e deixa de aparecer no balcao sem levar
    -- o historico atras.
    update public.sale_units
       set active = false, updated_at = now()
     where product_id = produto.id and not (id = any(mantidos)) and active;

    delete from public.sale_units
     where product_id = produto.id and not (id = any(mantidos)) and not active
       and not exists (select 1 from public.sale_items i where i.sale_unit_id = sale_units.id);

    -- O stock de abertura e um movimento, e e unico por produto -- ha um
    -- indice que o garante. Mudar o stock inicial e mexer nesse movimento,
    -- nao criar outro.
    abertura := nullif(pedido->>'stockInicial', '')::numeric;
    if abertura is not null then
        if abertura = 0 then
            delete from public.stock_movements
            where product_id = produto.id and kind = 'opening';
        elsif exists (select 1 from public.stock_movements
                      where product_id = produto.id and kind = 'opening') then
            update public.stock_movements
               set base_quantity = abertura
             where product_id = produto.id and kind = 'opening';
        else
            insert into public.stock_movements (id, tenant_id, product_id, kind,
                                                base_quantity, note, occurred_at, created_by)
            values (gen_random_uuid(), loja, produto.id, 'opening', abertura,
                    'Stock de arranque.', now(), auth.uid());
        end if;
    end if;

    return public.produto_por_id(produto.id);
end $fn$;

-- Desativar e reativar. Nao ha apagar: um produto apagado levava com ele as
-- vendas que o citam.
create or replace function public.mudar_estado_do_produto(produto_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem no catalogo.');
    end if;
    update public.products set active = ativo, updated_at = now()
     where id = produto_id and tenant_id = public.current_tenant();
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Produto nao encontrado: %s.', produto_id));
    end if;
    return public.produto_por_id(produto_id);
end $fn$;

-- --------------------------------------------------------------- clientes

create or replace function public.gravar_cliente(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    c public.customers;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nos clientes.');
    end if;
    if nullif(btrim(pedido->>'nome'), '') is null then
        perform public.recusar('VALIDACAO', 'O nome do cliente e obrigatorio.');
    end if;

    if nullif(pedido->>'id', '') is null then
        insert into public.customers (tenant_id, name, phone, note, active)
        values (loja, btrim(pedido->>'nome'), nullif(btrim(pedido->>'telefone'), ''),
                nullif(btrim(pedido->>'nota'), ''), true)
        returning * into c;
    else
        update public.customers
           set name = btrim(pedido->>'nome'),
               phone = nullif(btrim(pedido->>'telefone'), ''),
               note = nullif(btrim(pedido->>'nota'), ''),
               updated_at = now()
         where id = (pedido->>'id')::uuid and tenant_id = loja
        returning * into c;
        if c.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Cliente nao encontrado: %s.', pedido->>'id'));
        end if;
    end if;

    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

create or replace function public.mudar_estado_do_cliente(cliente_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare c public.customers;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nos clientes.');
    end if;
    update public.customers set active = ativo, updated_at = now()
     where id = cliente_id and tenant_id = public.current_tenant()
    returning * into c;
    if c.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Cliente nao encontrado: %s.', cliente_id));
    end if;
    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

-- ------------------------------------------------------------- categorias

create or replace function public.criar_categoria(nome text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare c public.categories;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('So o dono e o gerente mexem nas categorias.');
    end if;
    if nullif(btrim(nome), '') is null then
        perform public.recusar('VALIDACAO', 'O nome da categoria e obrigatorio.');
    end if;

    insert into public.categories (tenant_id, name)
    values (public.current_tenant(), btrim(nome))
    on conflict do nothing
    returning * into c;

    if c.id is null then
        select * into c from public.categories
        where tenant_id = public.current_tenant() and lower(name) = lower(btrim(nome));
    end if;

    return jsonb_build_object('id', c.id, 'nome', c.name);
end $fn$;

-- ---------------------------------------------------------- utilizadores

-- Mudar o papel e retirar ou devolver o acesso. Criar nao esta aqui: um
-- utilizador novo nasce no auth.users, e isso so a chave de servico pode
-- fazer, numa Edge Function.
create or replace function public.mudar_papel(utilizador_id uuid, papel text)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    papel_bd text := case papel when 'dono' then 'owner'
                                when 'gerente' then 'manager'
                                when 'caixa' then 'cashier' end;
    donos integer;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono muda papeis.');
    end if;
    if papel_bd is null then
        perform public.recusar('VALIDACAO', format('Papel desconhecido: %s.', papel));
    end if;

    -- Uma loja sem dono e uma loja onde ninguem pode voltar a dar acesso a
    -- ninguem. O ultimo dono nao se despromove.
    if papel_bd <> 'owner' then
        select count(*) into donos from public.users
        where tenant_id = loja and role = 'owner' and active and id <> utilizador_id;
        if donos = 0 then
            perform public.recusar('ULTIMO_DONO',
                'Esta e a unica conta de dono. Promova outra pessoa primeiro.');
        end if;
    end if;

    update public.users set role = papel_bd, updated_at = now()
     where id = utilizador_id and tenant_id = loja;
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Utilizador nao encontrado: %s.', utilizador_id));
    end if;

    return (select jsonb_build_object('id', u.id, 'nome', u.name, 'papel', papel,
                                      'dono', papel_bd = 'owner', 'ativo', u.active,
                                      'email', u.email, 'criadoEm', u.created_at)
            from public.users u where u.id = utilizador_id);
end $fn$;

create or replace function public.mudar_acesso(utilizador_id uuid, ativo boolean)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    donos integer;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono da e retira acesso.');
    end if;
    if utilizador_id = auth.uid() and not ativo then
        perform public.recusar('NAO_SE_PODE_REMOVER',
            'Nao se pode retirar o acesso a si proprio.');
    end if;

    if not ativo then
        select count(*) into donos from public.users
        where tenant_id = loja and role = 'owner' and active and id <> utilizador_id;
        if donos = 0 then
            perform public.recusar('ULTIMO_DONO',
                'Esta e a unica conta de dono com acesso.');
        end if;
    end if;

    update public.users set active = ativo, updated_at = now()
     where id = utilizador_id and tenant_id = loja;
    if not found then
        perform public.recusar('NAO_ENCONTRADO',
            format('Utilizador nao encontrado: %s.', utilizador_id));
    end if;

    return (select jsonb_build_object('id', u.id, 'nome', u.name,
                'papel', case u.role when 'owner' then 'dono'
                                     when 'manager' then 'gerente' else 'caixa' end,
                'dono', u.role = 'owner', 'ativo', u.active,
                'email', u.email, 'criadoEm', u.created_at)
            from public.users u where u.id = utilizador_id);
end $fn$;

grant execute on function
    public.gravar_produto(jsonb), public.mudar_estado_do_produto(uuid, boolean),
    public.gravar_cliente(jsonb), public.mudar_estado_do_cliente(uuid, boolean),
    public.criar_categoria(text),
    public.mudar_papel(uuid, text), public.mudar_acesso(uuid, boolean)
    to authenticated;

-- ------------------------------------------------- o que o adaptador pediu

-- Escrever o adaptador do frontend mostrou tres caminhos que nenhuma funcao
-- servia. Ficam aqui, com o resto do catalogo, em vez de num ficheiro novo.

create or replace function public.cliente_por_id(cliente_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare c public.customers;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    select * into c from public.customers
    where id = cliente_id and tenant_id = public.current_tenant();
    if c.id is null then
        perform public.recusar('NAO_ENCONTRADO',
            format('Cliente nao encontrado: %s.', cliente_id));
    end if;
    return jsonb_build_object('id', c.id, 'nome', c.name, 'telefone', c.phone,
                              'nota', c.note, 'ativo', c.active, 'criadoEm', c.created_at);
end $fn$;

create or replace function public.historico_de_caixa(limite integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('O historico da caixa e do dono.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note,
            'estado', case when s.closed_at is not null then 'fechada'
                           when s.expires_at <= now() then 'expirada'
                           else 'aberta' end,
            'vendas', (select count(*) from public.sales v where v.cash_session_id = s.id),
            'total', (select coalesce(sum(v.total), 0) from public.sales v
                      where v.cash_session_id = s.id and v.status = 'completed'))
            order by s.opened_at desc)
        from (select * from public.cash_sessions
              where tenant_id = public.current_tenant()
              order by opened_at desc limit limite) s
    ), '[]'::jsonb);
end $fn$;

-- O CSV das vendas. Era um endpoint que devolvia um ficheiro; aqui devolve o
-- texto, e o telemovel e que o transforma em descarga. Mudar isso evita ter
-- de assinar um pedido de download a parte, que com um token no cabecalho
-- nao se faz com um simples link.
create or replace function public.vendas_em_csv(de timestamptz, ate timestamptz)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare linhas text;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A exportacao e do dono.');
    end if;

    select string_agg(
        concat_ws(';', v.number, to_char(v.sold_at, 'YYYY-MM-DD HH24:MI'),
                  public.forma_nome(v.payment_method),
                  public.estado_para_api(v.status),
                  replace(coalesce(c.name, ''), ';', ','),
                  replace(v.subtotal::text, '.', ','),
                  replace(v.discount::text, '.', ','),
                  replace(v.total::text, '.', ',')),
        E'\n' order by v.number)
      into linhas
    from public.sales v
    left join public.customers c on c.id = v.customer_id
    where v.tenant_id = public.current_tenant()
      and v.sold_at >= de and v.sold_at < ate;

    -- Ponto e virgula e virgula decimal: e o que o Excel em portugues abre
    -- sem perguntar nada a ninguem.
    return 'Numero;Data;Forma;Estado;Cliente;Subtotal;Desconto;Total' ||
           coalesce(E'\n' || linhas, '');
end $fn$;

grant execute on function public.cliente_por_id(uuid),
                          public.historico_de_caixa(integer),
                          public.vendas_em_csv(timestamptz, timestamptz)
    to authenticated;

-- ==============================================================
-- 20261114120800_fechar_execute.sql
-- ==============================================================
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

-- ==============================================================
-- 20261114120900_guardas_nulas.sql
-- ==============================================================
-- As guardas de papel eram inertes para quem nao esta autenticado.
--
-- is_staff() era:
--
--     select public.current_user_role() in ('owner', 'manager', 'cashier')
--
-- Para quem nao esta autenticado, current_user_role() devolve NULL, e
-- NULL in (...) e NULL -- nao e falso. Entao:
--
--     if not public.is_staff() then recusar(...) end if;
--
-- vira "if not NULL", que e NULL, e o plpgsql trata um IF nulo como falso: a
-- guarda nao dispara e a funcao corre ate ao fim.
--
-- O que estava a impedir a fuga de dados nao era a guarda, era o
-- current_tenant() ser NULL e nao casar com nenhuma linha. Uma camada, onde
-- deviam estar duas. O vendas_em_csv mostrou-o: chamado sem sessao, devolvia
-- o cabecalho do CSV -- corpo executado, zero linhas.
--
-- Nenhum teste apanhou isto porque o anon nao tinha EXECUTE nas funcoes e
-- nunca chegava ao corpo. Os grants estavam a esconder a guarda partida. Era
-- exactamente a situacao de ter duas fechaduras e uma delas aberta sem se
-- saber.

-- As quatro passam a devolver falso, e nunca nulo.
create or replace function public.is_owner()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$ select coalesce(public.current_user_role() = 'owner', false) $fn$;

create or replace function public.is_manager()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$ select coalesce(public.current_user_role() in ('owner', 'manager'), false) $fn$;

create or replace function public.is_staff()
returns boolean
language sql stable set search_path = public, pg_temp
as $fn$
    select coalesce(public.current_user_role() in ('owner', 'manager', 'cashier'), false)
$fn$;

create or replace function public.tenant_is_active()
returns boolean
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select coalesce((
        select exists (
            select 1 from public.tenants
            where id = public.current_tenant() and status in ('active', 'trial')
        )
    ), false)
$fn$;

-- ------------------------------------------- e os grants, outra vez e por bem

-- Um CREATE OR REPLACE devolve o EXECUTE a PUBLIC, por isso o que se tirou na
-- migracao anterior volta sempre que uma funcao e recriada. Daqui em diante o
-- ALTER DEFAULT PRIVILEGES abaixo evita-o nas novas, mas as recriadas tem de
-- ser tratadas a mao.
--
-- Isto e idempotente de proposito: pode ser corrido outra vez sem estragar
-- nada, e e o que convem quando se esta a verificar se ficou bem.

revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public;

grant execute on function
    public.current_tenant(),
    public.current_user_role(),
    public.is_owner(),
    public.is_manager(),
    public.is_staff(),
    public.tenant_is_active()
    to authenticated;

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

-- ----------------------------------------------------------------- conferir

-- Isto nao muda nada: diz se ficou bem. Se alguma linha aparecer aqui, o anon
-- ainda chega a uma funcao que nao devia, e e preciso saber ANTES de a loja
-- comecar a vender -- nao depois.
select p.proname as funcao_que_o_anon_ainda_alcanca
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and has_function_privilege('anon', p.oid, 'execute')
order by 1;

-- ------------------------------- as tres que recusavam em silencio

-- Estas tres tinham a verificacao de papel dentro do WHERE, e nao numa
-- guarda: a quem nao podia, devolviam uma lista vazia em vez de recusar.
--
-- Nao era uma fuga -- o filtro apanhava todas as linhas -- mas e o mesmo
-- silencio contra o qual o resto deste projeto esta escrito. Uma lista vazia
-- nao se distingue de "a loja nao tem clientes a dever", e quem olha para o
-- ecra nao tem como saber que lhe faltam permissoes.

create or replace function public.listar_categorias()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'As categorias sao do dono e do gerente.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.name) order by c.name)
        from public.categories c
        where c.tenant_id = public.current_tenant()
    ), '[]'::jsonb);
end $fn$;

create or replace function public.dividas()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao(
            'A lista de quem deve e do dono e do gerente.');
    end if;
    return coalesce((
        select jsonb_agg(linha order by linha->>'emDivida' desc)
        from (
            select jsonb_build_object(
                'clienteId', c.id,
                'clienteNome', c.name,
                'telefone', c.phone,
                'emDivida', sum(public.por_receber(s.id)),
                'quantasVendas', count(*),
                'maisAntiga', min(s.sold_at)
            ) as linha
            from public.sales s
            join public.customers c on c.id = s.customer_id
            where s.tenant_id = public.current_tenant()
              and s.payment_method = 'credit'
              and s.status = 'completed'
              and public.por_receber(s.id) > 0
            group by c.id, c.name, c.phone
        ) t
    ), '[]'::jsonb);
end $fn$;

create or replace function public.divida_do_cliente(cliente_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'vendaId', s.id,
            'numero', s.number,
            'vendidaEm', s.sold_at,
            'total', s.total,
            'recebido', s.total - public.por_receber(s.id),
            'emDivida', public.por_receber(s.id),
            'recebimentos', coalesce((
                select jsonb_agg(public.pagamento_em_json(p) order by p.received_at desc)
                from public.credit_payments p where p.sale_id = s.id), '[]'::jsonb)
        ) order by s.sold_at)
        from public.sales s
        where s.tenant_id = public.current_tenant()
          and s.customer_id = cliente_id
          and s.payment_method = 'credit'
          and s.status = 'completed'
          and public.por_receber(s.id) > 0
    ), '[]'::jsonb);
end $fn$;

-- Recriadas, logo com EXECUTE de volta para PUBLIC. Tirar e dar so a quem deve.
revoke execute on function public.listar_categorias(), public.dividas(),
                           public.divida_do_cliente(uuid)
    from public, anon;
grant execute on function public.listar_categorias(), public.dividas(),
                          public.divida_do_cliente(uuid)
    to authenticated;

-- ==============================================================
-- 20261115100000_dias_e_fuso.sql
-- ==============================================================
-- Os filtros por data perdiam o dia inteiro.
--
-- Os ecras mandam datas sem hora -- de='2026-11-14', ate='2026-11-14' -- e
-- foi sempre assim. O que convertia isso num intervalo era o controlador:
--
--     inicio = de,      as 00:00 em Africa/Maputo
--     fim    = ate + 1 dia, as 00:00 em Africa/Maputo   (exclusivo)
--
-- As minhas funcoes receberam timestamptz e fizeram "sold_at < ate". Com os
-- dois dias iguais, isso e ">= meia-noite e < meia-noite": intervalo vazio.
-- O ecra de Vendas abre sempre em hoje-a-hoje, por isso nao mostrava venda
-- nenhuma -- nem as de hoje, nem as de nenhum dia.
--
-- E o fuso faltava tambem. Maputo e UTC+2: uma venda a 01:00 do dia 14 em
-- Maputo e as 23:00 do dia 13 em UTC. Filtrar por meia-noite UTC punha-a no
-- dia errado -- e nao e um erro que se veja, e uma venda que aparece no
-- relatorio de ontem.
--
-- As cinco funcoes passam a receber DATE e a fazer a conversao por dentro,
-- como o controlador fazia. O frontend nao muda: continua a mandar
-- '2026-11-14'.

-- As antigas tem de ser largadas: um CREATE OR REPLACE com tipos de
-- parametro diferentes nao substitui, cria uma sobrecarga -- e depois o
-- PostgREST nao sabe qual escolher e recusa as duas.
drop function if exists public.listar_vendas(timestamptz, timestamptz, text, integer, integer);
drop function if exists public.resumo_de_vendas(timestamptz, timestamptz);
drop function if exists public.relatorio_diario(timestamptz, timestamptz, text);
drop function if exists public.produtos_mais_vendidos(timestamptz, timestamptz, integer);
drop function if exists public.vendas_em_csv(timestamptz, timestamptz);

-- O fuso do negocio, num sitio so. Esta loja fecha as 18h de Maputo, e e em
-- Maputo que um dia comeca e acaba para quem conta o dinheiro.
create or replace function public.fuso_do_negocio()
returns text language sql immutable as $fn$ select 'Africa/Maputo'::text $fn$;

-- O instante em que o dia comeca, no fuso da loja.
create or replace function public.inicio_do_dia(dia date)
returns timestamptz
language sql stable as $fn$
    select (dia::text || ' 00:00')::timestamp at time zone public.fuso_do_negocio()
$fn$;

-- O fim do dia, exclusivo: o inicio do dia seguinte. Exclusivo de proposito,
-- porque "ate as 23:59:59" perde o que acontecer no ultimo segundo, e numa
-- loja isso acaba por acontecer.
create or replace function public.fim_do_dia(dia date)
returns timestamptz
language sql stable as $fn$
    select public.inicio_do_dia(dia + 1)
$fn$;

-- --------------------------------------------------------------- as vendas

create or replace function public.listar_vendas(
    de date default null, ate date default null,
    estado text default null, pagina integer default 0, tamanho integer default 50)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := case when de is null then null else public.inicio_do_dia(de) end;
    fim timestamptz := case when ate is null then null
                            else public.fim_do_dia(coalesce(ate, de)) end;
    estado_bd text := case estado when 'ativa' then 'completed'
                                  when 'cancelada' then 'cancelled' end;
    total bigint;
    linhas jsonb;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*) into total from public.sales v
    where v.tenant_id = loja
      and (inicio is null or v.sold_at >= inicio)
      and (fim is null or v.sold_at < fim)
      and (estado_bd is null or v.status = estado_bd);

    select jsonb_agg(public.venda_em_json(v) order by v.sold_at desc) into linhas
    from (
        select * from public.sales v
        where v.tenant_id = loja
          and (inicio is null or v.sold_at >= inicio)
          and (fim is null or v.sold_at < fim)
          and (estado_bd is null or v.status = estado_bd)
        order by v.sold_at desc
        limit tamanho offset pagina * tamanho
    ) v;

    return public.pagina(linhas, pagina, tamanho, total);
end $fn$;

create or replace function public.resumo_de_vendas(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
    quantas bigint; recebido numeric; canceladas bigint;
begin
    if not public.is_manager() then
        perform public.recusar_sem_permissao('As vendas sao do dono e do gerente.');
    end if;

    select count(*), coalesce(sum(total), 0) into quantas, recebido
    from public.sales
    where tenant_id = loja and status = 'completed'
      and sold_at >= inicio and sold_at < fim;

    select count(*) into canceladas
    from public.sales
    where tenant_id = loja and status = 'cancelled'
      and sold_at >= inicio and sold_at < fim;

    return jsonb_build_object(
        'quantas', quantas,
        'recebido', recebido,
        'media', case when quantas = 0 then 0 else round(recebido / quantas, 2) end,
        'canceladas', canceladas);
end $fn$;

-- ----------------------------------------------------------- os relatorios

create or replace function public.relatorio_diario(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    fuso text := public.fuso_do_negocio();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
    dias jsonb;
    formas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;

    select coalesce(jsonb_agg(jsonb_build_object(
               'dia', d.dia, 'vendas', d.vendas, 'receita', d.receita,
               'desconto', d.desconto, 'lucro', d.lucro) order by d.dia), '[]'::jsonb)
      into dias
    from (
        select por_venda.dia,
               count(*) as vendas,
               coalesce(sum(por_venda.total), 0)    as receita,
               coalesce(sum(por_venda.desconto), 0) as desconto,
               coalesce(sum(por_venda.lucro), 0)    as lucro
        from (
            select (v.sold_at at time zone fuso)::date as dia,
                   v.id, v.total, v.discount as desconto,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0)
                       - v.discount as lucro
            from public.sales v
            left join public.sale_items i on i.sale_id = v.id
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= inicio and v.sold_at < fim
            group by 1, v.id, v.total, v.discount

            union all

            select (r.received_at at time zone fuso)::date as dia,
                   r.id, r.amount as total,
                   round(v.discount * (r.amount / nullif(v.total, 0)), 2) as desconto,
                   round((coalesce(linhas.lucro, 0) - v.discount)
                         * (r.amount / nullif(v.total, 0)), 2) as lucro
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            left join (
                select i.sale_id,
                       sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)) as lucro
                from public.sale_items i
                where i.tenant_id = loja
                group by i.sale_id
            ) linhas on linhas.sale_id = v.id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= inicio and r.received_at < fim
        ) por_venda
        group by por_venda.dia
    ) d;

    select coalesce(jsonb_agg(jsonb_build_object(
               'formaPagamento', public.forma_para_api(f.payment_method),
               'vendas', f.vendas, 'receita', f.receita) order by f.receita desc), '[]'::jsonb)
      into formas
    from (
        select entradas.payment_method,
               count(*) as vendas,
               coalesce(sum(entradas.valor), 0) as receita
        from (
            select v.payment_method, v.total as valor
            from public.sales v
            where v.tenant_id = loja
              and v.status = 'completed'
              and v.payment_method <> 'credit'
              and v.sold_at >= inicio and v.sold_at < fim

            union all

            select r.payment_method, r.amount
            from public.credit_payments r
            join public.sales v on v.id = r.sale_id
            where r.tenant_id = loja
              and v.status = 'completed'
              and r.received_at >= inicio and r.received_at < fim
        ) entradas
        group by entradas.payment_method
    ) f;

    return jsonb_build_object('dias', dias, 'formasDePagamento', formas);
end $fn$;

create or replace function public.produtos_mais_vendidos(
    de date, ate date default null, limite integer default 10)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;
    if limite is null or limite < 1 or limite > 100 then
        perform public.recusar('LIMITE_INVALIDO', 'Peca entre 1 e 100 produtos.');
    end if;

    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'produtoId', t.id, 'nome', t.name, 'unidadeBase', t.base_unit,
            'unidadesBase', t.unidades, 'receita', t.receita,
            'lucro', t.lucro, 'vendas', t.vendas)
            order by t.unidades desc, t.receita desc)
        from (
            select p.id, p.name, p.base_unit,
                   coalesce(sum(i.quantity * i.factor), 0) as unidades,
                   coalesce(sum(i.line_total), 0) as receita,
                   coalesce(sum(round((i.unit_price - i.unit_cost) * i.quantity, 2)), 0) as lucro,
                   count(distinct v.id) as vendas
            from public.sale_items i
            join public.sales v    on v.id = i.sale_id
            join public.products p on p.id = i.product_id
            where i.tenant_id = loja
              and v.status = 'completed'
              and v.sold_at >= inicio and v.sold_at < fim
            group by p.id, p.name, p.base_unit
            order by unidades desc, receita desc
            limit limite
        ) t
    ), '[]'::jsonb);
end $fn$;

create or replace function public.vendas_em_csv(de date, ate date default null)
returns text
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(coalesce(ate, de));
    linhas text;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('A exportacao e do dono.');
    end if;

    select string_agg(
        concat_ws(';', v.number,
                  to_char(v.sold_at at time zone public.fuso_do_negocio(),
                          'YYYY-MM-DD HH24:MI'),
                  public.forma_nome(v.payment_method),
                  public.estado_para_api(v.status),
                  replace(coalesce(c.name, ''), ';', ','),
                  replace(v.subtotal::text, '.', ','),
                  replace(v.discount::text, '.', ','),
                  replace(v.total::text, '.', ',')),
        E'\n' order by v.number)
      into linhas
    from public.sales v
    left join public.customers c on c.id = v.customer_id
    where v.tenant_id = public.current_tenant()
      and v.sold_at >= inicio and v.sold_at < fim;

    return 'Numero;Data;Forma;Estado;Cliente;Subtotal;Desconto;Total' ||
           coalesce(E'\n' || linhas, '');
end $fn$;

-- As cinco sao novas funcoes, logo com EXECUTE para PUBLIC. Fechar e dar.
revoke execute on all functions in schema public from public, anon;
grant execute on function
    public.fuso_do_negocio(), public.inicio_do_dia(date), public.fim_do_dia(date),
    public.listar_vendas(date, date, text, integer, integer),
    public.resumo_de_vendas(date, date),
    public.relatorio_diario(date, date),
    public.produtos_mais_vendidos(date, date, integer),
    public.vendas_em_csv(date, date)
    to authenticated;

-- O dia de hoje para esta loja, que nao e o current_date.
--
-- O current_date e a data do servidor, em UTC. Entre a meia-noite e as 2h de
-- Maputo isso e um dia atras -- e e precisamente a hora a que uma bottle
-- store esta cheia. Quem escrever uma consulta com current_date acerta
-- vinte e duas horas por dia.
--
-- O frontend ja fazia isto certo: o hoje() dele e calculado com
-- timeZone: 'Africa/Maputo'. Isto e o mesmo do lado da base, para nao haver
-- duas respostas a pergunta "que dia e hoje".
create or replace function public.hoje_na_loja()
returns date
language sql stable as $fn$
    select (now() at time zone public.fuso_do_negocio())::date
$fn$;

revoke execute on function public.hoje_na_loja() from public, anon;
grant execute on function public.hoje_na_loja() to authenticated;

-- ==============================================================
-- 20261115110000_categorias_paginadas.sql
-- ==============================================================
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

-- ==============================================================
-- 20261115120000_caixa_na_forma_do_ecra.sql
-- ==============================================================
-- A caixa devolvia uma forma que o ecra nao le.
--
-- A interface do frontend e PLANA, e nunca mudou:
--
--     { id, estado, abertaPor, abertaEm, expiraEm, fechadaPor, fechadaEm, nota }
--
-- A sessao_de_caixa() devolvia { estado, sessao: { ... } }. O estado chegava
-- ao ecra -- e por isso o ecra parecia funcionar -- e todo o resto chegava
-- como undefined: a hora a que a caixa fecha, quem a abriu, quando. O dono
-- via "aberta" e mais nada.
--
-- Pior: o abrir_caixa, o esticar_caixa e o fechar_caixa devolviam a LINHA da
-- tabela, com os nomes das colunas em ingles (opened_at, expires_at). E os
-- hooks fazem cache.setQueryData com o que recebem, por isso cada clique em
-- "Abrir caixa" escrevia essa forma errada na cache e o ecra ficava sem
-- dados -- ate a pergunta seguinte, sessenta segundos depois, o endireitar
-- a meias.
--
-- As quatro passam a devolver a mesma forma plana. O ecra le uma coisa so,
-- venha de uma leitura ou de um clique.

-- As tres de escrita devolviam cash_sessions e passam a devolver jsonb. Um
-- CREATE OR REPLACE nao muda o tipo de retorno -- recusa com "cannot change
-- return type of existing function" -- por isso saem e voltam.
drop function if exists public.abrir_caixa(text);
drop function if exists public.esticar_caixa(integer);
drop function if exists public.fechar_caixa(text);

-- A forma que o ecra le, num sitio so, para as quatro nao poderem divergir.
create or replace function public.caixa_em_json(s public.cash_sessions)
returns jsonb
language sql stable as $fn$
    select jsonb_build_object(
        'id', s.id,
        -- O estado e decidido aqui e nao no telemovel: comparar datas contra
        -- o relogio de um telemovel e deixar a caixa depender de quem acertou
        -- as horas.
        'estado', case when s.id is null then 'fechada'
                       when s.closed_at is not null then 'fechada'
                       when s.expires_at <= now() then 'expirada'
                       else 'aberta' end,
        'abertaPor', s.opened_by,
        'abertaEm', s.opened_at,
        'expiraEm', s.expires_at,
        'fechadaPor', s.closed_by,
        'fechadaEm', s.closed_at,
        'nota', s.note
    )
$fn$;

-- Quando nao ha caixa nenhuma, o ecra precisa de uma resposta e nao de um
-- nulo: 'fechada' com tudo vazio.
create or replace function public.caixa_vazia()
returns jsonb
language sql immutable as $fn$
    select jsonb_build_object(
        'id', null, 'estado', 'fechada', 'abertaPor', null, 'abertaEm', null,
        'expiraEm', null, 'fechadaPor', null, 'fechadaEm', null, 'nota', null)
$fn$;

create or replace function public.sessao_de_caixa()
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare s public.cash_sessions;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem acesso a esta loja.');
    end if;

    select * into s from public.cash_sessions
    where tenant_id = public.current_tenant()
    order by opened_at desc limit 1;

    if s.id is null then
        return public.caixa_vazia();
    end if;
    return public.caixa_em_json(s);
end $fn$;

create or replace function public.abrir_caixa(nota text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare nova public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono abre a caixa.');
    end if;

    -- Ja aberta: devolve-se a que esta. Dois toques no botao nao sao duas
    -- caixas.
    nova := public.caixa_aberta();
    if nova.id is not null then
        return public.caixa_em_json(nova);
    end if;

    insert into public.cash_sessions (tenant_id, opened_by, expires_at, note)
    values (public.current_tenant(), auth.uid(),
            public.proxima_hora_de_fecho(now()), nullif(btrim(nota), ''))
    returning * into nova;
    return public.caixa_em_json(nova);
end $fn$;

create or replace function public.esticar_caixa(horas integer)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare sessao public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono estica a caixa.');
    end if;
    if horas is null or horas < 1 or horas > 12 then
        perform public.recusar('HORAS_INVALIDAS', 'Estique a caixa entre 1 e 12 horas.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA', 'Nao ha caixa para esticar. Abra uma.');
    end if;

    -- A partir do fim e nao de agora: as 18h05, esticar duas horas e vender
    -- ate as 20h, nao ate as 20h05.
    update public.cash_sessions
       set expires_at = greatest(now(), expires_at) + (horas || ' hours')::interval
     where id = sessao.id
    returning * into sessao;
    return public.caixa_em_json(sessao);
end $fn$;

create or replace function public.fechar_caixa(nota text default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare sessao public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono fecha a caixa.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA', 'A caixa ja esta fechada.');
    end if;

    update public.cash_sessions
       set closed_at = now(), closed_by = auth.uid(),
           note = coalesce(nullif(btrim(nota), ''), note)
     where id = sessao.id
    returning * into sessao;
    return public.caixa_em_json(sessao);
end $fn$;

-- As assinaturas nao mudaram de tipos de parametro, so de retorno, por isso
-- o CREATE OR REPLACE bastou -- mas devolveu o EXECUTE a PUBLIC.
revoke execute on all functions in schema public from public, anon;
grant execute on function
    public.sessao_de_caixa(), public.abrir_caixa(text),
    public.esticar_caixa(integer), public.fechar_caixa(text)
    to authenticated;
revoke execute on function public.caixa_em_json(public.cash_sessions),
                           public.caixa_vazia()
    from public, anon, authenticated;

-- ==============================================================
-- 20261129100000_relatorio_completo.sql
-- ==============================================================
-- O relatorio por onde se ve tudo o que o periodo deu.
--
-- Existe por uma razao concreta: o ecra mostrava os dez produtos mais
-- vendidos, e nao havia como saber o que os outros deram nem quanto foi o
-- total. "Quanto vendi de cada coisa, e quanto e que isso deu" e a primeira
-- pergunta de quem fecha o mes, e nao tinha resposta.
--
-- Tudo numa chamada, de proposito. Sao sete cortes do mesmo periodo e o
-- telemovel da loja nem sempre tem rede: sete pedidos sao sete oportunidades
-- de falhar a meio e um ecra meio desenhado.
--
-- Nada aqui substitui o que ja existia. O relatorio_diario e o
-- produtos_mais_vendidos continuam como estao, e o ecra continua a usa-los
-- para o movimento dia a dia e as formas de pagamento.
--
-- ATENCAO as duas bases, que sao diferentes e tem de ser:
--
--   O relatorio_diario conta DINHEIRO QUE ENTROU: vendas pagas na hora mais
--   os recebimentos de fiado, no dia em que o dinheiro chegou.
--
--   Isto conta MERCADORIA QUE SAIU: todas as vendas concluidas, fiado
--   incluido, no dia em que sairam da loja. E o que responde a "quanto vendi
--   de cada produto" -- uma caixa fiada saiu da prateleira na mesma.
--
-- Os dois numeros nao batem certo, e nao e erro: e a diferenca entre vender
-- e receber. Quem quiser ve-la olha para o Fiado.

create or replace function public.relatorio_completo(de date, ate date default null)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
    loja uuid := public.current_tenant();
    fuso text := public.fuso_do_negocio();
    ate_mesmo date := coalesce(ate, de);
    inicio timestamptz := public.inicio_do_dia(de);
    fim timestamptz := public.fim_do_dia(ate_mesmo);
    -- O periodo imediatamente antes, com o mesmo numero de dias. Comparar
    -- uma semana com um mes nao diz nada a ninguem.
    quantos_dias integer := (ate_mesmo - de) + 1;
    inicio_antes timestamptz := public.inicio_do_dia(de - quantos_dias);
    fim_antes timestamptz := public.inicio_do_dia(de);
    totais jsonb;
    antes jsonb;
    canceladas jsonb;
    produtos jsonb;
    categorias jsonb;
    horas jsonb;
    pessoas jsonb;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('Os relatorios sao do dono.');
    end if;
    if quantos_dias < 1 then
        perform public.recusar('INTERVALO_INVALIDO', 'O fim e antes do inicio.');
    end if;

    -- ------------------------------------------------------------ totais

    select jsonb_build_object(
               'vendas', coalesce(t.vendas, 0),
               -- Em unidades base, que e a unica medida comparavel entre
               -- quem vende a garrafa e quem vende a caixa. Somar
               -- quantidades de niveis diferentes -- 1 caixa mais 2
               -- garrafas igual a 3 -- nao conta coisa nenhuma.
               'unidades', coalesce(t.unidades, 0),
               'linhas', coalesce(t.linhas, 0),
               -- Bruto e a soma das linhas; liquido e o que o cliente pagou.
               -- A diferenca e o desconto, e separa-se para se poder ver
               -- quanto dele se deu.
               'bruto', coalesce(t.bruto, 0),
               'desconto', coalesce(t.desconto, 0),
               'liquido', coalesce(t.liquido, 0),
               'custo', coalesce(t.custo, 0),
               'lucro', coalesce(t.liquido - t.custo, 0),
               'ticketMedio', case when coalesce(t.vendas, 0) = 0 then 0
                                   else round(t.liquido / t.vendas, 2) end)
      into totais
    from (
        select count(distinct v.id)                                   as vendas,
               coalesce(sum(i.quantity * i.factor), 0)                as unidades,
               count(i.id)                                            as linhas,
               coalesce(sum(i.line_total), 0)                         as bruto,
               coalesce(max(d.desconto), 0)                           as desconto,
               coalesce(sum(i.line_total), 0) - coalesce(max(d.desconto), 0) as liquido,
               coalesce(sum(round(i.unit_cost * i.quantity, 2)), 0)   as custo
        from public.sales v
        left join public.sale_items i on i.sale_id = v.id
        -- O desconto esta na venda e nao na linha: somado no join com os
        -- itens vinha multiplicado pelo numero de linhas.
        cross join lateral (
            select coalesce(sum(v2.discount), 0) as desconto
            from public.sales v2
            where v2.tenant_id = loja and v2.status = 'completed'
              and v2.sold_at >= inicio and v2.sold_at < fim
        ) d
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
    ) t;

    -- ------------------------------------------------- o periodo anterior

    select jsonb_build_object(
               'de', (de - quantos_dias)::text,
               'ate', (de - 1)::text,
               'vendas', coalesce(a.vendas, 0),
               'liquido', coalesce(a.liquido, 0),
               'lucro', coalesce(a.liquido - a.custo, 0))
      into antes
    from (
        select count(distinct v.id) as vendas,
               coalesce(sum(v.total), 0) as liquido,
               coalesce((select sum(round(i.unit_cost * i.quantity, 2))
                         from public.sale_items i
                         join public.sales v2 on v2.id = i.sale_id
                         where i.tenant_id = loja and v2.status = 'completed'
                           and v2.sold_at >= inicio_antes and v2.sold_at < fim_antes), 0) as custo
        from public.sales v
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio_antes and v.sold_at < fim_antes
    ) a;

    -- ------------------------------------------------------- canceladas

    select jsonb_build_object('vendas', count(*), 'valor', coalesce(sum(v.total), 0))
      into canceladas
    from public.sales v
    where v.tenant_id = loja
      and v.status = 'cancelled'
      and v.sold_at >= inicio and v.sold_at < fim;

    -- --------------------------------------------------------- produtos
    --
    -- Todos, sem limite. O desconto da venda nao se reparte pelas linhas --
    -- nao ha forma justa de o fazer -- por isso a receita por produto e a
    -- soma das linhas, antes de desconto. E a mesma regra do
    -- produtos_mais_vendidos, para os dois nao se contradizerem.

    select coalesce(jsonb_agg(jsonb_build_object(
               'produtoId', p.id, 'nome', p.nome, 'unidadeBase', p.unidade_base,
               'categoriaNome', p.categoria,
               'quantidade', p.quantidade, 'vendas', p.vendas,
               'receita', p.receita, 'custo', p.custo,
               'lucro', p.receita - p.custo,
               'niveis', p.niveis)
               order by p.receita desc, p.quantidade desc), '[]'::jsonb)
      into produtos
    from (
        select pr.id, pr.name as nome, pr.base_unit as unidade_base,
               coalesce(c.name, 'Sem categoria') as categoria,
               sum(i.quantity * i.factor) as quantidade,
               count(distinct v.id) as vendas,
               sum(i.line_total) as receita,
               sum(round(i.unit_cost * i.quantity, 2)) as custo,
               -- Como se vendeu: 3 caixas e 12 garrafas le-se melhor do que
               -- 84 garrafas, e e o que o dono reconhece da prateleira.
               (select jsonb_agg(jsonb_build_object('nome', n.unit_name,
                                                    'quantidade', n.quantidade)
                                 order by n.quantidade desc)
                from (select i2.unit_name, sum(i2.quantity) as quantidade
                      from public.sale_items i2
                      join public.sales v2 on v2.id = i2.sale_id
                      where i2.tenant_id = loja and i2.product_id = pr.id
                        and v2.status = 'completed'
                        and v2.sold_at >= inicio and v2.sold_at < fim
                      group by i2.unit_name) n) as niveis
        from public.sale_items i
        join public.sales v     on v.id = i.sale_id
        join public.products pr on pr.id = i.product_id
        left join public.categories c on c.id = pr.category_id
        where i.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by pr.id, pr.name, pr.base_unit, c.name
    ) p;

    -- -------------------------------------------------------- categorias

    select coalesce(jsonb_agg(jsonb_build_object(
               'nome', g.categoria, 'produtos', g.produtos,
               'quantidade', g.quantidade, 'receita', g.receita,
               'lucro', g.receita - g.custo)
               order by g.receita desc), '[]'::jsonb)
      into categorias
    from (
        select coalesce(c.name, 'Sem categoria') as categoria,
               count(distinct pr.id) as produtos,
               sum(i.quantity * i.factor) as quantidade,
               sum(i.line_total) as receita,
               sum(round(i.unit_cost * i.quantity, 2)) as custo
        from public.sale_items i
        join public.sales v     on v.id = i.sale_id
        join public.products pr on pr.id = i.product_id
        left join public.categories c on c.id = pr.category_id
        where i.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by coalesce(c.name, 'Sem categoria')
    ) g;

    -- ------------------------------------------------------------- horas
    --
    -- A hora e a da loja, nao a de UTC: uma venda das 20h de Maputo e as 18h
    -- em UTC, e um relatorio de horas de ponta errado por duas horas manda
    -- reforcar o turno na altura errada.

    select coalesce(jsonb_agg(jsonb_build_object(
               'hora', h.hora, 'vendas', h.vendas, 'liquido', h.liquido)
               order by h.hora), '[]'::jsonb)
      into horas
    from (
        select extract(hour from (v.sold_at at time zone fuso))::int as hora,
               count(*) as vendas,
               sum(v.total) as liquido
        from public.sales v
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by 1
    ) h;

    -- ----------------------------------------------------------- pessoas

    select coalesce(jsonb_agg(jsonb_build_object(
               'utilizadorId', q.id, 'nome', coalesce(q.nome, 'Sem registo'),
               'vendas', q.vendas, 'liquido', q.liquido, 'desconto', q.desconto)
               order by q.liquido desc), '[]'::jsonb)
      into pessoas
    from (
        select u.id, u.name as nome,
               count(*) as vendas,
               sum(v.total) as liquido,
               sum(v.discount) as desconto
        from public.sales v
        left join public.users u on u.id = v.created_by
        where v.tenant_id = loja
          and v.status = 'completed'
          and v.sold_at >= inicio and v.sold_at < fim
        group by u.id, u.name
    ) q;

    return jsonb_build_object(
        'periodo', jsonb_build_object('de', de::text, 'ate', ate_mesmo::text,
                                      'dias', quantos_dias),
        'totais', totais,
        'anterior', antes,
        'canceladas', canceladas,
        'produtos', produtos,
        'porCategoria', categorias,
        'porHora', horas,
        'porPessoa', pessoas);
end $fn$;

-- O EXECUTE nao se herda: uma funcao nova nasce aberta ao PUBLIC, e isso
-- inclui o anon. Fecha-se, e abre-se so ao authenticated -- quem nao for
-- dono leva a recusa de dentro da funcao.
revoke execute on function public.relatorio_completo(date, date) from public, anon;
grant execute on function public.relatorio_completo(date, date) to authenticated;

-- ==============================================================
-- 20261220100000_hora_da_venda_e_caixa_contada.sql
-- ==============================================================
-- A hora a que a venda foi feita, e a caixa que se conta.
--
-- Duas coisas que nao tem que ver uma com a outra, na mesma migracao porque
-- se colam de uma vez. Nenhuma muda regra nenhuma: o servidor continua a
-- recusar o que recusava.
--
-- ============================================================= a hora
--
-- O registar_venda ja aceitava um 'vendidaEm' e caia para now() quando ele
-- nao vinha. O frontend nunca o mandava -- e por isso uma venda feita sem
-- rede ficava gravada com a hora em que SINCRONIZOU, nao com a hora em que
-- foi feita.
--
-- Uma venda de sexta as 19h, enviada no sabado de manha, contava no sabado:
-- a sexta a menos, o sabado a mais, o relatorio por hora errado, e o recibo
-- que o cliente viu a dizer outra hora.
--
-- Agora o frontend manda-a. E como ela passa a vir de fora, passa a ser
-- verificada: o relogio de um telemovel engana-se, e sem guarda nenhuma uma
-- venda ia parar a 2019 e ficava la para sempre.
--
-- ============================================================ a caixa
--
-- A cash_sessions era uma janela de tempo e uma permissao: quando abriu,
-- quando fecha por si, quem fechou. Nao tinha fundo de maneio, nem contagem,
-- nem diferenca -- ou seja, nao havia como saber se o dinheiro da gaveta
-- batia certo com o que se vendeu. Numa loja onde outra pessoa mexe no
-- dinheiro o dia todo, e esse o controlo que falta.
--
-- A base ja tinha o que era preciso: o registar_venda preenche o
-- sales.cash_session_id, por isso as vendas de um turno sabem-se sem
-- adivinhar por horas.


-- ==================================================================
-- A hora a que a venda foi feita
-- ==================================================================

-- A hora que vem do telemovel, se der para acreditar nela.
--
-- Cinco minutos para a frente e o desacerto normal de um relogio que nunca
-- foi acertado a mao. Sete dias para tras e o maximo que uma venda pode ter
-- esperado na fila sem que a explicacao mais provavel passe a ser um relogio
-- avariado -- e nesse caso vale mais a hora de agora, que esta errada por
-- pouco, do que uma de 2019, que estraga um ano de relatorios.
--
-- Fora da janela, ou se nao se conseguir ler, fica now(). Nunca rebenta: uma
-- venda nao se perde por causa da hora.
create or replace function public.hora_da_venda(dito text)
returns timestamptz
language plpgsql stable set search_path = public, pg_temp
as $fn$
declare quando timestamptz;
begin
    if dito is null or btrim(dito) = '' then
        return now();
    end if;

    begin
        quando := dito::timestamptz;
    exception when others then
        return now();
    end;

    if quando > now() + interval '5 minutes' then
        return now();
    end if;
    if quando < now() - interval '7 days' then
        return now();
    end if;
    return quando;
end $fn$;

revoke execute on function public.hora_da_venda(text) from public, anon;
grant execute on function public.hora_da_venda(text) to authenticated;


-- O registar_venda, igual ao que estava, com uma linha trocada: a hora passa
-- pela guarda acima em vez de ir crua do pedido.
create or replace function public.registar_venda(pedido jsonb)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    loja        uuid := public.current_tenant();
    quem        uuid := auth.uid();
    venda_id    uuid;
    forma_api   text := pedido->>'formaPagamento';
    forma_bd    text := public.forma_para_bd(forma_api);
    cliente     uuid := nullif(pedido->>'clienteId', '')::uuid;
    desconto    numeric := round(coalesce((pedido->>'desconto')::numeric, 0), 2);
    recebido    numeric;
    -- soma_linhas e total_venda, e nao subtotal e total: uma variavel com o
    -- nome de uma coluna da "column reference is ambiguous" no UPDATE la em
    -- baixo, e o plpgsql so se queixa quando a funcao corre, nao quando e
    -- criada. Um erro destes passa a criacao e espera pela primeira venda.
    soma_linhas numeric := 0;
    total_venda numeric;
    troco       numeric := 0;
    sessao      uuid;
    linha       jsonb;
    produto     public.products;
    unidade     public.sale_units;
    qtd         numeric;
    base        numeric;
    valor_linha numeric;
    existente   jsonb;
    por_produto jsonb := '{}'::jsonb;
    pid         text;
    disponivel  numeric;
begin
    if not public.is_staff() then
        perform public.recusar_sem_permissao('Nao tem permissao para vender.');
    end if;
    if not public.tenant_is_active() then
        perform public.recusar('LOJA_SUSPENSA', 'Esta loja esta suspensa.');
    end if;

    -- A caixa. Antes isto barrava a autenticacao: o caixa nao chegava a ter
    -- token com a caixa fechada. O token agora vem do Auth, que nao sabe da
    -- caixa, por isso a regra mudou de sitio -- ele entra, e e aqui que para.
    -- Para a loja o resultado e o mesmo; o dono continua a vender sempre.
    perform public.exigir_caixa_aberta();

    venda_id := coalesce(nullif(pedido->>'id', '')::uuid, gen_random_uuid());

    -- Idempotente: reenviar a mesma venda devolve a que ja existe, sem criar
    -- movimentos novos. E o que torna seguro reenviar uma venda feita offline,
    -- e e por isso que o id vem do telemovel e nao daqui.
    select public.venda_em_json(s) into existente
    from public.sales s where s.id = venda_id and s.tenant_id = loja;
    if existente is not null then
        return existente;
    end if;

    if forma_bd is null then
        perform public.recusar('FORMA_INVALIDA',
            format('Forma de pagamento desconhecida: %s.', forma_api));
    end if;
    if jsonb_array_length(coalesce(pedido->'itens', '[]'::jsonb)) = 0 then
        perform public.recusar('VENDA_SEM_ITENS', 'A venda tem de ter pelo menos um item.');
    end if;

    -- Quem fica a dever. Fiar sem dizer a quem nao e divida de ninguem: e
    -- mercadoria que saiu e nunca mais aparece.
    if forma_bd = 'credit' then
        if cliente is null then
            perform public.recusar('FIADO_SEM_CLIENTE',
                'Uma venda fiada tem de ficar em nome de um cliente.');
        end if;
        if not exists (select 1 from public.customers
                       where id = cliente and tenant_id = loja and active) then
            perform public.recusar('CLIENTE_DESATIVADO',
                'Esse cliente nao existe ou esta desativado e nao pode levar fiado.');
        end if;
    end if;

    sessao := (public.caixa_aberta()).id;

    insert into public.sales (id, tenant_id, number, cash_session_id, payment_method,
                              customer_id, status, subtotal, total, discount, sold_at, created_by)
    values (venda_id, loja, public.proximo_numero_de_venda(), sessao, forma_bd,
            cliente, 'completed', 0, 0, desconto,
            public.hora_da_venda(pedido->>'vendidaEm'), quem);

    -- Os produtos sao bloqueados por ordem de id: duas vendas simultaneas com
    -- os mesmos produtos nao se bloqueiam uma a outra.
    for linha in
        select value from jsonb_array_elements(pedido->'itens') value
        order by (value->>'produtoId')
    loop
        select * into produto from public.products
        where id = (linha->>'produtoId')::uuid and tenant_id = loja for update;

        if produto.id is null then
            perform public.recusar('NAO_ENCONTRADO',
                format('Produto nao encontrado: %s.', linha->>'produtoId'));
        end if;
        if not produto.active then
            perform public.recusar('PRODUTO_DESATIVADO',
                format('O produto %s esta desativado e nao pode ser vendido.', produto.name));
        end if;

        select * into unidade from public.sale_units
        where id = (linha->>'nivelId')::uuid and product_id = produto.id;
        if unidade.id is null then
            perform public.recusar('NIVEL_DE_OUTRO_PRODUTO',
                format('O nivel indicado nao pertence ao produto %s.', produto.name));
        end if;

        qtd := (linha->>'quantidade')::numeric;
        if qtd is null or qtd <= 0 then
            perform public.recusar('QUANTIDADE_INVALIDA',
                'A quantidade tem de ser maior do que zero.');
        end if;

        base := qtd * unidade.factor;
        valor_linha := round(qtd * unidade.sale_price, 2);
        soma_linhas := soma_linhas + valor_linha;

        -- Copias do momento da venda: o historico nao muda se os precos
        -- mudarem amanha.
        insert into public.sale_items (tenant_id, sale_id, product_id, sale_unit_id,
                                       product_name, unit_name, factor, quantity,
                                       unit_price, unit_cost, line_total)
        values (loja, venda_id, produto.id, unidade.id, produto.name, unidade.name,
                unidade.factor, qtd, unidade.sale_price, unidade.cost_price, valor_linha);

        -- Somado por produto: a mesma venda pode levar duas linhas do mesmo.
        pid := produto.id::text;
        por_produto := jsonb_set(por_produto, array[pid],
            to_jsonb(coalesce((por_produto->>pid)::numeric, 0) + base));
    end loop;

    -- So agora se valida o stock, com tudo somado: duas linhas do mesmo
    -- produto que cabem sozinhas podem nao caber juntas.
    for pid in select jsonb_object_keys(por_produto)
    loop
        base := (por_produto->>pid)::numeric;
        select coalesce(sum(m.base_quantity), 0) into disponivel
        from public.stock_movements m
        where m.product_id = pid::uuid and m.tenant_id = loja;

        if disponivel < base then
            select * into produto from public.products where id = pid::uuid;
            perform public.recusar('STOCK_INSUFICIENTE',
                format('Stock insuficiente para %s: existem %s %s e foram pedidas %s.',
                       produto.name, public.numero_limpo(disponivel),
                       produto.base_unit, public.numero_limpo(base)));
        end if;

        insert into public.stock_movements (id, tenant_id, product_id, kind, base_quantity,
                                            sale_id, occurred_at, created_by)
        values (gen_random_uuid(), loja, pid::uuid, 'sale', -base, venda_id, now(), quem);
    end loop;

    -- Total, desconto e troco.
    if desconto > soma_linhas then
        perform public.recusar('DESCONTO_INVALIDO',
            format('O desconto (%s MT) nao pode ser maior do que o total da venda (%s MT).',
                   public.numero_limpo(desconto), public.numero_limpo(soma_linhas)));
    end if;
    total_venda := round(soma_linhas - desconto, 2);

    -- Troco so no dinheiro. No fiado nao ha valor recebido nenhum: o que la
    -- fica por receber e a divida, e vive nos pagamentos, nao aqui.
    if forma_bd = 'cash' then
        recebido := round(coalesce((pedido->>'valorRecebido')::numeric, total_venda), 2);
        if recebido < total_venda then
            perform public.recusar('VALOR_RECEBIDO_INSUFICIENTE',
                format('O valor recebido (%s MT) e menor do que o total a pagar (%s MT).',
                       public.numero_limpo(recebido), public.numero_limpo(total_venda)));
        end if;
        troco := round(recebido - total_venda, 2);
    else
        recebido := null;
        troco := 0;
    end if;

    update public.sales
       set subtotal = round(soma_linhas, 2), total = total_venda,
           amount_received = recebido, change_due = troco
     where id = venda_id;

    return public.venda_em_json((select s from public.sales s where s.id = venda_id));
end $fn$;


-- ==================================================================
-- A caixa que se conta
-- ==================================================================

alter table public.cash_sessions
    -- O que fica na gaveta para trocos, antes de se vender o que quer que
    -- seja. Faz parte do que la devia estar ao fechar.
    add column if not exists opening_float numeric(12,2) not null default 0,
    -- O que foi contado a fechar. Nulo quer dizer "fechou-se sem contar", que
    -- e diferente de zero.
    add column if not exists counted_amount numeric(12,2),
    -- O que devia la estar, GRAVADO no fecho e nao recalculado depois.
    --
    -- E a parte que importa: uma venda cancelada na semana seguinte muda o
    -- que a conta daria hoje, e nao pode mudar o acerto de um turno que ja
    -- foi fechado e assinado. O numero de um turno fechado e historia.
    add column if not exists expected_amount numeric(12,2);

alter table public.cash_sessions
    drop constraint if exists cash_sessions_float_check,
    add constraint cash_sessions_float_check check (opening_float >= 0);

-- O que devia estar na gaveta.
--
--   fundo de maneio
--     + vendas em DINHEIRO do turno
--     + recebimentos de fiado em DINHEIRO durante o turno
--
-- O M-Pesa, o e-Mola e o cartao ficam de fora: nao vao para a gaveta. O fiado
-- tambem nao, ate ser pago -- e quando e pago entra pela segunda parcela. O
-- troco ja esta descontado, porque sales.total e o que o cliente pagou.
--
-- As vendas sabem-se pelo cash_session_id, que o registar_venda preenche. Os
-- recebimentos de fiado nao tem essa coluna, por isso vao pela hora: entre a
-- abertura e o fecho, ou ate agora se ainda estiver aberta.
create or replace function public.esperado_na_caixa(sessao uuid)
returns numeric
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select round(
        s.opening_float
        + coalesce((select sum(v.total) from public.sales v
                    where v.cash_session_id = s.id
                      and v.status = 'completed'
                      and v.payment_method = 'cash'), 0)
        + coalesce((select sum(r.amount) from public.credit_payments r
                    where r.tenant_id = s.tenant_id
                      and r.payment_method = 'cash'
                      and r.received_at >= s.opened_at
                      and r.received_at < coalesce(s.closed_at, now())), 0)
    , 2)
    from public.cash_sessions s
    where s.id = sessao
$fn$;

revoke execute on function public.esperado_na_caixa(uuid) from public, anon, authenticated;

-- A forma que o ecra le, com o acerto de contas la dentro.
create or replace function public.caixa_em_json(s public.cash_sessions)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $fn$
    select jsonb_build_object(
        'id', s.id,
        -- O estado e decidido aqui e nao no telemovel: comparar datas contra
        -- o relogio de um telemovel e deixar a caixa depender de quem acertou
        -- as horas.
        'estado', case when s.id is null then 'fechada'
                       when s.closed_at is not null then 'fechada'
                       when s.expires_at <= now() then 'expirada'
                       else 'aberta' end,
        'abertaPor', s.opened_by,
        'abertaEm', s.opened_at,
        'expiraEm', s.expires_at,
        'fechadaPor', s.closed_by,
        'fechadaEm', s.closed_at,
        'nota', s.note,
        'fundo', s.opening_float,
        -- Fechada, vale o que ficou gravado; aberta, calcula-se agora.
        'esperado', coalesce(s.expected_amount, public.esperado_na_caixa(s.id)),
        'contado', s.counted_amount,
        'diferenca', case when s.counted_amount is null then null
                          else round(s.counted_amount
                               - coalesce(s.expected_amount,
                                          public.esperado_na_caixa(s.id)), 2) end
    )
$fn$;

create or replace function public.caixa_vazia()
returns jsonb
language sql immutable as $fn$
    select jsonb_build_object(
        'id', null, 'estado', 'fechada', 'abertaPor', null, 'abertaEm', null,
        'expiraEm', null, 'fechadaPor', null, 'fechadaEm', null, 'nota', null,
        'fundo', 0, 'esperado', 0, 'contado', null, 'diferenca', null)
$fn$;

-- Acrescentar um parametro nao e substituir uma funcao: fica outra, com a
-- mesma familia de nomes, e o PostgREST recusa-se a escolher entre as duas.
-- Por isso cai primeiro. (Ja aconteceu no 20261115120000.)
drop function if exists public.abrir_caixa(text);
drop function if exists public.fechar_caixa(text);

create or replace function public.abrir_caixa(nota text default null,
                                              fundo numeric default 0)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare nova public.cash_sessions;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono abre a caixa.');
    end if;
    if fundo is null or fundo < 0 then
        perform public.recusar('FUNDO_INVALIDO', 'O fundo de maneio nao pode ser negativo.');
    end if;

    -- Ja aberta: devolve-se a que esta. Dois toques no botao nao sao duas
    -- caixas -- e o fundo da segunda nao se soma ao da primeira.
    nova := public.caixa_aberta();
    if nova.id is not null then
        return public.caixa_em_json(nova);
    end if;

    insert into public.cash_sessions (tenant_id, opened_by, expires_at, note, opening_float)
    values (public.current_tenant(), auth.uid(),
            public.proxima_hora_de_fecho(now()), nullif(btrim(nota), ''), round(fundo, 2))
    returning * into nova;
    return public.caixa_em_json(nova);
end $fn$;

create or replace function public.fechar_caixa(nota text default null,
                                               contado numeric default null)
returns jsonb
language plpgsql security definer set search_path = public, pg_temp
as $fn$
declare
    sessao public.cash_sessions;
    devia  numeric;
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('So o dono fecha a caixa.');
    end if;
    if contado is not null and contado < 0 then
        perform public.recusar('CONTAGEM_INVALIDA', 'O que esta na gaveta nao pode ser negativo.');
    end if;

    select * into sessao from public.cash_sessions
    where tenant_id = public.current_tenant() and closed_at is null
    order by opened_at desc limit 1;

    if sessao.id is null then
        perform public.recusar('CAIXA_FECHADA', 'A caixa ja esta fechada.');
    end if;

    -- Calculado agora e guardado agora. A partir daqui o numero e historia:
    -- nao se recalcula, nao muda com o que acontecer as vendas depois.
    devia := public.esperado_na_caixa(sessao.id);

    update public.cash_sessions
       set closed_at = now(), closed_by = auth.uid(),
           note = coalesce(nullif(btrim(nota), ''), note),
           expected_amount = devia,
           counted_amount = case when contado is null then null else round(contado, 2) end
     where id = sessao.id
    returning * into sessao;
    return public.caixa_em_json(sessao);
end $fn$;

-- O historico ganha o acerto de cada turno.
create or replace function public.historico_de_caixa(limite integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
begin
    if not public.is_owner() then
        perform public.recusar_sem_permissao('O historico da caixa e do dono.');
    end if;
    if limite is null or limite < 1 or limite > 200 then
        perform public.recusar('LIMITE_INVALIDO', 'Peca entre 1 e 200 turnos.');
    end if;
    return coalesce((
        select jsonb_agg(jsonb_build_object(
            'id', s.id, 'abertaEm', s.opened_at, 'abertaPor', s.opened_by,
            'expiraEm', s.expires_at, 'fechadaEm', s.closed_at,
            'fechadaPor', s.closed_by, 'nota', s.note,
            'estado', case when s.closed_at is not null then 'fechada'
                           when s.expires_at <= now() then 'expirada'
                           else 'aberta' end,
            'vendas', (select count(*) from public.sales v where v.cash_session_id = s.id),
            'total', (select coalesce(sum(v.total), 0) from public.sales v
                      where v.cash_session_id = s.id and v.status = 'completed'),
            'fundo', s.opening_float,
            'esperado', coalesce(s.expected_amount, public.esperado_na_caixa(s.id)),
            'contado', s.counted_amount,
            'diferenca', case when s.counted_amount is null then null
                              else round(s.counted_amount
                                   - coalesce(s.expected_amount,
                                              public.esperado_na_caixa(s.id)), 2) end)
            order by s.opened_at desc)
        from (select * from public.cash_sessions
              where tenant_id = public.current_tenant()
              order by opened_at desc limit limite) s
    ), '[]'::jsonb);
end $fn$;

-- O EXECUTE nao se herda, e um drop + create devolve-o ao PUBLIC. Fecha-se
-- outra vez, e abre-se so ao authenticated -- quem nao for dono leva a recusa
-- de dentro da funcao.
revoke execute on function public.abrir_caixa(text, numeric),
                           public.fechar_caixa(text, numeric),
                           public.historico_de_caixa(integer),
                           public.caixa_em_json(public.cash_sessions),
                           public.caixa_vazia()
    from public, anon, authenticated;

grant execute on function public.abrir_caixa(text, numeric),
                          public.fechar_caixa(text, numeric),
                          public.historico_de_caixa(integer)
    to authenticated;

