package com.bottlestore.credit.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Quanto um cliente deve, ao todo.
 *
 * @param vendas      quantas vendas fiadas ainda tem por saldar
 * @param maisAntiga  quando levou a mais antiga que ainda deve
 */
public record DividaDoCliente(
        UUID clienteId,
        String nome,
        String telefone,
        BigDecimal emDivida,
        long vendas,
        OffsetDateTime maisAntiga) {
}
