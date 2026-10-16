package com.bottlestore.common;

import java.math.BigDecimal;

/** Utilitarios de numeros usados nas mensagens para o utilizador. */
public final class Numeros {

    private Numeros() {
    }

    /**
     * Apresenta uma quantidade sem zeros decimais inuteis: 200.000 -> "200",
     * 1.500 -> "1.5". Usado nas mensagens de erro, nunca para calculos.
     */
    public static String semZerosAtras(BigDecimal valor) {
        if (valor == null) {
            return "0";
        }
        return valor.stripTrailingZeros().toPlainString();
    }
}
