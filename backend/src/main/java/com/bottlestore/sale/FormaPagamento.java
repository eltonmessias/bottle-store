package com.bottlestore.sale;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Formas de pagamento aceites no balcao.
 *
 * <p>Tres nomes por forma: o da base de dados (ingles, como o esquema), o da
 * API (portugues, que e o que o telemovel ja tem guardado) e a etiqueta que se
 * mostra a quem esta ao balcao.
 */
public enum FormaPagamento {

    DINHEIRO("cash", "dinheiro", "Dinheiro"),
    MPESA("mpesa", "mpesa", "M-Pesa"),
    EMOLA("emola", "emola", "e-Mola"),
    CARTAO("card", "cartao", "Cartão"),

    /**
     * Levou agora, paga depois.
     *
     * <p>A venda fica registada e o stock sai na mesma -- a mercadoria saiu de
     * facto. O que fica por entrar e o dinheiro, e e isso que a divida conta.
     */
    FIADO("credit", "fiado", "Fiado");

    private final String valorBd;
    private final String valorApi;
    private final String etiqueta;

    FormaPagamento(String valorBd, String valorApi, String etiqueta) {
        this.valorBd = valorBd;
        this.valorApi = valorApi;
        this.etiqueta = etiqueta;
    }

    /** Como se guarda na coluna {@code payment_method}. */
    public String getValorBd() {
        return valorBd;
    }

    @JsonValue
    public String getValorApi() {
        return valorApi;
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
                .filter(forma -> forma.valorBd.equalsIgnoreCase(valor)
                        || forma.valorApi.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException(
                        "Forma de pagamento desconhecida: " + valor));
    }
}
