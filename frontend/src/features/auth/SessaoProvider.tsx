import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErroDaApiError, ErroDeSessao, mensagemDoErro, pedir } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import type { Perfil } from '../../types/dominio';
import { ContextoDeSessao, type Sessao } from './contexto';
import { traduzirErroDeLogin } from './traducaoDeErros';

/**
 * Guarda quem está autenticado.
 *
 * O token é do Supabase Auth e é ele que o guarda e renova — não há aqui
 * nenhum relógio nosso a vigiar a validade. O que havia (o `lib/sessao.ts`)
 * desapareceu: duas peças a decidir se a sessão vale davam duas respostas
 * diferentes no dia em que discordassem.
 *
 * O papel continua a vir da base e não do token — é lido a cada pedido, por
 * isso o dono retirar um acesso vale no pedido seguinte dessa pessoa, e não
 * daqui a uma hora.
 */
export function SessaoProvider({ children }: { children: ReactNode }) {
  const [aCarregar, setACarregar] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [erroDeAcesso, setErroDeAcesso] = useState<string | null>(null);
  const cache = useQueryClient();

  /** Esquece a sessão e tudo o que foi lido com ela. */
  const esquecer = useCallback(async () => {
    await supabase.auth.signOut();
    setAutenticado(false);
    setPerfil(null);
    cache.clear();
  }, [cache]);

  /** Vai buscar o perfil de quem está autenticado e decide o que mostrar. */
  const carregarPerfil = useCallback(async (): Promise<void> => {
    try {
      const meu = await pedir<Perfil | null>('/me');
      if (!meu) {
        // Autenticado no Auth, mas sem linha de utilizador ou sem acesso. A
        // conta existe; a loja é que não o conhece.
        await esquecer();
        setErroDeAcesso('Esta conta não tem acesso a nenhuma loja. Fale com o dono.');
        return;
      }
      setPerfil(meu);
      setAutenticado(true);
      setErroDeAcesso(null);
    } catch (erro) {
      if (
        erro instanceof ErroDeSessao ||
        (erro instanceof ErroDaApiError && erro.precisaDeIniciarSessao)
      ) {
        await esquecer();
        setErroDeAcesso(erro instanceof ErroDaApiError ? erro.message : null);
        return;
      }
      // A caixa fechada, ou a loja suspensa: a sessão é válida, o que está
      // fechado é a porta. Dizer-lhe para entrar outra vez não ajudava — o
      // que ele precisa é da mensagem.
      setAutenticado(true);
      setErroDeAcesso(mensagemDoErro(erro));
    }
  }, [esquecer]);

  useEffect(() => {
    let ativo = true;

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (!ativo) {
        return;
      }
      if (!data.session) {
        setACarregar(false);
        return;
      }
      await carregarPerfil();
      if (ativo) {
        setACarregar(false);
      }
    })();

    // O Supabase avisa quando o token é renovado e quando a sessão cai — por
    // exemplo porque a renovação falhou, ou porque a pessoa saiu noutro
    // separador. Sem isto, a aplicação ficava a mostrar uma sessão que já não
    // existe até alguém tocar em algo.
    const { data: subscricao } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') {
        setAutenticado(false);
        setPerfil(null);
        cache.clear();
      }
    });

    return () => {
      ativo = false;
      subscricao.subscription.unsubscribe();
    };
  }, [carregarPerfil, cache]);

  const entrar = useCallback(
    async (email: string, password: string) => {
      try {
        await pedir('/auth/login', {
          metodo: 'POST',
          // O único pedido da aplicação que se faz sem sessão: é aqui que ela
          // se ganha.
          semToken: true,
          corpo: { email: email.trim(), password },
        });
      } catch (erro) {
        throw new Error(traduzirErroDeLogin(mensagemDoErro(erro)));
      }
      await carregarPerfil();
    },
    [carregarPerfil],
  );

  const sair = useCallback(async () => {
    await esquecer();
    setErroDeAcesso(null);
  }, [esquecer]);

  const valor = useMemo<Sessao>(
    () => ({ aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair }),
    [aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair],
  );

  return <ContextoDeSessao.Provider value={valor}>{children}</ContextoDeSessao.Provider>;
}
