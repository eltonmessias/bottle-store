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
type Genero = 'f' | 'm';

const VOCABULARIO: {
  nome: string;
  explicacao?: string;
  grandeza: Grandeza;
  genero: Genero;
}[] = [
  { nome: 'Unidade', explicacao: 'uma peça solta', grandeza: 1, genero: 'f' },
  { nome: 'Garrafa', grandeza: 1, genero: 'f' },
  { nome: 'Lata', grandeza: 1, genero: 'f' },
  { nome: 'Copo', grandeza: 1, genero: 'm' },
  { nome: 'Dose', grandeza: 1, genero: 'f' },
  { nome: 'Litro', grandeza: 1, genero: 'm' },
  { nome: 'Maço', grandeza: 1, genero: 'm' },
  { nome: 'Embalagem', explicacao: 'o pack', grandeza: 2, genero: 'f' },
  { nome: 'Pack', grandeza: 2, genero: 'm' },
  { nome: 'Pacote', grandeza: 2, genero: 'm' },
  { nome: 'Saco', grandeza: 2, genero: 'm' },
  { nome: 'Caixa', grandeza: 3, genero: 'f' },
  { nome: 'Grade', grandeza: 3, genero: 'f' },
  { nome: 'Fardo', grandeza: 3, genero: 'm' },
  { nome: 'Cartão', grandeza: 3, genero: 'm' },
  { nome: 'Barril', grandeza: 3, genero: 'm' },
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

/**
 * O plural de uma unidade.
 *
 * Serve para o formulário poder perguntar "Quantas garrafas leva" em vez de
 * "Vale (unidades base)" — a pergunta concreta, com a palavra que a pessoa
 * escolheu. Era aí que o formulário não se explicava: ninguém sabe o que é
 * uma unidade base antes de alguém lho dizer, mas todos sabem quantas
 * garrafas leva uma caixa.
 *
 * As regras cobrem o vocabulário desta aplicação, e só esse. Não é um
 * pluralizador de Português — é uma tabela com três excepções.
 */
export function plural(unidade: string): string {
  const palavra = unidade.trim();
  if (!palavra) {
    return palavra;
  }
  const minuscula = palavra.toLowerCase();

  // Cartão -> Cartões
  if (minuscula.endsWith('ão')) {
    return palavra.slice(0, -2) + 'ões';
  }
  // Barril -> Barris. Cai o "il" inteiro, não só o "l": tirar o "l" e juntar
  // "is" dava "Barriis".
  if (minuscula.endsWith('il')) {
    return palavra.slice(0, -2) + 'is';
  }
  // Embalagem -> Embalagens
  if (minuscula.endsWith('m')) {
    return palavra.slice(0, -1) + 'ns';
  }
  // Já está no plural: não se duplica o s.
  if (minuscula.endsWith('s')) {
    return palavra;
  }
  return palavra + 's';
}

/** "1 garrafa" ou "24 garrafas", com a palavra certa para o número. */
export function comUnidade(quantidade: number, unidade: string): string {
  return `${quantidade} ${quantidade === 1 ? unidade : plural(unidade)}`;
}

/**
 * O género de uma unidade, para as frases concordarem.
 *
 * Sem isto o formulário pergunta "Quantas maços leva" e diz "vende à maço".
 * Sete das dezasseis palavras do vocabulário são masculinas, por isso não é
 * um caso de bordo — é quase metade.
 *
 * Para uma unidade escrita à mão não há tabela, e usa-se a regra que acerta
 * quase sempre em Português: acabada em "a" é feminina, o resto é masculino.
 * "Balde" dá masculino, "cuvete" dá masculino (e devia ser feminino) — mas
 * uma palavra errada numa unidade inventada é melhor do que a aplicação toda
 * a falar mal.
 */
function generoDe(unidade: string): 'f' | 'm' {
  const procurado = unidade.trim().toLowerCase();
  const conhecida = VOCABULARIO.find((e) => e.nome.toLowerCase() === procurado);
  if (conhecida) {
    return conhecida.genero;
  }
  return procurado.endsWith('a') ? 'f' : 'm';
}

/** "Quantas" ou "Quantos", conforme a unidade. */
export function quantos(unidade: string): string {
  return generoDe(unidade) === 'f' ? 'Quantas' : 'Quantos';
}

/** "à" ou "ao", conforme a unidade: vende **à** garrafa, vende **ao** maço. */
export function aoA(unidade: string): string {
  return generoDe(unidade) === 'f' ? 'à' : 'ao';
}
