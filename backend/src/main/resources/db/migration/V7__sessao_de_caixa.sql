-- ---------------------------------------------------------------------------
-- V7__sessao_de_caixa.sql
--
-- A sessao de caixa deixa de ser uma contagem de dinheiro e passa a ser o que
-- a loja precisa que ela seja: uma JANELA DE AUTORIZACAO.
--
-- A regra do negocio, por palavras:
--
--   O dono abre a caixa. Enquanto estiver aberta, o caixa e o gerente
--   trabalham; fora dela, nao. A caixa fecha-se por si a hora que a loja
--   definir (18h, aqui). Depois de fechada, o dono pode estica-la por mais
--   umas horas, e pode fecha-la a mao a qualquer momento. O dono nunca e
--   afectado por isto -- ele entra sempre.
--
-- Duas coisas que esta migracao decide, e porque:
--
--   1. NAO ha nenhuma tarefa agendada a fechar sessoes as 18h. A sessao vale
--      enquanto `closed_at is null and now() < expires_at`. A validade e
--      derivada, como o stock e a soma do ledger. Um job pode estar em baixo,
--      correr no fuso errado, ou falhar sem ninguem reparar -- e nesse dia a
--      caixa ficava aberta a noite toda, ou fechada de manha. Uma comparacao
--      de datas nao tem como falhar.
--
--   2. A hora de fecho vive na loja, nao no codigo. 18h e a hora desta loja.
--      Numa aplicacao com varias lojas, a primeira que venda ate as 22h
--      obrigava a mexer no codigo -- e a hora de fecho de uma loja nao e um
--      detalhe de implementacao, e uma decisao do dono dela.
--
-- O `opening_float` e o `counted_cash` sao retirados. Foram criados na V6 a
-- pensar numa contagem de caixa que ninguem pediu, e a sessao nao e isso.
-- Guardar colunas que nada escreve e prometer uma funcionalidade que nao
-- existe: quem ler o esquema daqui a um ano vai procurar o ecra da contagem e
-- nao o encontra. Quando a contagem for precisa, volta numa migracao propria,
-- com o ecra ao lado.
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 1. A hora a que a caixa da loja se fecha
-- ===========================================================================

-- Minutos depois da meia-noite, e nao `time`, por uma razao concreta: o
-- projeto corre com `hibernate.jdbc.time_zone: UTC`, e o Hibernate aplica esse
-- fuso a um `time`. As 18:00 guardadas chegavam ao Java como 20:00 -- o
-- deslocamento de Maputo entrava duas vezes. Um inteiro nao tem fuso nenhum
-- para alguem lhe aplicar.
--
-- 1080 = 18 * 60. O limite de 1439 e 23:59; nao ha hora 24.
alter table tenants
    add column session_end_minute smallint not null default 1080
        check (session_end_minute between 0 and 1439);

comment on column tenants.session_end_minute is
    'Minutos depois da meia-noite a que a caixa expira, na hora local da loja. 1080 = 18:00.';

-- ===========================================================================
-- 2. A janela
-- ===========================================================================

-- Quando a sessao deixa de valer por si. E calculada na abertura, a partir de
-- `tenants.session_end_time`, e e empurrada para a frente quando o dono
-- estica a sessao.
alter table cash_sessions add column expires_at timestamptz;

-- Nao ha sessoes nenhumas ainda -- a V6 criou a tabela vazia -- mas a
-- migracao nao assume isso: se houvesse, a janela delas fechava na abertura,
-- o que e o lado seguro para errar (fechada, nao aberta).
update cash_sessions set expires_at = opened_at where expires_at is null;

alter table cash_sessions alter column expires_at set not null;

alter table cash_sessions
    add constraint cash_sessions_expiry_after_opening
    check (expires_at > opened_at);

-- A contagem de dinheiro nao e isto. Ver o cabecalho.
alter table cash_sessions drop column opening_float;
alter table cash_sessions drop column counted_cash;

-- ---------------------------------------------------------------------------
-- O indice unico que a V6 criou -- uma sessao nao fechada por loja --
-- continua a ser o certo, e vale a pena dizer porque: uma sessao EXPIRADA nao
-- liberta o lugar. Tem de continuar a ser a sessao da loja para o dono lhe
-- poder esticar a janela, que e precisamente o que ele faz as 18h05. Quem
-- liberta o lugar e o fecho a mao, que e uma decisao, nao uma hora que passou.
-- ---------------------------------------------------------------------------

-- ===========================================================================
-- 3. A sessao aberta de cada loja
--
-- Uma vista em vez de uma coluna `aberta`, pela mesma razao de sempre: uma
-- coluna booleana teria de ser mantida por alguem, e esse alguem esquece-se.
-- Aqui a pergunta "a caixa esta aberta?" e respondida pela propria definicao.
-- ===========================================================================

create view open_cash_session as
select s.*
from cash_sessions s
where s.closed_at is null
  and s.expires_at > now();

alter view open_cash_session set (security_invoker = on);

-- ===========================================================================
-- 4. O que esta migracao NAO consegue garantir
--
-- Tres regras ficam no backend, e nao por preguica -- nao ha como as escrever
-- aqui:
--
--   - "quem abre e sempre o dono": o papel esta em `users.role`, e um check
--     nao chega a outra tabela. Um trigger chegava, mas punha a regra em dois
--     sitios, e a que mente e sempre a que esta longe do codigo.
--
--   - "o dono entra sempre, os outros so dentro da sessao": e uma decisao de
--     autorizacao, por pedido. Vive onde vivem as outras.
--
--   - "a venda de um caixa pertence a sessao aberta": `sales.cash_session_id`
--     fica nulavel, porque as vendas do dono nao tem sessao nenhuma. Um check
--     condicional ao papel de quem vendeu precisava de ler `users` -- outra
--     vez a mesma parede.
--
-- Ficam escritas aqui para quem ler o esquema saber que existem, e onde.
-- ===========================================================================
