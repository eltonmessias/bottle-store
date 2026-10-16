package com.bottlestore.report.dto;

import com.bottlestore.common.PaginaResposta;
import com.bottlestore.report.RelatorioRepository.LinhaDeValorDeStock;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Valor do stock em armazem.
 *
 * <p>Os totais sao sobre todos os produtos; {@code produtos} e a pagina pedida.
 *
 * @param totalDeCusto quanto custou a mercadoria que esta em stock
 * @param totalDeVenda quanto vale essa mercadoria ao preco de balcao
 */
public record ValorDoStock(
        BigDecimal totalDeCusto,
        BigDecimal totalDeVenda,
        PaginaResposta<ProdutoEmStock> produtos) {

    /**
     * @param custoUnitario custo por unidade base, vindo do nivel de compra (o
     *                      de maior fator base)
     * @param vendaUnitaria preco por unidade base, vindo do nivel de balcao (o
     *                      de menor fator base)
     */
    public record ProdutoEmStock(
            UUID produtoId,
            String nome,
            String unidadeBase,
            BigDecimal stock,
            BigDecimal custoUnitario,
            BigDecimal vendaUnitaria,
            BigDecimal valorDeCusto,
            BigDecimal valorDeVenda) {

        public static ProdutoEmStock de(LinhaDeValorDeStock linha) {
            return new ProdutoEmStock(
                    linha.getProdutoId(),
                    linha.getNome(),
                    linha.getUnidadeBase(),
                    linha.getStock(),
                    linha.getCustoUnitario(),
                    linha.getVendaUnitaria(),
                    linha.getValorDeCusto(),
                    linha.getValorDeVenda());
        }
    }
}
