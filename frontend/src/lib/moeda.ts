/**
 * Metical: o único sítio onde se formata dinheiro.
 *
 * O formato é "1 234,50 MT" — milhares separados por espaço, decimais por
 * vírgula. Não se usa `Intl.NumberFormat` com a moeda MZN porque o símbolo que
 * cada ambiente devolve varia ("MTn", "MZN"), e o que o negócio usa é "MT".
 */

const CASAS_DECIMAIS = 2;

/** Separador de milhares: espaço fino que não quebra linha. */
const SEPARADOR_DE_MILHARES = ' ';

/** Agrupa a parte inteira de três em três algarismos. */
function agrupar(inteiro: string): string {
  return inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, SEPARADOR_DE_MILHARES);
}

/**
 * Formata um valor em Meticais: `formatMT(1234.5)` dá `"1 234,50 MT"`.
 *
 * Aceita número ou texto (a API devolve `numeric` como número em JSON, mas um
 * campo de formulário chega como texto). Um valor que não seja número dá
 * `"0,00 MT"`, para nunca aparecer "NaN" ao balcão.
 */
export function formatMT(valor: number | string | null | undefined): string {
  return `${formatarNumero(valor, CASAS_DECIMAIS)} MT`;
}

/**
 * Formata uma quantidade, sem moeda e sem zeros decimais inúteis:
 * `3` dá `"3"`, `1.5` dá `"1,5"`, `200` dá `"200"`.
 */
export function formatarQuantidade(valor: number | string | null | undefined): string {
  const numero = paraNumero(valor);
  const casas = Number.isInteger(numero) ? 0 : 3;
  const texto = formatarNumero(numero, casas);

  // Tira zeros à direita: "1,500" -> "1,5".
  return casas === 0 ? texto : texto.replace(/0+$/, '').replace(/,$/, '');
}

function formatarNumero(valor: number | string | null | undefined, casas: number): string {
  const numero = paraNumero(valor);
  const negativo = numero < 0;

  const [inteiro, decimais] = Math.abs(numero).toFixed(casas).split('.');
  const comMilhares = agrupar(inteiro ?? '0');
  const corpo = decimais ? `${comMilhares},${decimais}` : comMilhares;

  return negativo ? `−${corpo}` : corpo;
}

/** Lê um número de forma tolerante; o que não for número vale zero. */
export function paraNumero(valor: number | string | null | undefined): number {
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? valor : 0;
  }
  if (typeof valor === 'string' && valor.trim() !== '') {
    // Aceita o que o utilizador escreve: "1 234,50" ou "1234.50".
    const limpo = valor.replace(/[\s  ]/g, '').replace(',', '.');
    const numero = Number(limpo);
    return Number.isFinite(numero) ? numero : 0;
  }
  return 0;
}

/**
 * Valor curto, para eixos de gráficos onde não cabe o número todo:
 * 48 250 dá "48 k", 1 200 000 dá "1,2 M". Só para rótulos — as contas e os
 * totais usam sempre `formatMT`.
 */
export function formatarCompacto(valor: number): string {
  const numero = paraNumero(valor);
  const absoluto = Math.abs(numero);

  if (absoluto >= 1_000_000) {
    return `${formatarNumero(numero / 1_000_000, 1).replace(/,0$/, '')} M`;
  }
  if (absoluto >= 1_000) {
    return `${formatarNumero(numero / 1_000, 0)} k`;
  }
  return formatarNumero(numero, 0);
}
