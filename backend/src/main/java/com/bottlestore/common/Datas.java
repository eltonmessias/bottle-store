package com.bottlestore.common;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

/**
 * Datas e horas do negocio.
 *
 * <p>Um "dia de vendas" e o dia em Maputo, nao em UTC: sem isto, as vendas do
 * fim da tarde cairiam no dia seguinte nos relatorios.
 */
public final class Datas {

    public static final ZoneId FUSO_DO_NEGOCIO = ZoneId.of("Africa/Maputo");

    /** Nome do fuso para as consultas SQL ({@code at time zone}). */
    public static final String FUSO_SQL = "Africa/Maputo";

    private Datas() {
    }

    public static LocalDate hoje() {
        return LocalDate.now(FUSO_DO_NEGOCIO);
    }

    public static OffsetDateTime inicioDoDia(LocalDate dia) {
        return dia.atStartOfDay(FUSO_DO_NEGOCIO).toOffsetDateTime();
    }

    /** Instante exclusivo do fim do dia: o inicio do dia seguinte. */
    public static OffsetDateTime fimDoDia(LocalDate dia) {
        return inicioDoDia(dia.plusDays(1));
    }
}
