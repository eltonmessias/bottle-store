package com.bottlestore.sale;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Estado de uma venda. Uma venda nunca e apagada: e cancelada, e os movimentos
 * de devolucao repoem o stock.
 */
public enum EstadoVenda {

    ATIVA("ativa"),
    CANCELADA("cancelada");

    private final String valorBd;

    EstadoVenda(String valorBd) {
        this.valorBd = valorBd;
    }

    @JsonValue
    public String getValorBd() {
        return valorBd;
    }

    @JsonCreator
    public static EstadoVenda de(String valor) {
        return Arrays.stream(values())
                .filter(estado -> estado.valorBd.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Estado de venda desconhecido: " + valor));
    }
}
