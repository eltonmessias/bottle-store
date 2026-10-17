import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pedir } from '../../lib/api';
import { novoId } from '../../lib/identificadores';
import type { Venda, VendaParaGravar } from '../../types/dominio';
import { chavesDeProdutos } from '../products/useProdutos';

/**
 * Regista a venda na API.
 *
 * O `id` vem do cliente: se a resposta se perder e a venda for reenviada, o
 * backend devolve a que já existe em vez de duplicar.
 *
 * Depois de gravar, o catálogo é invalidado — o stock mudou.
 */
export function useRegistarVenda() {
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (pedido: VendaParaGravar) =>
      pedir<Venda>('/sales', { metodo: 'POST', corpo: pedido }),
    onSuccess: () => {
      void cache.invalidateQueries({ queryKey: chavesDeProdutos.todos });
      void cache.invalidateQueries({ queryKey: ['stock'] });
      void cache.invalidateQueries({ queryKey: ['vendas'] });
    },
  });
}

/** Id de venda gerado no dispositivo. */
export function novoIdDeVenda(): string {
  return novoId();
}
