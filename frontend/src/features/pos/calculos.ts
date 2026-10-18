import { formatMT } from '../../lib/moeda';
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
