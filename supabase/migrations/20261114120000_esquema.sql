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
