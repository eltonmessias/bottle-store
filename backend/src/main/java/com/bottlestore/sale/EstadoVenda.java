package com.bottlestore.sale;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Estado de uma venda. Uma venda nunca e apagada: e cancelada, e os movimentos
 * de devolucao repoem o stock.
 *
 * <p>Dois nomes, como nos outros: ingles na base, portugues na API.
 */
public enum EstadoVenda {

    ATIVA("completed", "ativa"),
    CANCELADA("cancelled", "cancelada");

    private final String valorBd;
    private final String valorApi;

    EstadoVenda(String valorBd, String valorApi) {
        this.valorBd = valorBd;
        this.valorApi = valorApi;
    }

    /** Como se guarda na coluna {@code sales.status}. */
    public String getValorBd() {
        return valorBd;
    }

    @JsonValue
    public String getValorApi() {
        return valorApi;
    }

    @JsonCreator
    public static EstadoVenda de(String valor) {
        return Arrays.stream(values())
                .filter(estado -> estado.valorBd.equalsIgnoreCase(valor)
                        || estado.valorApi.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Estado de venda desconhecido: " + valor));
    }
}
