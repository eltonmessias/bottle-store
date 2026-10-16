package com.bottlestore.sale.dto;

import com.bottlestore.sale.ItemVenda;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Uma linha da venda como a API a devolve — serve tambem de linha do recibo.
 *
 * <p>Os precos sao os que foram copiados no momento da venda.
 */
public record ItemResposta(
        UUID id,
        UUID produtoId,
        String produtoNome,
        UUID nivelId,
        String nivelNome,
        BigDecimal fatorBase,
        BigDecimal quantidade,
        BigDecimal precoVenda,
        BigDecimal precoCompra,
        BigDecimal totalLinha,
        BigDecimal lucroLinha) {

    public static ItemResposta de(ItemVenda item) {
        return new ItemResposta(
                item.getId(),
                item.getProduto().getId(),
                item.getProduto().getNome(),
                item.getNivel() == null ? null : item.getNivel().getId(),
                item.getNivelNome(),
                item.getFatorBase(),
                item.getQuantidade(),
                item.getPrecoVenda(),
                item.getPrecoCompra(),
                item.totalDaLinha(),
                item.lucroDaLinha());
    }
}
