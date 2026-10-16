import { useContext } from 'react';
import { ContextoDeSessao, type Sessao } from './contexto';

/** Sessão atual: quem está autenticado e com que papel. */
export function useSessao(): Sessao {
  const sessao = useContext(ContextoDeSessao);
  if (!sessao) {
    throw new Error('useSessao só funciona dentro do SessaoProvider.');
  }
  return sessao;
}

/** Atalho para esconder o que o papel não permite. */
export function useEDono(): boolean {
  return useSessao().perfil?.dono ?? false;
}
