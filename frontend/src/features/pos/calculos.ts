import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { plural } from '../../lib/niveis';
import { aoA } from '../../lib/unidades';
import type { FormaPagamento } from '../../types/dominio';

/**
 * Contas do carrinho.
 *
 * São as mesmas que o backend faz — aqui servem para dar resposta imediata ao
 * balcão. A palavra final é sempre do backend: o total que fica guardado é o
 * que ele devolve.
 */

/** Uma linha do carrinho. Os preços são os do nível no momento em que se vendeu. */
export interface LinhaDoCarrinho {
  produtoId: string;
  produtoNome: string;
  unidadeBase: string;
  nivelId: string;
  nivelNome: string;
  /** Quantas unidades base vale 1 deste nível. */
  fatorBase: number;
  precoVenda: number;
  quantidade: number;
}

/** Falta de stock detetada no cliente, antes de enviar a venda. */
export interface ProblemaDeStock {
  produtoId: string;
  produtoNome: string;
  unidadeBase: string;
  pedido: number;
  disponivel: number;
}

/** Arredonda a dinheiro (2 casas), fugindo ao erro das vírgulas flutuantes. */
export function arredondar(valor: number, casas = 2): number {
  const fator = 10 ** casas;
  return Math.round((valor + Number.EPSILON * Math.sign(valor)) * fator) / fator;
}

export function totalDaLinha(linha: LinhaDoCarrinho): number {
  return arredondar(linha.precoVenda * linha.quantidade);
}

/** Unidades base que a linha retira do stock. */
export function unidadesBaseDaLinha(linha: LinhaDoCarrinho): number {
  return arredondar(linha.quantidade * linha.fatorBase, 3);
}

export function subtotalDe(linhas: LinhaDoCarrinho[]): number {
  return arredondar(linhas.reduce((soma, linha) => soma + totalDaLinha(linha), 0));
}

/** Total a pagar: soma das linhas menos o desconto, nunca abaixo de zero. */
export function totalDaVenda(subtotal: number, desconto: number): number {
  return arredondar(Math.max(subtotal - Math.max(desconto, 0), 0));
}

/** Troco: só existe no pagamento em dinheiro. */
export function trocoDe(
  formaPagamento: FormaPagamento,
  valorRecebido: number,
  total: number,
): number {
  if (formaPagamento !== 'dinheiro') {
    return 0;
  }
  return arredondar(Math.max(valorRecebido - total, 0));
}

/**
 * Unidades base pedidas por produto.
 *
 * Tem de ser somado: a mesma venda pode levar duas linhas do mesmo produto
 * (ex.: 1 caixa e 5 unidades) e o stock é o mesmo para as duas.
 */
export function unidadesBasePorProduto(linhas: LinhaDoCarrinho[]): Map<string, number> {
  const porProduto = new Map<string, number>();
  for (const linha of linhas) {
    const jaPedido = porProduto.get(linha.produtoId) ?? 0;
    porProduto.set(linha.produtoId, arredondar(jaPedido + unidadesBaseDaLinha(linha), 3));
  }
  return porProduto;
}

/**
 * Quantas unidades base de um produto o carrinho já leva, tirando uma linha.
 *
 * O stock é do produto, não do nível: quem já tem 1 caixa no carrinho tem
 * menos 24 garrafas para vender à garrafa. Sem descontar as outras linhas, o
 * limite de cada nível seria calculado como se fosse o único.
 */
export function unidadesBaseDasOutrasLinhas(
  linhas: LinhaDoCarrinho[],
  produtoId: string,
  nivelId: string,
): number {
  let soma = 0;
  for (const linha of linhas) {
    if (linha.produtoId !== produtoId || linha.nivelId === nivelId) {
      continue;
    }
    soma += unidadesBaseDaLinha(linha);
  }
  return arredondar(soma, 3);
}

/**
 * Quantas unidades deste nível o stock ainda dá, contando o que já está no
 * carrinho. `null` quer dizer "não se sabe" — o catálogo ainda não chegou, e
 * aí não se trava nada.
 *
 * Isto é o travão do balcão: ficaram 3 embalagens, não se deixa pôr 4. Havia
 * já um aviso, mas só na altura de confirmar — e ao balcão isso é tarde: a
 * quantidade foi dita em voz alta, o cliente já a ouviu, e desfazer à frente
 * da fila é pior do que nunca ter deixado escrever.
 */
