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
const VOCABULARIO: { nome: string; explicacao?: string }[] = [
  { nome: 'Unidade', explicacao: 'uma peça solta' },
  { nome: 'Garrafa' },
  { nome: 'Lata' },
  { nome: 'Embalagem', explicacao: 'o pack' },
  { nome: 'Pack' },
  { nome: 'Maço' },
  { nome: 'Pacote' },
  { nome: 'Saco' },
  { nome: 'Caixa' },
  { nome: 'Grade' },
  { nome: 'Fardo' },
  { nome: 'Cartão' },
  { nome: 'Barril' },
  { nome: 'Copo' },
  { nome: 'Dose' },
  { nome: 'Litro' },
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
