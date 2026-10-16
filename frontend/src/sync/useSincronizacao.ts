import { useContext } from 'react';
import { ContextoDeSincronizacao, type EstadoDaSincronizacao } from './contexto';

/** Estado da ligação e da fila de envio. */
export function useSincronizacao(): EstadoDaSincronizacao {
  const estado = useContext(ContextoDeSincronizacao);
  if (!estado) {
    throw new Error('useSincronizacao só funciona dentro do SincronizacaoProvider.');
  }
  return estado;
}
