import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErroDaApiError, mensagemDoErro, pedir } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import type { Perfil } from '../../types/dominio';
import { ContextoDeSessao, type Sessao } from './contexto';
import { traduzirErroDeLogin } from './traducaoDeErros';

/**
 * Guarda quem está autenticado.
 *
 * O Supabase diz se há token; o perfil (nome e papel) vem de `/api/me`, porque
 * o papel vive na base de dados e não no token.
 */
export function SessaoProvider({ children }: { children: ReactNode }) {
  const [aCarregar, setACarregar] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [erroDeAcesso, setErroDeAcesso] = useState<string | null>(null);
  const cache = useQueryClient();

  const carregarPerfil = useCallback(async () => {
    try {
      setPerfil(await pedir<Perfil>('/me'));
      setErroDeAcesso(null);
    } catch (erro) {
      setPerfil(null);
      // 401 aqui quer dizer "a conta existe no Supabase mas não tem acesso à
      // loja" — o dono ainda não a registou.
      setErroDeAcesso(
        erro instanceof ErroDaApiError && erro.precisaDeIniciarSessao
          ? erro.message
          : mensagemDoErro(erro),
      );
    }
  }, []);

  useEffect(() => {
    let ativo = true;

    // Estado inicial: pode já haver sessão guardada no dispositivo.
    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!ativo) {
        return;
      }
      const temSessao = Boolean(data.session);
      setAutenticado(temSessao);
      if (temSessao) {
        await carregarPerfil();
      }
      if (ativo) {
        setACarregar(false);
      }
    })();

    // Login, logout e renovação do token.
    const { data: subscricao } = supabase.auth.onAuthStateChange((evento, sessao) => {
      if (!ativo) {
        return;
      }
      const temSessao = Boolean(sessao);
      setAutenticado(temSessao);

      if (!temSessao) {
        setPerfil(null);
        setErroDeAcesso(null);
        cache.clear();
        return;
      }
      // Na renovação do token o perfil já está carregado; não vale a pena pedir
      // outra vez.
      if (evento === 'SIGNED_IN' || evento === 'USER_UPDATED') {
        void carregarPerfil();
      }
    });

    return () => {
      ativo = false;
      subscricao.subscription.unsubscribe();
    };
  }, [carregarPerfil, cache]);

  const entrar = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(traduzirErroDeLogin(error.message));
    }
  }, []);

  const sair = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const valor = useMemo<Sessao>(
    () => ({ aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair }),
    [aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair],
  );

  return <ContextoDeSessao.Provider value={valor}>{children}</ContextoDeSessao.Provider>;
}
