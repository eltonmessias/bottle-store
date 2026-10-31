package com.bottlestore.auth;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;
import java.util.Arrays;

/**
 * Papel do utilizador no negocio.
 *
 * <p>O papel vive na tabela {@code users}, nao no token: assim o dono pode
 * mudar o papel de alguem sem mexer no Supabase Auth, e a decisao e sempre do
 * backend.
 *
 * <p>Cada papel tem dois nomes, de proposito. Na base de dados e em ingles,
 * como o resto do esquema; na API continua em portugues, porque e o que os
 * ecras mostram e o que esta guardado nos telemoveis que ainda nao
 * sincronizaram. Mudar o esquema nao devia obrigar a loja a actualizar a
 * aplicacao no mesmo minuto.
 */
public enum PapelUtilizador {

    /** Dono: faz tudo, incluindo precos, relatorios e quem tem acesso a loja. */
    DONO("owner", "dono"),

    /**
     * Gerente: toma conta do balcao. Vende, cria produtos, da entrada de
     * stock e cancela vendas. Nao ve relatorios nem mexe nos acessos.
     */
    GERENTE("manager", "gerente"),

    /** Caixa: so o balcao -- procura o produto e regista a venda. */
    CAIXA("cashier", "caixa");

    private final String valorBd;
    private final String valorApi;

    PapelUtilizador(String valorBd, String valorApi) {
        this.valorBd = valorBd;
        this.valorApi = valorApi;
    }

    /** Como se guarda na coluna {@code users.role}. */
    public String getValorBd() {
        return valorBd;
    }

    /** Como viaja no JSON da API. */
    @JsonValue
    public String getValorApi() {
        return valorApi;
    }

    /** Nome da autoridade usada nos {@code @PreAuthorize} (ex.: ROLE_DONO). */
    public String getAutoridade() {
        return "ROLE_" + name();
    }

    /** Aceita os dois nomes: o da base e o da API. */
    @JsonCreator
    public static PapelUtilizador de(String valor) {
        return Arrays.stream(values())
                .filter(papel -> papel.valorBd.equalsIgnoreCase(valor)
                        || papel.valorApi.equalsIgnoreCase(valor))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Papel desconhecido: " + valor));
    }
}