export function maximoDoNivel(opcoes: {
  linhas: LinhaDoCarrinho[];
  produtoId: string;
  nivelId: string;
  fatorBase: number;
  stockPorProduto: Map<string, number>;
}): number | null {
  const { linhas, produtoId, nivelId, fatorBase, stockPorProduto } = opcoes;

  const stock = stockPorProduto.get(produtoId);
  if (stock === undefined) {
    return null;
  }
  // Um nível que não vale nada não tem limite que se possa calcular: dividir
  // por zero daria Infinity, e por um negativo daria um máximo ao contrário.
  if (!(fatorBase > 0)) {
    return null;
  }

  const livre = arredondar(stock - unidadesBaseDasOutrasLinhas(linhas, produtoId, nivelId), 3);
  if (livre <= 0) {
    return 0;
  }
  // A margem tapa o resto das vírgulas flutuantes: 1.5 / 0.5 pode dar
  // 2.9999999999999996, e o floor disso são 2 embalagens em vez de 3.
  return Math.max(Math.floor(livre / fatorBase + 1e-9), 0);
}

/**
 * A quantidade que se pode mesmo pôr, e a frase a dizer quando não dá toda.
 *
 * Devolver as duas coisas juntas é de propósito: um botão que para sem dizer
 * nada lê-se como avaria, e ao balcão a pessoa carrega outra vez em vez de
 * olhar para o stock.
 */
export function quantidadeQueCabe(opcoes: {
  pedida: number;
  linhas: LinhaDoCarrinho[];
  produtoId: string;
  nivelId: string;
  nivelNome: string;
  fatorBase: number;
  stockPorProduto: Map<string, number>;
}): { quantidade: number; aviso: string | null } {
  const { pedida, nivelNome } = opcoes;
  const maximo = maximoDoNivel(opcoes);

  if (maximo === null || pedida <= maximo) {
    return { quantidade: pedida, aviso: null };
  }

  if (maximo === 0) {
    return {
      quantidade: 0,
      aviso: `Não há mais stock para vender ${aArtigo(nivelNome)}.`,
    };
  }
  return {
    quantidade: maximo,
    aviso: `Só dá para ${comNivel(maximo, nivelNome)}.`,
  };
}

/** "à garrafa" / "ao maço", para a frase do limite não ficar telegráfica. */
function aArtigo(nivelNome: string): string {
  return `${aoA(nivelNome)} ${nivelNome.toLowerCase()}`;
}

/** "3 embalagens" — o número com o nome do nível, no plural certo. */
function comNivel(quantidade: number, nivelNome: string): string {
  return `${formatarQuantidade(quantidade)} ${plural(nivelNome, quantidade).toLowerCase()}`;
}

/**
 * Produtos cujo stock não chega para o carrinho.
 *
 * @param stockPorProduto stock atual, em unidades base
 */
export function problemasDeStock(
  linhas: LinhaDoCarrinho[],
  stockPorProduto: Map<string, number>,
): ProblemaDeStock[] {
  const problemas: ProblemaDeStock[] = [];

  for (const [produtoId, pedido] of unidadesBasePorProduto(linhas)) {
    const disponivel = stockPorProduto.get(produtoId);
    if (disponivel === undefined || disponivel >= pedido) {
      continue;
    }
    const linha = linhas.find((candidata) => candidata.produtoId === produtoId);
    problemas.push({
      produtoId,
      produtoNome: linha?.produtoNome ?? '',
      unidadeBase: linha?.unidadeBase ?? 'unidade',
      pedido,
      disponivel,
    });
  }
  return problemas;
}

/**
 * O que falta para a venda poder ser confirmada, dito ao balcão.
 *
 * Devolve `null` quando não falta nada. Um botão desativado sem explicação é
 * a mesma coisa que um botão avariado: carrega-se, não acontece nada, e não
 * há por onde descobrir porquê.
 */
export function faltaParaConfirmar(opcoes: {
  linhas: LinhaDoCarrinho[];
  desconto: number;
  subtotal: number;
  total: number;
  formaPagamento: FormaPagamento;
  valorRecebido: number;
  problemas: ProblemaDeStock[];
  clienteId: string | null;
}): string | null {
  const { linhas, desconto, subtotal, total, formaPagamento, valorRecebido, problemas } = opcoes;
  const { clienteId } = opcoes;

  if (linhas.length === 0) {
    return 'Escolha um produto para começar a venda.';
  }
  if (problemas.length > 0) {
    return 'Não há stock para o que está no carrinho.';
  }
  if (desconto < 0) {
    return 'O desconto não pode ser negativo.';
  }
  if (desconto > subtotal) {
    return 'O desconto não pode ser maior do que o subtotal.';
  }
  if (formaPagamento === 'fiado' && !clienteId) {
    // Fiar sem dizer a quem não é dívida de ninguém: é mercadoria que sai
    // e nunca mais aparece.
    return 'Escolha o cliente que fica a dever.';
  }
  if (formaPagamento === 'dinheiro' && valorRecebido < total) {
    return valorRecebido === 0
      ? 'Escreva o valor recebido para saber o troco.'
      : `Faltam ${formatMT(total - valorRecebido)}.`;
  }
  return null;
}

/** A venda pode ser confirmada? */
export function podeConfirmar(opcoes: Parameters<typeof faltaParaConfirmar>[0]): boolean {
  return faltaParaConfirmar(opcoes) === null;
}
