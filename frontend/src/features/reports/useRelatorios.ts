import { useQuery } from '@tanstack/react-query';
import { descarregar, pedir } from '../../lib/api';
import type { ProdutoMaisVendido, RelatorioDiario, ValorDoStock } from '../../types/dominio';

/** Intervalo de dias pedido ao relatório. */
export interface Intervalo {
  de: string;
  ate: string;
}

/** Data de hoje no fuso do negócio, em formato ISO (aaaa-mm-dd). */
export function hoje(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Maputo' });
}

/** Data de há N dias, para os atalhos "últimos 7 dias". */
export function haDias(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return data.toLocaleDateString('sv-SE', { timeZone: 'Africa/Maputo' });
}

export function useRelatorioDiario({ de, ate }: Intervalo) {
  return useQuery({
    queryKey: ['relatorios', 'diario', de, ate],
    queryFn: () => pedir<RelatorioDiario>('/reports/daily', { parametros: { de, ate } }),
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
