import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import type { Cliente, ClienteParaGravar, Pagina } from '../../types/dominio';

const CHAVE = ['clientes'] as const;

export interface FiltrosDeClientes {
  procura?: string;
  ativos?: boolean;
}

/** Quem compra na loja, por ordem de nome. */
export function useClientes({ procura, ativos = true }: FiltrosDeClientes = {}) {
  return useQuery({
    queryKey: [...CHAVE, { procura, ativos }],
    queryFn: () =>
      pedir<Pagina<Cliente>>('/customers', {
        parametros: { q: procura, ativos, size: 100 },
      }),
  });
}

function useInvalidar() {
  const cache = useQueryClient();
  return () => {
    void cache.invalidateQueries({ queryKey: CHAVE });
  };
}

/** Cria ou edita, conforme venha id. */
export function useGravarCliente() {
  const invalidar = useInvalidar();

  return useMutation({
    mutationFn: ({ id, ...cliente }: ClienteParaGravar & { id?: string }) =>
      id
        ? pedir<Cliente>(`/customers/${id}`, { metodo: 'PUT', corpo: cliente })
        : pedir<Cliente>('/customers', { metodo: 'POST', corpo: cliente }),
    onSuccess: invalidar,
  });
}

/** Tira o cliente da lista. Nunca apaga: as vendas dele continuam de pé. */
export function useDesativarCliente() {
  const invalidar = useInvalidar();

  return useMutation({
    mutationFn: (id: string) => pedir<Cliente>(`/customers/${id}`, { metodo: 'DELETE' }),
    onSuccess: invalidar,
  });
}

export function useReativarCliente() {
  const invalidar = useInvalidar();

  return useMutation({
    mutationFn: (id: string) => pedir<Cliente>(`/customers/${id}/reactivate`, { metodo: 'POST' }),
    onSuccess: invalidar,
  });
}
