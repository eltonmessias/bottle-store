import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { SessaoDeCaixa, TurnoDeCaixa } from '../../types/dominio';

const CHAVE = ['caixa'] as const;

/**
 * Como está a caixa.
 *
 * Qualquer pessoa da loja pode perguntar; abrir e fechar é que é do dono. O
 * caixa precisa da resposta porque é ela que lhe abre a porta da aplicação
 * — ver `PortaDoCaixa`.
 */
export function useCaixa() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: () => pedir<SessaoDeCaixa>('/cash-session'),
    // A caixa expira com a passagem do tempo, sem ninguém mexer em nada: ao
    // contrário de tudo o resto nesta aplicação, fica velha sozinha. Daí
    // perguntar outra vez de minuto a minuto, para o ecrã do dono não lhe
    // mostrar "aberta" meia hora depois de ela ter fechado.
    refetchInterval: 60_000,
    staleTime: 0,
  });
}

export function useAbrirCaixa() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ nota, fundo }: { nota?: string; fundo: number }) =>
      pedir<SessaoDeCaixa>('/cash-session', { metodo: 'POST', parametros: { nota, fundo } }),
    onSuccess: (sessao) => cache.setQueryData(CHAVE, sessao),
  });
}

/** Dá mais umas horas à caixa — mesmo depois de ela ter expirado. */
export function useEsticarCaixa() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: (horas: number) =>
      pedir<SessaoDeCaixa>('/cash-session/extend', { metodo: 'POST', parametros: { horas } }),
    onSuccess: (sessao) => cache.setQueryData(CHAVE, sessao),
  });
}

export function useFecharCaixa() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ nota, contado }: { nota?: string; contado: number | null }) =>
      pedir<SessaoDeCaixa>('/cash-session/close', {
        metodo: 'POST',
        parametros: { nota, contado },
      }),
    onSuccess: (sessao) => cache.setQueryData(CHAVE, sessao),
  });
}

/**
 * Os turnos já passados, com o acerto de cada um.
 *
 * Só se pede quando o dono abre o histórico: é a única parte deste ecrã que
 * ele não precisa de ver para saber se pode vender.
 */
export function useHistoricoDeCaixa(ativo: boolean) {
  return useQuery({
    queryKey: ['caixa', 'historico'],
    queryFn: () => pedir<TurnoDeCaixa[]>('/cash-session/history', { parametros: { limite: 30 } }),
    enabled: ativo,
  });
}
