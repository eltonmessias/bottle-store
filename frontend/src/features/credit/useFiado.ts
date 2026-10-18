import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import { novoId } from '../../lib/identificadores';
import type {
  DividaDoCliente,
  FormaDeRecebimento,
  Recebimento,
  VendaFiada,
} from '../../types/dominio';

const CHAVE = ['fiado'] as const;

/** Quem deve e quanto, do maior para o menor. */
export function useDividas() {
  return useQuery({
    queryKey: [...CHAVE, 'dividas'],
    queryFn: () => pedir<DividaDoCliente[]>('/credit/debts'),
  });
}

/** O que um cliente deve, venda a venda. */
export function useDividaDoCliente(clienteId: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'cliente', clienteId],
    queryFn: () => pedir<VendaFiada[]>(`/credit/customers/${clienteId}`),
    enabled: clienteId !== null,
  });
}

/**
 * Regista dinheiro recebido de uma venda fiada.
 *
 * O id vem do dispositivo: reenviar depois de uma falha de rede não cobra
 * duas vezes.
 */
export function useReceber() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (recebimento: {
      vendaId: string;
      valor: number;
      formaPagamento: FormaDeRecebimento;
      nota?: string;
    }) =>
      pedir<Recebimento>('/credit/payments', {
        metodo: 'POST',
        corpo: { id: novoId(), ...recebimento },
      }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
      // O dinheiro entrou hoje: os relatórios e as vendas mudam com isto.
      void cache.invalidateQueries({ queryKey: ['relatorios'] });
      void cache.invalidateQueries({ queryKey: ['vendas'] });
    },
  });
}
