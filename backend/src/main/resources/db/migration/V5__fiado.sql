-- ---------------------------------------------------------------------------
-- Fiado: venda a credito, divida por cliente e registo de recebimentos.
--
-- Tres decisoes da loja, escritas aqui para nao se perderem:
--
--   1. Qualquer pessoa ao balcao pode fiar, incluindo o caixa.
--   2. Nao ha limite de divida: a divida cresce e ve-se na ficha do cliente.
--   3. A venda fiada so conta na receita e no lucro quando o cliente paga.
--      Pagamento parcial conta a parte proporcional -- metade paga, metade da
--      receita e metade do lucro, no dia em que pagou.
--
-- A (3) e a razao de esta tabela existir. Sem ela, a receita do dia era a das
-- vendas desse dia; com fiado, o dinheiro entra noutro dia que nao o da venda,
-- e a caixa deixava de bater certo com o relatorio.
-- ---------------------------------------------------------------------------

-- Quem levou a mercadoria. So e obrigatorio quando a venda e fiada, e isso
-- verifica-se no backend: aqui fica nulo para as vendas a pronto.
alter table sales add column cliente_id uuid references customers (id);

create index idx_sales_cliente on sales (cliente_id);

-- 'fiado' passa a ser uma forma de pagamento como as outras.
alter table sales drop constraint if exists sales_forma_pagamento_check;
alter table sales
    add constraint sales_forma_pagamento_check
    check (forma_pagamento in ('dinheiro', 'mpesa', 'emola', 'cartao', 'fiado'));

-- ---------------------------------------------------------------------------
-- credit_payments: o que o cliente foi pagando de uma venda fiada.
--
-- Um recebimento nunca se apaga nem se edita: se foi mal registado, regista-se
-- o contrario. E a mesma regra do stock -- a verdade e a soma dos movimentos.
-- ---------------------------------------------------------------------------
create table credit_payments (
    id uuid primary key,
    venda_id uuid not null references sales (id),
    valor numeric(12,2) not null check (valor > 0),
    forma_pagamento text not null
        check (forma_pagamento in ('dinheiro', 'mpesa', 'emola', 'cartao')),
    nota text,
    criado_por uuid references profiles (id),
    criado_em timestamptz not null default now()
);

create index idx_pagamentos_venda on credit_payments (venda_id);
create index idx_pagamentos_criado_em on credit_payments (criado_em);

alter table credit_payments enable row level security;
