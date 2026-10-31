package com.bottlestore.cash.dto;

import com.bottlestore.cash.SessaoDeCaixa;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * A caixa como a API a devolve.
 *
 * <p>O {@code estado} vem calculado de proposito. O ecra do dono tem de
 * distinguir tres coisas que nao se parecem: aberta, expirada (passou a hora e
 * ninguem a fechou -- ainda se estica) e nenhuma. Deixar o ecra comparar datas
 * com o relogio do telemovel era pedir que a caixa parecesse aberta num
 * dispositivo com a hora errada.
 *
 * @param estado    {@code aberta}, {@code expirada} ou {@code fechada}
 * @param expiraEm  a hora a que se fecha por si; nulo quando nao ha caixa
 */
public record SessaoResposta(
        UUID id,
        String estado,
        UUID abertaPor,
        OffsetDateTime abertaEm,
        OffsetDateTime expiraEm,
        UUID fechadaPor,
        OffsetDateTime fechadaEm,
        String nota) {

    /** Nao ha caixa nenhuma nesta loja: nunca abriu, ou a ultima foi fechada. */
    public static SessaoResposta fechada() {
        return new SessaoResposta(null, "fechada", null, null, null, null, null, null);
    }

    public static SessaoResposta de(SessaoDeCaixa sessao) {
        OffsetDateTime agora = OffsetDateTime.now();
        String estado = sessao.foiFechada()
                ? "fechada"
                : sessao.estaAberta(agora) ? "aberta" : "expirada";

        return new SessaoResposta(
                sessao.getId(),
                estado,
                sessao.getAbertaPor(),
                sessao.getAbertaEm(),
                sessao.getExpiraEm(),
                sessao.getFechadaPor(),
                sessao.getFechadaEm(),
                sessao.getNota());
    }
}
