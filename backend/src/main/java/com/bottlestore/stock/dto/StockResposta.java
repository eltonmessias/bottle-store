package com.bottlestore.stock.dto;

import com.bottlestore.stock.StockConsultaRepository.LinhaDeStock;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Stock atual de um produto.
 *
 * @param abaixoDoMinimo alerta de stock baixo: o stock chegou ao minimo
 */
public record StockResposta(
        UUID produtoId,
        String nome,
        String unidadeBase,
        BigDecimal stock,
        BigDecimal stockMinimo,
        boolean abaixoDoMinimo,
        boolean ativo) {

    public static StockResposta de(LinhaDeStock linha) {
        return new StockResposta(
                linha.getProdutoId(),
                linha.getNome(),
                linha.getUnidadeBase(),
                linha.getStock(),
                linha.getStockMinimo(),
                linha.getStock().compareTo(linha.getStockMinimo()) <= 0,
                linha.getAtivo());
    }
}
