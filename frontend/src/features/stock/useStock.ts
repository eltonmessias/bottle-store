import { useQuery } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { LinhaDeStock, MovimentoDeStock, Pagina } from '../../types/dominio';

export interface FiltrosDeStock {
  procura?: string;
  abaixoDoMinimo?: boolean;
  ativos?: boolean;
}

export const chavesDeStock = {
  todo: ['stock'] as const,
  lista: (filtros: FiltrosDeStock) => ['stock', 'lista', filtros] as const,
  movimentos: (produtoId: string) => ['stock', 'movimentos', produtoId] as const,
};

/** Stock por produto, com o alerta de mínimo que o backend já calcula. */
export function useStock(filtros: FiltrosDeStock = {}) {
  const { procura, abaixoDoMinimo = false, ativos = true } = filtros;

  return useQuery({
    queryKey: chavesDeStock.lista({ procura, abaixoDoMinimo, ativos }),
    queryFn: () =>
      pedir<Pagina<LinhaDeStock>>('/stock', {
        parametros: { q: procura, abaixoDoMinimo, ativos, size: 100 },
      }),
  });
}

/** Movimentos de um produto: o ledger de onde o stock sai. */
export function useMovimentos(produtoId: string | null) {
  return useQuery({
    queryKey: chavesDeStock.movimentos(produtoId ?? ''),
    queryFn: () =>
      pedir<Pagina<MovimentoDeStock>>(`/stock/movements/${produtoId}`, {
        parametros: { size: 50 },
      }),
    enabled: Boolean(produtoId),
  });
}
