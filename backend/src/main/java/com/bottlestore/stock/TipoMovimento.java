package com.bottlestore.stock;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Tipo de movimento do ledger de stock.
 *
 * <p>Dois nomes por tipo: ingles na base de dados, portugues na API.
 */
public enum TipoMovimento {

    /**
     * Stock de arranque, o primeiro movimento da vida de um produto.
     *
     * <p>Era uma coluna em {@code products} ate a V6. Passou a movimento para
     * que a regra "o stock e a soma do ledger" deixasse de ter excepcoes: era
     * o unico numero que se somava por fora e que se podia editar sem deixar
     * rasto.
     */
    ABERTURA("opening", "abertura"),
    /** Entrada de mercadoria: soma ao stock. */
    ENTRADA("purchase", "entrada"),
    /** Saida por venda: subtrai ao stock. */
    VENDA("sale", "venda"),
    /** Devolucao de uma venda cancelada: repoe o stock. */
    DEVOLUCAO("return", "devolucao"),
    /** Correcao manual: pode somar ou subtrair. */
    AJUSTE("adjustment", "ajuste");

    private final String valorBd;
    private final String valorApi;

    TipoMovimento(String valorBd, String valorApi) {
        this.valorBd = valorBd;
        this.valorApi = valorApi;
    }

    /** Como se guarda na coluna {@code stock_movements.kind}. */
    public String getValorBd() {
        return valorBd;
    }

    @JsonValue
    public String getValorApi() {
        return valorApi;
    }

    @JsonCreator
    public static TipoMovimento de(String valor) {
        return Arrays.stream(values())
                .filter(tipo -> tipo.valorBd.equalsIgnoreCase(valor)
                        || tipo.valorApi.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Tipo de movimento desconhecido: " + valor));
    }
}
