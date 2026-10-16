package com.bottlestore.stock;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Tipo de movimento do ledger de stock.
 *
 * <p>Os valores guardados na base de dados sao em minusculas, como no
 * {@code check} da migracao V1.
 */
public enum TipoMovimento {

    /** Entrada de mercadoria: soma ao stock. */
    ENTRADA("entrada"),
    /** Saida por venda: subtrai ao stock. */
    VENDA("venda"),
    /** Devolucao de uma venda cancelada: repoe o stock. */
    DEVOLUCAO("devolucao"),
    /** Correcao manual: pode somar ou subtrair. */
    AJUSTE("ajuste");

    private final String valorBd;

    TipoMovimento(String valorBd) {
        this.valorBd = valorBd;
    }

    @JsonValue
    public String getValorBd() {
        return valorBd;
    }

    @JsonCreator
    public static TipoMovimento de(String valor) {
        return Arrays.stream(values())
                .filter(tipo -> tipo.valorBd.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Tipo de movimento desconhecido: " + valor));
    }
}
