import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { Categoria, Pagina } from '../../types/dominio';

const CHAVE = ['categorias'] as const;

export function useCategorias() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: () => pedir<Pagina<Categoria>>('/categories', { parametros: { size: 100 } }),
  });
}

/** Criar categoria é do dono. */
export function useCriarCategoria() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (nome: string) =>
      pedir<Categoria>('/categories', { metodo: 'POST', corpo: { nome } }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: CHAVE });
    },
  });
}
