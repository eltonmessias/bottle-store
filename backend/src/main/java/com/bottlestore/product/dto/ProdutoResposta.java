package com.bottlestore.product.dto;

import com.bottlestore.product.Produto;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Produto como a API o devolve: com os niveis de venda e o stock atual, que e
 * sempre calculado a partir do ledger (nunca um campo guardado).
 *
 * @param abaixoDoMinimo verdadeiro quando o stock atual chegou ao minimo
 */
public record ProdutoResposta(
        UUID id,
        String nome,
        UUID categoriaId,
        String categoriaNome,
        String unidadeBase,
        BigDecimal stockInicial,
        BigDecimal stockMinimo,
        boolean ativo,
        BigDecimal stockAtual,
        boolean abaixoDoMinimo,
        List<NivelResposta> niveis) {

    /**
     * @param stockInicial a quantidade do movimento de abertura; desde a V6
     *                     nao e um campo do produto, vem do ledger
     */
    public static ProdutoResposta de(Produto produto, BigDecimal stockAtual,
            BigDecimal stockInicial) {
        List<NivelResposta> niveis = produto.getNiveis().stream()
                .sorted(Comparator.comparingInt(nivel -> -nivel.getOrdem()))
                .map(NivelResposta::de)
                .toList();

        return new ProdutoResposta(
                produto.getId(),
                produto.getNome(),
                produto.getCategoria() == null ? null : produto.getCategoria().getId(),
                produto.getCategoria() == null ? null : produto.getCategoria().getNome(),
                produto.getUnidadeBase(),
                stockInicial,
                produto.getStockMinimo(),
                produto.isAtivo(),
                stockAtual,
                stockAtual.compareTo(produto.getStockMinimo()) <= 0,
                niveis);
    }
}
