package com.bottlestore.report.dto;

import com.bottlestore.report.RelatorioRepository.LinhaDeProdutoVendido;
import java.math.BigDecimal;
import java.util.UUID;

/**
 * Um produto no relatorio de mais vendidos.
 *
 * @param unidadesBase quantidade vendida em unidades base — a unica medida
 *                     comparavel entre produtos vendidos a caixa e a unidade
 * @param receita      soma das linhas, sem distribuir o desconto das vendas
 */
public record ProdutoMaisVendido(
        UUID produtoId,
        String nome,
        String unidadeBase,
        BigDecimal unidadesBase,
        BigDecimal receita,
        BigDecimal lucro,
        long vendas) {

    public static ProdutoMaisVendido de(LinhaDeProdutoVendido linha) {
        return new ProdutoMaisVendido(
                linha.getProdutoId(),
                linha.getNome(),
                linha.getUnidadeBase(),
                linha.getUnidadesBase(),
                linha.getReceita(),
                linha.getLucro(),
                linha.getVendas());
    }
}
