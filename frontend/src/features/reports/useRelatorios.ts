import { useQuery } from '@tanstack/react-query';
import { descarregar, pedir } from '../../lib/api';
import type {
  ProdutoMaisVendido,
  RelatorioCompleto,
  RelatorioDiario,
  ValorDoStock,
} from '../../types/dominio';

/** Intervalo de dias pedido ao relatório. */
export interface Intervalo {
  de: string;
  ate: string;
}

export function useRelatorioDiario({ de, ate }: Intervalo) {
  return useQuery({
    queryKey: ['relatorios', 'diario', de, ate],
    queryFn: () => pedir<RelatorioDiario>('/reports/daily', { parametros: { de, ate } }),
  });
}

/**
 * Tudo o que o período deu, numa chamada.
 *
 * São sete cortes do mesmo intervalo, e o telemóvel da loja nem sempre tem
 * rede: sete pedidos seriam sete oportunidades de falhar a meio e deixar o
 * ecrã meio desenhado.
 */
export function useRelatorioCompleto({ de, ate }: Intervalo) {
  return useQuery({
    queryKey: ['relatorios', 'completo', de, ate],
    queryFn: () => pedir<RelatorioCompleto>('/reports/full', { parametros: { de, ate } }),
  });
}

export function useMaisVendidos({ de, ate }: Intervalo, limite = 10) {
  return useQuery({
    queryKey: ['relatorios', 'mais-vendidos', de, ate, limite],
    queryFn: () =>
      pedir<ProdutoMaisVendido[]>('/reports/top-products', {
        parametros: { de, ate, limite },
      }),
  });
}

export function useValorDoStock() {
  return useQuery({
    queryKey: ['relatorios', 'valor-do-stock'],
    queryFn: () => pedir<ValorDoStock>('/reports/stock-value', { parametros: { size: 100 } }),
  });
}

/** Descarrega o CSV das vendas do intervalo. */
export function exportarCsv({ de, ate }: Intervalo): Promise<void> {
  return descarregar('/reports/export.csv', `vendas-${de}.csv`, { de, ate });
}
