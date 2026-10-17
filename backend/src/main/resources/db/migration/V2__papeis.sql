-- ---------------------------------------------------------------------------
-- Tres papeis em vez de dois.
--
-- O negocio distingue quem gere o balcao de quem so vende:
--
--   dono    -- faz tudo, incluindo precos e relatorios
--   gerente -- balcao, produtos, entradas de stock e cancelamentos;
--              nao ve relatorios nem mexe em quem tem acesso a loja
--   caixa   -- so o balcao: procura o produto e regista a venda
--
-- Quem estava como 'funcionario' passa a 'caixa', que e o papel mais
-- apertado: dar acesso a mais do que o devido por engano e pior do que
-- ter de o alargar a mao depois.
-- ---------------------------------------------------------------------------

alter table profiles drop constraint if exists profiles_papel_check;

update profiles set papel = 'caixa' where papel = 'funcionario';

alter table profiles alter column papel set default 'caixa';

alter table profiles
    add constraint profiles_papel_check
    check (papel in ('dono', 'gerente', 'caixa'));
