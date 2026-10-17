import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import { novoId } from '../../lib/identificadores';
import type {
  MovimentoDeStock,
  MovimentoParaGravar,
  Produto,
  ProdutoParaGravar,
} from '../../types/dominio';
import { chavesDeProdutos } from './useProdutos';

/** Depois de qualquer escrita, o catálogo e o stock são relidos. */
function useInvalidarCatalogo() {
  const cache = useQueryClient();
  return () => {
    void cache.invalidateQueries({ queryKey: chavesDeProdutos.todos });
    void cache.invalidateQueries({ queryKey: ['stock'] });
    void cache.invalidateQueries({ queryKey: ['relatorios'] });
  };
}

/** Cria um produto novo, ou guarda as alterações de um existente. */
export function useGravarProduto() {
  const invalidar = useInvalidarCatalogo();

  return useMutation({
    mutationFn: ({ id, produto }: { id?: string; produto: ProdutoParaGravar }) =>
      pedir<Produto>(id ? `/products/${id}` : '/products', {
        metodo: id ? 'PUT' : 'POST',
        corpo: produto,
      }),
    onSuccess: invalidar,
  });
}

/** Desativa o produto. Nunca se apaga: o histórico de vendas depende dele. */
export function useDesativarProduto() {
  const invalidar = useInvalidarCatalogo();

  return useMutation({
    mutationFn: (id: string) => pedir<void>(`/products/${id}`, { metodo: 'DELETE' }),
    onSuccess: invalidar,
  });
}

/** Devolve ao balcão um produto desativado. O stock é o que sempre foi. */
export function useReativarProduto() {
  const invalidar = useInvalidarCatalogo();

  return useMutation({
    mutationFn: (id: string) => pedir<Produto>(`/products/${id}/reactivate`, { metodo: 'POST' }),
    onSuccess: invalidar,
  });
}

/**
 * Entrada de mercadoria ou ajuste.
 *
 * O id vem do cliente, por isso reenviar depois de uma falha de rede nunca
 * duplica o movimento.
 */
export function useRegistarMovimento() {
  const invalidar = useInvalidarCatalogo();

  return useMutation({
    mutationFn: (movimento: MovimentoParaGravar) =>
      pedir<MovimentoDeStock>('/stock/movements', { metodo: 'POST', corpo: movimento }),
    onSuccess: invalidar,
  });
}

/** Id de movimento gerado no dispositivo. */
export function novoIdDeMovimento(): string {
  return novoId();
}
