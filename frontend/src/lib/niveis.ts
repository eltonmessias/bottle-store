import { formatarQuantidade } from './moeda';
import type { NivelDeVenda } from '../types/dominio';

/**
 * Mostrar o stock como ele é contado na loja.
 *
 * O stock vive numa só unidade — a mais pequena que se vende — porque é isso
 * que faz as contas fecharem quando duas pessoas vendem ao mesmo tempo ou sem
 * ligação. Mas ninguém no balcão pensa em "7 embalagens": pensa em "1 caixa e
 * 3 embalagens".
 *
 * Estas funções fazem essa tradução, e só isso: não mexem em nada do que é
 * guardado.
 */

export interface ParteDoStock {
  /** Nome do nível, ou da unidade base no que sobrar. */
  nome: string;
  quantidade: number;
}

/** Arredonda às casas das quantidades, fugindo ao erro das vírgulas flutuantes. */
function arredondar(valor: number, casas = 3): number {
  const fator = 10 ** casas;
  return Math.round(valor * fator) / fator;
}

/**
 * Plural em Português, para os nomes que a loja escreve nos níveis.
 *
 * Trata os casos que aparecem de facto num armazém: embalagem → embalagens,
 * cartão → cartões, barril → barris, caixa → caixas.
 */
export function plural(nome: string, quantidade: number): string {
  if (Math.abs(quantidade) === 1 || nome.trim() === '') {
    return nome;
  }
  const palavra = nome.trim();

  if (/ão$/i.test(palavra)) {
    return palavra.replace(/ão$/i, 'ões');
  }
  if (/m$/i.test(palavra)) {
    return palavra.replace(/m$/i, 'ns');
  }
  if (/[rzs]$/i.test(palavra)) {
    return /s$/i.test(palavra) ? palavra : `${palavra}es`;
  }
  if (/l$/i.test(palavra)) {
    return palavra.replace(/il$/i, 'is').replace(/([^i])l$/i, '$1is');
  }
  return `${palavra}s`;
}

/**
 * Reparte uma quantidade em unidades base pelos níveis do produto, do maior
 * para o menor.
 *
 * Com níveis de 4 e de 1, 7 dá uma caixa e três embalagens. O que não encher
 * nenhum nível fica no resto, em unidades base — é o que acontece quando os
 * fatores não são múltiplos uns dos outros (ex.: um nível de 6 e outro de 4).
 */
export function decompor(
  unidadesBase: number,
  niveis: Pick<NivelDeVenda, 'nome' | 'fatorBase'>[],
): { partes: ParteDoStock[]; resto: number } {
  const sinal = unidadesBase < 0 ? -1 : 1;
  let resto = arredondar(Math.abs(unidadesBase));

  const ordenados = [...niveis]
    .filter((nivel) => nivel.fatorBase > 0)
    .sort((a, b) => b.fatorBase - a.fatorBase);

  const partes: ParteDoStock[] = [];
  for (const nivel of ordenados) {
    const quantos = Math.floor(arredondar(resto / nivel.fatorBase, 6));
    if (quantos >= 1) {
      partes.push({ nome: nivel.nome, quantidade: quantos * sinal });
      resto = arredondar(resto - quantos * nivel.fatorBase);
    }
  }

  return { partes, resto: resto * sinal };
}

/** Junta as partes numa frase: "1 caixa, 2 embalagens e 3 garrafas". */
function juntar(pedacos: string[]): string {
  if (pedacos.length <= 1) {
    return pedacos[0] ?? '';
  }
  return `${pedacos.slice(0, -1).join(', ')} e ${pedacos[pedacos.length - 1]}`;
}

/**
 * O stock por extenso, como se diz na loja.
 *
 * `formatarPorNiveis(7, produto)` dá "1 caixa e 3 embalagens". Sem nada em
 * stock, dá "0 embalagens" — nunca uma frase vazia.
 */
export function formatarPorNiveis(
  unidadesBase: number,
  produto: { unidadeBase: string; niveis: Pick<NivelDeVenda, 'nome' | 'fatorBase'>[] },
): string {
  const { partes, resto } = decompor(unidadesBase, produto.niveis);

  const pedacos = partes
    // O nível que vale uma unidade base já diz o mesmo que o resto.
    .map(
      (parte) =>
        `${formatarQuantidade(parte.quantidade)} ${plural(parte.nome, parte.quantidade).toLowerCase()}`,
    );

  if (resto !== 0) {
    pedacos.push(
      `${formatarQuantidade(resto)} ${plural(produto.unidadeBase, resto).toLowerCase()}`,
    );
  }

  if (pedacos.length === 0) {
    return `0 ${plural(produto.unidadeBase, 0).toLowerCase()}`;
  }
  return juntar(pedacos);
}

/**
 * Forma curta para onde não cabe a frase: "1 cx + 3 emb".
 *
 * Usa as três primeiras letras do nome do nível, que é o que o pessoal do
 * balcão já escreve nos cadernos.
 */
export function abreviarPorNiveis(
  unidadesBase: number,
  produto: { unidadeBase: string; niveis: Pick<NivelDeVenda, 'nome' | 'fatorBase'>[] },
): string {
  const { partes, resto } = decompor(unidadesBase, produto.niveis);
  const pedacos = partes.map(
    (parte) => `${formatarQuantidade(parte.quantidade)} ${parte.nome.slice(0, 3).toLowerCase()}`,
  );

  if (resto !== 0) {
    pedacos.push(`${formatarQuantidade(resto)} ${produto.unidadeBase.slice(0, 3).toLowerCase()}`);
  }
  if (pedacos.length === 0) {
    return `0 ${produto.unidadeBase.slice(0, 3).toLowerCase()}`;
  }
  return pedacos.join(' + ');
}
