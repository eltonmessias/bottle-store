package com.bottlestore.sale.dto;

import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import com.bottlestore.sale.Venda;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Venda completa: e o que o ecra mostra como recibo.
 *
 * @param subtotal           soma das linhas, antes do desconto
 * @param total              valor a pagar, depois do desconto
 * @param troco              so no pagamento em dinheiro
 * @param lucro              soma do lucro das linhas menos o desconto; zero se
 *                           a venda estiver cancelada
 * @param formaPagamentoNome nome da forma de pagamento para mostrar no recibo
 */
public record VendaResposta(
        UUID id,
        BigDecimal subtotal,
        BigDecimal desconto,
        BigDecimal total,
        FormaPagamento formaPagamento,
        String formaPagamentoNome,
        BigDecimal valorRecebido,
        BigDecimal troco,
        EstadoVenda estado,
        BigDecimal lucro,
        /** Quem ficou a dever; so vem preenchido no fiado. */
        UUID clienteId,
        String clienteNome,
        UUID criadoPor,
        OffsetDateTime criadoEm,
        List<ItemResposta> itens) {

    public static VendaResposta de(Venda venda) {
        return de(venda, null);
    }

    /** Com o nome do cliente, para o ecra nao ter de o ir buscar. */
    public static VendaResposta de(Venda venda, String clienteNome) {
        return new VendaResposta(
                venda.getId(),
                venda.subtotal(),
                venda.getDesconto(),
                venda.getTotal(),
                venda.getFormaPagamento(),
                venda.getFormaPagamento().getEtiqueta(),
                venda.getValorRecebido(),
                venda.getTroco(),
                venda.getEstado(),
                venda.lucro(),
                venda.getClienteId(),
                clienteNome,
                venda.getCriadoPor(),
                venda.getCriadoEm(),
                venda.getItens().stream().map(ItemResposta::de).toList());
    }
}
