import { useQuery } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { Pagina, Produto } from '../../types/dominio';

export interface FiltrosDeProdutos {
  procura?: string;
  categoriaId?: string | null;
  ativos?: boolean;
  pagina?: number;
  tamanho?: number;
}

/** Chaves da cache, num sítio só, para não haver duas versões da mesma chave. */
export const chavesDeProdutos = {
  todos: ['produtos'] as const,
  lista: (filtros: FiltrosDeProdutos) => ['produtos', 'lista', filtros] as const,
  um: (id: string) => ['produtos', id] as const,
};

/** Catálogo com o stock atual de cada produto. */
export function useProdutos(filtros: FiltrosDeProdutos = {}) {
  const { procura, categoriaId, ativos = true, pagina = 0, tamanho = 50 } = filtros;

  return useQuery({
    queryKey: chavesDeProdutos.lista({ procura, categoriaId, ativos, pagina, tamanho }),
    queryFn: () =>
      pedir<Pagina<Produto>>('/products', {
        parametros: { q: procura, categoriaId, ativos, page: pagina, size: tamanho },
      }),
  });
}
