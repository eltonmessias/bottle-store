import { useContext } from 'react';
import { ContextoDeSessao, type Sessao } from './contexto';
import { pode, type Permissao } from './permissoes';

/** Sessão atual: quem está autenticado e com que papel. */
export function useSessao(): Sessao {
  const sessao = useContext(ContextoDeSessao);
  if (!sessao) {
    throw new Error('useSessao só funciona dentro do SessaoProvider.');
  }
  return sessao;
}

/**
 * Quem está a usar pode fazer isto?
 *
 * Serve para não mostrar botões que vão ser recusados. Quem decide é sempre
 * o backend, que verifica o papel a cada pedido.
 */
export function usePode(permissao: Permissao): boolean {
  return pode(useSessao().perfil?.papel, permissao);
}
