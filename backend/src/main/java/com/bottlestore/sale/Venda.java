package com.bottlestore.sale;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;
import org.springframework.data.domain.Persistable;

/**
 * Uma venda ao balcao.
 *
 * <p>O {@code id} e gerado no cliente (uuid), para que uma venda registada
 * offline possa ser reenviada com o mesmo id e nunca duplicar.
 *
 * <p>{@code total} e o valor depois do desconto. O lucro nao e guardado: e
 * sempre calculado a partir dos precos copiados nos itens, para que os
 * relatorios historicos nao mudem quando os precos do produto mudarem.
 */
@Entity
@Table(name = "sales")
@Getter
@Setter
@NoArgsConstructor
public class Venda implements Persistable<UUID> {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "total", nullable = false)
    private BigDecimal total;

    @Column(name = "desconto", nullable = false)
    private BigDecimal desconto = BigDecimal.ZERO;

    @Column(name = "forma_pagamento", nullable = false)
    private FormaPagamento formaPagamento;

    /** Dinheiro entregue pelo cliente; so faz sentido no pagamento em dinheiro. */
    @Column(name = "valor_recebido")
    private BigDecimal valorRecebido;

    @Column(name = "troco", nullable = false)
    private BigDecimal troco = BigDecimal.ZERO;

    @Column(name = "estado", nullable = false)
    private EstadoVenda estado = EstadoVenda.ATIVA;

    /** So vem preenchido quando a venda e fiada: e quem ficou a dever. */
    @Column(name = "cliente_id")
    private UUID clienteId;

    @Column(name = "criado_por")
    private UUID criadoPor;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @OneToMany(mappedBy = "venda", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    @BatchSize(size = 64)
    private List<ItemVenda> itens = new ArrayList<>();

    @Transient
    private boolean novo = true;

    public Venda(UUID id) {
        this.id = id;
    }

    public void adicionarItem(ItemVenda item) {
        item.setVenda(this);
        itens.add(item);
    }

    public boolean estaCancelada() {
        return estado == EstadoVenda.CANCELADA;
    }

    /** Soma das linhas, antes do desconto. */
    public BigDecimal subtotal() {
        return itens.stream()
                .map(ItemVenda::totalDaLinha)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /**
     * Lucro da venda: soma do lucro das linhas menos o desconto, porque o
     * desconto sai da margem. Uma venda cancelada nao tem lucro.
     */
    public BigDecimal lucro() {
        if (estaCancelada()) {
            return BigDecimal.ZERO.setScale(2);
        }
        BigDecimal lucroDasLinhas = itens.stream()
                .map(ItemVenda::lucroDaLinha)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return lucroDasLinhas.subtract(desconto);
    }

    @Override
    public boolean isNew() {
        return novo;
    }

    @PostLoad
    @PostPersist
    void marcarComoGravada() {
        this.novo = false;
    }

    /**
     * Preenchido ao gravar. A coluna tem default na base de dados, mas quem
     * insere e a aplicacao: sem isto, a entidade acabada de gravar ficava sem
     * data e a resposta saia sem ela.
     */
    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = java.time.OffsetDateTime.now();
        }
    }
}
