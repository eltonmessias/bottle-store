import type { Venda, VendaParaGravar } from '../../types/dominio';
import { totalDaLinha, type LinhaDoCarrinho } from './calculos';

/** Nome a mostrar de cada forma de pagamento. */
const NOMES: Record<Venda['formaPagamento'], string> = {
  dinheiro: 'Dinheiro',
  mpesa: 'M-Pesa',
  emola: 'e-Mola',
  cartao: 'Cartão',
  fiado: 'Fiado',
};

/**
 * Monta o recibo de uma venda feita sem ligação.
 *
 * As contas são as do carrinho — as mesmas que o backend faz. Quando a venda
 * for enviada, é o backend que grava a conta definitiva; esta cópia serve só
 * para o cliente levar o seu recibo agora.
 *
 * O lucro fica a zero de propósito: depende do preço de compra, que não é
 * assunto do balcão, e os relatórios só contam vendas já no servidor.
 */
export function vendaLocal(
  pedido: VendaParaGravar,
  linhas: LinhaDoCarrinho[],
  totais: { subtotal: number; total: number; troco: number },
): Venda {
  return {
    id: pedido.id,
    subtotal: totais.subtotal,
    desconto: pedido.desconto,
    total: totais.total,
    formaPagamento: pedido.formaPagamento,
    formaPagamentoNome: NOMES[pedido.formaPagamento],
    valorRecebido: pedido.valorRecebido ?? null,
    troco: totais.troco,
    estado: 'ativa',
    lucro: 0,
    criadoPor: null,
    // A mesma hora que vai no pedido: o recibo que o cliente leva agora e a
    // venda que fica gravada depois têm de dizer o mesmo.
    criadoEm: pedido.vendidaEm ?? new Date().toISOString(),
    itens: linhas.map((linha) => ({
      id: `${pedido.id}:${linha.produtoId}:${linha.nivelId}`,
      produtoId: linha.produtoId,
      produtoNome: linha.produtoNome,
      nivelId: linha.nivelId,
      nivelNome: linha.nivelNome,
      fatorBase: linha.fatorBase,
      quantidade: linha.quantidade,
      precoVenda: linha.precoVenda,
      precoCompra: 0,
      totalLinha: totalDaLinha(linha),
      lucroLinha: 0,
    })),
  };
}
