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
