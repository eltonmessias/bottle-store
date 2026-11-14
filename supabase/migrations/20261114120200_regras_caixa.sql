-- A sessao de caixa, e os erros que toda a gente usa.
--
-- O que no Java era uma excecao com um codigo, aqui e um RAISE com o codigo
-- no hint. O PostgREST devolve {code, message, details, hint} ao telemovel,
-- e e o hint que leva o nosso codigo de negocio -- STOCK_INSUFICIENTE,
-- CAIXA_FECHADA -- para o ecra poder dizer a coisa certa em vez de "erro".
--
-- O errcode escolhe o estado HTTP: 42501 sai 403 e P0001 sai 400. A caixa
-- fechada e 403 de proposito, como era no Java: um 401 punha o frontend a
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
