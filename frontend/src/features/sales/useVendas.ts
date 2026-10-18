import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { EstadoVenda, Pagina, ResumoDeVendas, Venda } from '../../types/dominio';
import { chavesDeProdutos } from '../products/useProdutos';

export interface FiltrosDeVendas {
  de: string;
  ate: string;
  estado?: EstadoVenda | null;
  pagina?: number;
  tamanho?: number;
}

export const chavesDeVendas = {
  todas: ['vendas'] as const,
  lista: (filtros: FiltrosDeVendas) => ['vendas', 'lista', filtros] as const,
};

/** Vendas de um intervalo de dias, da mais recente para a mais antiga. */
export function useVendas(filtros: FiltrosDeVendas) {
  const { de, ate, estado = null, pagina = 0, tamanho = 50 } = filtros;

  return useQuery({
    queryKey: chavesDeVendas.lista({ de, ate, estado, pagina, tamanho }),
    queryFn: () =>
      pedir<Pagina<Venda>>('/sales', {
        parametros: { de, ate, estado, page: pagina, size: tamanho },
      }),
  });
}

/**
 * Cancela uma venda. Só o dono pode.
 *
 * O backend repõe o stock com movimentos de devolução e mantém a venda no
 * histórico — por isso o catálogo e os relatórios são relidos a seguir.
 */
export function useCancelarVenda() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => pedir<Venda>(`/sales/${id}/cancel`, { metodo: 'POST' }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: chavesDeVendas.todas });
      void cache.invalidateQueries({ queryKey: chavesDeProdutos.todos });
      void cache.invalidateQueries({ queryKey: ['stock'] });
      void cache.invalidateQueries({ queryKey: ['relatorios'] });
    },
  });
}

/**
 * Os números do período inteiro.
 *
 * O ecrã somava o que tinha à mão — as vinte vendas da página — e um
 * total que muda ao carregar em "Seguinte" não serve para fechar a caixa
 * ao fim do dia.
 */
export function useResumoDeVendas(periodo: { de: string; ate: string }) {
  return useQuery({
    queryKey: ['vendas', 'resumo', periodo],
    queryFn: () =>
      pedir<ResumoDeVendas>('/sales/summary', {
        parametros: { de: periodo.de, ate: periodo.ate },
      }),
  });
}
