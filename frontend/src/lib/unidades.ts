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
 * Unidades base — a coisa mais pequena que se vende de um produto.
 *
 * Em minúsculas, porque aparecem no meio de frases: "80 unidades",
 * "1 caixa e 3 embalagens".
 */
export const UNIDADES_BASE: Unidade[] = [
  { valor: 'unidade', nome: 'Unidade — uma peça solta' },
  { valor: 'garrafa', nome: 'Garrafa' },
  { valor: 'lata', nome: 'Lata' },
  { valor: 'embalagem', nome: 'Embalagem — o pack' },
  { valor: 'maço', nome: 'Maço' },
  { valor: 'pacote', nome: 'Pacote' },
  { valor: 'saco', nome: 'Saco' },
  { valor: 'copo', nome: 'Copo' },
  { valor: 'dose', nome: 'Dose' },
  { valor: 'litro', nome: 'Litro' },
];

/**
 * Nomes de nível sugeridos — as formas como a mercadoria vem embalada.
 *
 * Com inicial maiúscula, porque aparecem como etiqueta de um botão no balcão.
 */
export const NOMES_DE_NIVEL: string[] = [
  'Caixa',
  'Grade',
  'Embalagem',
  'Pack',
  'Maço',
  'Pacote',
  'Saco',
  'Garrafa',
  'Lata',
  'Unidade',
  'Barril',
  'Dose',
];

/** A unidade está na lista, ou é uma escrita pela loja? */
export function unidadeConhecida(valor: string): boolean {
  return UNIDADES_BASE.some((unidade) => unidade.valor === valor.trim().toLowerCase());
}
