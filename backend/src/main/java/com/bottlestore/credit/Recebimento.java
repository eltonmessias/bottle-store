package com.bottlestore.credit;

import com.bottlestore.sale.FormaPagamento;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Dinheiro que o cliente foi pagando de uma venda fiada.
 *
 * <p>Nunca se apaga nem se edita: se foi mal registado, regista-se o
 * contrario. E a mesma regra do stock -- a verdade e a soma dos movimentos, e
 * nao um numero que alguem corrige.
 *
 * <p>O {@code id} vem do dispositivo, como o das vendas: reenviar o mesmo
 * recebimento depois de uma falha de rede nao cobra duas vezes.
 */
@Entity
@Table(name = "credit_payments")
@Getter
@Setter
@NoArgsConstructor
public class Recebimento {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "venda_id", nullable = false, updatable = false)
    private UUID vendaId;

    @Column(name = "valor", nullable = false)
    private BigDecimal valor;

    @Column(name = "forma_pagamento", nullable = false)
    private FormaPagamento formaPagamento;

    @Column(name = "nota")
    private String nota;

    @Column(name = "criado_por")
    private UUID criadoPor;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    public Recebimento(UUID id) {
        this.id = id;
    }

    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = OffsetDateTime.now();
        }
    }
}
