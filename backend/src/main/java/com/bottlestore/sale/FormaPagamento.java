package com.bottlestore.sale;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Formas de pagamento aceites no balcao. Os valores guardados na base de dados
 * sao em minusculas, como no {@code check} da migracao V1.
 */
public enum FormaPagamento {

    DINHEIRO("dinheiro", "Dinheiro"),
    MPESA("mpesa", "M-Pesa"),
    EMOLA("emola", "e-Mola"),
    CARTAO("cartao", "Cartão"),

    /**
     * Levou agora, paga depois.
     *
     * <p>A venda fica registada e o stock sai na mesma -- a mercadoria
     * saiu de facto. O que fica por entrar e o dinheiro, e e isso que a
     * divida conta.
     */
    FIADO("fiado", "Fiado");

    private final String valorBd;
    private final String etiqueta;

    FormaPagamento(String valorBd, String etiqueta) {
        this.valorBd = valorBd;
        this.etiqueta = etiqueta;
    }

    @JsonValue
    public String getValorBd() {
        return valorBd;
    }

    /** Nome a mostrar ao utilizador (ex.: "M-Pesa"). */
    public String getEtiqueta() {
        return etiqueta;
    }

    /** So o pagamento em dinheiro tem troco. */
    public boolean temTroco() {
        return this == DINHEIRO;
    }

    /** O dinheiro desta venda entra agora, ou fica a dever? */
    public boolean eAPronto() {
        return this != FIADO;
    }

    @JsonCreator
    public static FormaPagamento de(String valor) {
        return Arrays.stream(values())
                .filter(forma -> forma.valorBd.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Forma de pagamento desconhecida: " + valor));
    }
}
