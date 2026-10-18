/**
 * O vocabulário de unidades da loja.
 *
 * Escrever a unidade à mão em cada produto acaba sempre igual: "garrafa",
 * "Garrafas" e "grf" a conviverem no mesmo catálogo, e os relatórios a
 * tratá-las como coisas diferentes. A lista resolve isso sem fechar a porta a
 * quem vende algo fora dela.
 */

export interface Unidade {
  valor: string;
  nome: string;
}

/**
 * O tamanho que a palavra costuma ter: 1 é a peça solta, 2 é a embalagem que
 * leva peças, 3 é o volume que leva embalagens.
 *
 * Não é uma regra do negócio — uma loja pode vender o que quiser como quiser.
 * Serve só para reparar em contas trocadas: uma Caixa que vale menos do que
 * uma Unidade entrou com os valores ao contrário, e isso faz o stock contar
 * para o lado errado sem ninguém dar por ela.
 */
export type Grandeza = 1 | 2 | 3;

/**
 * Uma só lista para as duas pontas.
 *
 * Havia aqui duas listas separadas, como se "caixa" fosse sempre uma forma de
 * embalar e nunca pudesse ser a coisa mais pequena que se vende. Mas uma loja
 * que só vende caixas inteiras tem a caixa como unidade base — e essa loja
 * não encontrava a palavra na lista. Qualquer embalagem pode ser o nível, e
 * qualquer uma pode ser o fundo da contagem; o que muda é o papel, não a
 * palavra.
 *
 * A ordem é a do balcão: primeiro o que mais vezes é a peça solta, depois o
 * que mais vezes é a embalagem grande.
 */
const VOCABULARIO: { nome: string; explicacao?: string; grandeza: Grandeza }[] = [
  { nome: 'Unidade', explicacao: 'uma peça solta', grandeza: 1 },
  { nome: 'Garrafa', grandeza: 1 },
  { nome: 'Lata', grandeza: 1 },
  { nome: 'Copo', grandeza: 1 },
  { nome: 'Dose', grandeza: 1 },
  { nome: 'Litro', grandeza: 1 },
  { nome: 'Maço', grandeza: 1 },
  { nome: 'Embalagem', explicacao: 'o pack', grandeza: 2 },
  { nome: 'Pack', grandeza: 2 },
  { nome: 'Pacote', grandeza: 2 },
  { nome: 'Saco', grandeza: 2 },
  { nome: 'Caixa', grandeza: 3 },
  { nome: 'Grade', grandeza: 3 },
  { nome: 'Fardo', grandeza: 3 },
  { nome: 'Cartão', grandeza: 3 },
  { nome: 'Barril', grandeza: 3 },
];

/**
 * Unidades base — a coisa mais pequena que se vende de um produto.
 *
 * Em minúsculas, porque aparecem no meio de frases: "80 unidades",
 * "1 caixa e 3 embalagens".
 */
export const UNIDADES_BASE: Unidade[] = VOCABULARIO.map(({ nome, explicacao }) => ({
  valor: nome.toLowerCase(),
  nome: explicacao ? `${nome} — ${explicacao}` : nome,
}));

/**
 * Nomes de nível — as formas como a mercadoria se vende.
 *
 * Com inicial maiúscula, porque aparecem como etiqueta de um botão no balcão.
 */
export const NOMES_DE_NIVEL: Unidade[] = VOCABULARIO.map(({ nome }) => ({
  valor: nome,
  nome,
}));

/** O tamanho habitual desta palavra, ou `null` se não for do vocabulário. */
export function grandezaDe(nome: string): Grandeza | null {
  const procurado = nome.trim().toLowerCase();
  return VOCABULARIO.find((entrada) => entrada.nome.toLowerCase() === procurado)?.grandeza ?? null;
}

/**
 * Níveis em que o nome e a conta se contradizem.
 *
 * Devolve as frases a mostrar; vazio quando está tudo de pé. Nunca impede de
 * gravar: a loja é que sabe o que vende.
 */
export function niveisQueNaoBatemCerto(niveis: { nome: string; fatorBase: number }[]): string[] {
  const avisos: string[] = [];

  for (const maior of niveis) {
    for (const menor of niveis) {
      const grandeMaior = grandezaDe(maior.nome);
      const grandeMenor = grandezaDe(menor.nome);
      if (grandeMaior === null || grandeMenor === null || grandeMaior <= grandeMenor) {
        continue;
      }
      if (maior.fatorBase > 0 && menor.fatorBase > 0 && maior.fatorBase < menor.fatorBase) {
        avisos.push(
          `${maior.nome} vale menos do que ${menor.nome}. Costuma ser ao contrário — confirme as contas.`,
        );
      }
    }
  }
  return avisos;
}
