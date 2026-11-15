/**
 * Datas, sempre no fuso do negócio.
 *
 * O ponto destas funções é nunca lançarem. `Intl.DateTimeFormat.format` atira
 * `Invalid time value` quando a data não presta — e, num componente, isso
 * desmonta a árvore toda do React e deixa o ecrã em branco. Um recibo com a
 * data por saber continua a ser um recibo útil.
 */

const FUSO = 'Africa/Maputo';

const DATA_E_HORA = new Intl.DateTimeFormat('pt-PT', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: FUSO,
});

const SO_DATA = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'short', timeZone: FUSO });

const SO_HORA = new Intl.DateTimeFormat('pt-PT', { timeStyle: 'short', timeZone: FUSO });

/** O que se mostra quando a data não dá para ler. */
const SEM_DATA = '—';

function paraData(valor: string | number | Date | null | undefined): Date | null {
  if (valor === null || valor === undefined || valor === '') {
    return null;
  }
  const data = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function formatarDataHora(valor: string | number | Date | null | undefined): string {
  const data = paraData(valor);
  return data ? DATA_E_HORA.format(data) : SEM_DATA;
}

/** Só a hora: para a caixa, em que o dia é sempre hoje. */
export function formatarHora(valor: string | number | Date | null | undefined): string {
  const data = paraData(valor);
  return data ? SO_HORA.format(data) : SEM_DATA;
}

export function formatarData(valor: string | number | Date | null | undefined): string {
  const data = paraData(valor);
  return data ? SO_DATA.format(data) : SEM_DATA;
}

/**
 * Formata um dia que vem como `aaaa-mm-dd` (os relatórios já vêm no fuso do
 * negócio, por isso não se converte outra vez).
 *
 * Só serve para isso. Dar-lhe um instante — `2026-07-18T14:30:00Z` — devolve
 * um travessão, porque `'18T14:30:00Z'` não é número nenhum. Três ecrãs
 * faziam isso e mostravam "—" em todas as linhas: os clientes não tinham data
 * desde quando o eram, e o fiado não dizia de quando era a dívida. Para um
 * instante é o `formatarData`, que converte para o fuso da loja — e aqui essa
 * conversão não se pode fazer, senão o dia do relatório mudava.
 */
export function formatarDia(dia: string | null | undefined): string {
  if (!dia) {
    return SEM_DATA;
  }
  const [ano, mes, data] = dia.split('-').map(Number);
  if (!ano || !mes || !data) {
    return SEM_DATA;
  }
  return SO_DATA.format(new Date(ano, mes - 1, data));
}

/** Data de hoje no fuso do negócio, em formato ISO (aaaa-mm-dd). */
export function hoje(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: FUSO });
}

/** Data de há N dias, para os atalhos de intervalo. */
export function haDias(dias: number): string {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return data.toLocaleDateString('sv-SE', { timeZone: FUSO });
}
