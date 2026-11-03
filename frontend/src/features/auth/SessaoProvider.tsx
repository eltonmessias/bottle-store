import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ErroDaApiError, ErroDeSessao, mensagemDoErro, pedir } from '../../lib/api';
import { apagarSessao, guardarSessao, temSessao } from '../../lib/sessao';
import type { Perfil } from '../../types/dominio';
import { ContextoDeSessao, type Sessao } from './contexto';
import { traduzirErroDeLogin } from './traducaoDeErros';

/** O que o backend devolve ao entrar. */
interface EntradaResposta {
  token: string;
  expiraEm: string;
  perfil: Perfil;
}

/**
 * Guarda quem está autenticado.
 *
 * O token é emitido pelo backend da loja e vive no dispositivo. Já não há
 * Supabase nenhum pelo meio: entrar é um POST à nossa API, e nada disto precisa
 * de internet para além da própria loja.
 *
 * O papel continua a vir do backend e não do token — é lido da tabela a cada
 * pedido, por isso o dono mudar um papel vale no pedido seguinte.
 */
export function SessaoProvider({ children }: { children: ReactNode }) {
  const [aCarregar, setACarregar] = useState(true);
  const [autenticado, setAutenticado] = useState(false);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [erroDeAcesso, setErroDeAcesso] = useState<string | null>(null);
  const cache = useQueryClient();

  /** Esquece a sessão e tudo o que foi lido com ela. */
  const esquecer = useCallback(() => {
    apagarSessao();
    setAutenticado(false);
    setPerfil(null);
    cache.clear();
  }, [cache]);

  useEffect(() => {
    let ativo = true;

    // Pode já haver sessão guardada no dispositivo de um turno anterior.
    void (async () => {
      if (!temSessao()) {
        if (ativo) {
          setACarregar(false);
        }
        return;
      }

      try {
        const meu = await pedir<Perfil>('/me');
        if (!ativo) {
          return;
        }
        setPerfil(meu);
        setAutenticado(true);
        setErroDeAcesso(null);
      } catch (erro) {
        if (!ativo) {
          return;
        }
        // 401 com um token que ainda não expirou quer dizer que o perfil
        // deixou de valer — o dono retirou o acesso, ou a chave do servidor
        // mudou. Em qualquer dos casos, a sessão guardada não serve.
        if (erro instanceof ErroDeSessao
            || (erro instanceof ErroDaApiError && erro.precisaDeIniciarSessao)) {
          esquecer();
          setErroDeAcesso(erro instanceof ErroDaApiError ? erro.message : null);
        } else {
          // A caixa fechada, ou a loja suspensa: a sessão é válida, o que
          // está fechado é a porta. Dizer-lhe para entrar outra vez não
          // ajudava — o que ele precisa é da mensagem.
          setAutenticado(true);
          setErroDeAcesso(mensagemDoErro(erro));
        }
      } finally {
        if (ativo) {
          setACarregar(false);
        }
      }
    })();

    return () => {
      ativo = false;
    };
  }, [esquecer]);

  const entrar = useCallback(async (email: string, password: string) => {
    let resposta: EntradaResposta;
    try {
      resposta = await pedir<EntradaResposta>('/auth/login', {
        metodo: 'POST',
        // O único pedido da aplicação que se faz sem token: é aqui que ele
        // se ganha.
        semToken: true,
        corpo: { email: email.trim(), password },
      });
    } catch (erro) {
      throw new Error(traduzirErroDeLogin(mensagemDoErro(erro)));
    }

    guardarSessao(resposta.token, resposta.expiraEm);
    setPerfil(resposta.perfil);
    setAutenticado(true);
    setErroDeAcesso(null);
  }, []);

  /**
   * Sair é apagar o token daqui.
   *
   * Não há nada a avisar o servidor: o token é apátrida e expira por si. Quem
   * quer fechar a porta a alguém retira-lhe o acesso em Utilizadores, e isso
   * vale no pedido seguinte dessa pessoa.
   */
  const sair = useCallback(async () => {
    esquecer();
    setErroDeAcesso(null);
  }, [esquecer]);

  const valor = useMemo<Sessao>(
    () => ({ aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair }),
    [aCarregar, autenticado, perfil, erroDeAcesso, entrar, sair],
  );

  return <ContextoDeSessao.Provider value={valor}>{children}</ContextoDeSessao.Provider>;
}
