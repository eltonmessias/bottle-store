package com.bottlestore.product.dto;

import com.bottlestore.product.NivelProduto;
import java.math.BigDecimal;
import java.util.UUID;

public record NivelResposta(
        UUID id,
        String nome,
        BigDecimal fatorBase,
        BigDecimal precoCompra,
        BigDecimal precoVenda,
        int ordem) {

    public static NivelResposta de(NivelProduto nivel) {
        return new NivelResposta(
                nivel.getId(),
                nivel.getNome(),
                nivel.getFatorBase(),
                nivel.getPrecoCompra(),
                nivel.getPrecoVenda(),
                nivel.getOrdem());
    }
}
