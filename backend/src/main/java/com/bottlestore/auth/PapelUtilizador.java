package com.bottlestore.auth;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Papel do utilizador no negocio.
 *
 * <p>O papel vive na tabela {@code profiles}, nao no token: assim o dono pode
 * mudar o papel de um funcionario sem mexer no Supabase Auth, e a decisao e
 * sempre do backend.
 */
public enum PapelUtilizador {

    /** Dono: faz tudo, incluindo precos, cancelamentos e relatorios. */
    DONO("dono"),

    /** Funcionario: vende e registra entradas de stock. */
    FUNCIONARIO("funcionario");

    private final String valorBd;

    PapelUtilizador(String valorBd) {
        this.valorBd = valorBd;
    }

    @JsonValue
    public String getValorBd() {
        return valorBd;
    }

    /** Nome da autoridade usada nos {@code @PreAuthorize} (ex.: ROLE_DONO). */
    public String getAutoridade() {
        return "ROLE_" + name();
    }

    @JsonCreator
    public static PapelUtilizador de(String valor) {
        return Arrays.stream(values())
                .filter(papel -> papel.valorBd.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Papel desconhecido: " + valor));
    }
}
