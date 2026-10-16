-- V1__schema.sql  (Parte 1 - MVP)
--
-- Principio central: o stock NUNCA e um campo editavel. E sempre calculado a
-- partir do ledger stock_movements, pela vista stock_atual no fim do ficheiro.
--
-- Valores monetarios: numeric(12,2). Quantidades: numeric(12,3).

-- ---------------------------------------------------------------------------
-- profiles: perfil do utilizador, ligado a auth.users do Supabase.
-- O id e igual a auth.users.id; nao ha chave estrangeira porque o esquema auth
-- pertence ao Supabase e nao existe num Postgres local.
-- ---------------------------------------------------------------------------
create table profiles (
    id uuid primary key,
    nome text not null,
    papel text not null default 'funcionario'
        check (papel in ('dono', 'funcionario')),
    criado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- categories: ex. Cerveja, Vinho, Cigarros
-- ---------------------------------------------------------------------------
create table categories (
    id uuid primary key default gen_random_uuid(),
    nome text not null unique
);

-- ---------------------------------------------------------------------------
-- products: o produto e o seu stock de arranque, na unidade base.
-- ---------------------------------------------------------------------------
create table products (
    id uuid primary key default gen_random_uuid(),
    nome text not null,
    categoria_id uuid references categories (id),
    unidade_base text not null default 'unidade',
    stock_inicial numeric(12,3) not null default 0,
    stock_minimo numeric(12,3) not null default 0,
    ativo boolean not null default true,
    criado_em timestamptz not null default now()
);
create index idx_products_categoria on products (categoria_id);

-- ---------------------------------------------------------------------------
-- product_levels: 1 a 3 niveis de venda por produto (Caixa, Maco, Unidade).
-- fator_base = quantas unidades base vale 1 deste nivel (unidade = 1).
-- Cada nivel tem o seu preco de compra e de venda.
-- ---------------------------------------------------------------------------
create table product_levels (
    id uuid primary key default gen_random_uuid(),
    produto_id uuid not null references products (id) on delete cascade,
    nome text not null,
    fator_base numeric(12,3) not null check (fator_base > 0),
    preco_compra numeric(12,2) not null default 0,
    preco_venda numeric(12,2) not null check (preco_venda >= 0),
    ordem int not null default 0
);
create index idx_levels_produto on product_levels (produto_id);

-- ---------------------------------------------------------------------------
-- sales: o id e gerado no cliente (uuid) para o reenvio offline ser idempotente.
-- Uma venda nunca e apagada: passa a estado 'cancelada'.
-- ---------------------------------------------------------------------------
create table sales (
    id uuid primary key,
    total numeric(12,2) not null,
    desconto numeric(12,2) not null default 0,
    forma_pagamento text not null
        check (forma_pagamento in ('dinheiro', 'mpesa', 'emola', 'cartao')),
    valor_recebido numeric(12,2),
    troco numeric(12,2) not null default 0,
    estado text not null default 'ativa'
        check (estado in ('ativa', 'cancelada')),
    criado_por uuid references profiles (id),
    criado_em timestamptz not null default now()
);
create index idx_sales_criado_em on sales (criado_em);

-- ---------------------------------------------------------------------------
-- sale_items: nivel_nome, fator_base, preco_venda e preco_compra sao COPIADOS
-- no momento da venda, para que os relatorios historicos nao mudem quando os
-- precos do produto forem atualizados.
-- ---------------------------------------------------------------------------
create table sale_items (
    id uuid primary key default gen_random_uuid(),
    venda_id uuid not null references sales (id) on delete cascade,
    produto_id uuid not null references products (id),
    nivel_id uuid references product_levels (id),
    nivel_nome text not null,
    fator_base numeric(12,3) not null,
    quantidade numeric(12,3) not null check (quantidade > 0),
    preco_venda numeric(12,2) not null,
    preco_compra numeric(12,2) not null default 0
);
create index idx_items_venda on sale_items (venda_id);
create index idx_items_produto on sale_items (produto_id);

-- ---------------------------------------------------------------------------
-- stock_movements: o ledger, fonte de verdade do stock.
-- qtd_base e positivo em entradas/devolucoes e negativo em vendas.
-- O id e gerado no cliente (uuid) para o reenvio offline ser idempotente.
-- ---------------------------------------------------------------------------
create table stock_movements (
    id uuid primary key,
    produto_id uuid not null references products (id),
    tipo text not null
        check (tipo in ('entrada', 'venda', 'devolucao', 'ajuste')),
    qtd_base numeric(12,3) not null,
    venda_id uuid references sales (id),
    nota text,
    criado_por uuid references profiles (id),
    criado_em timestamptz not null default now()
);
create index idx_mov_produto on stock_movements (produto_id);
-- Usado ao cancelar uma venda, para encontrar os movimentos a devolver.
create index idx_mov_venda on stock_movements (venda_id);
create index idx_mov_criado_em on stock_movements (criado_em);

-- ---------------------------------------------------------------------------
-- stock_atual: stock por produto, calculado a partir do ledger.
--   stock = stock_inicial + soma(qtd_base dos movimentos)
-- Junta sem conflito os movimentos de varios dispositivos: cada venda offline
-- e um movimento proprio, por isso nada se perde ao sincronizar.
-- ---------------------------------------------------------------------------
create view stock_atual as
select p.id as produto_id,
       p.stock_inicial + coalesce(sum(m.qtd_base), 0) as stock
from products p
         left join stock_movements m on m.produto_id = p.id
group by p.id, p.stock_inicial;
