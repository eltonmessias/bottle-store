package com.bottlestore.stock;

import com.bottlestore.product.Produto;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.TenantId;
import org.springframework.data.domain.Persistable;

/**
 * Uma entrada do ledger de stock: a fonte de verdade do stock.
 *
 * <p>O {@code id} e gerado no cliente (uuid) para que o reenvio de uma operacao
 * criada offline use sempre o mesmo id e nunca duplique.
 *
 * <p>{@code qtdBase} esta sempre em unidades base e leva o sinal do movimento:
 * positivo nas entradas e devolucoes, negativo nas vendas.
 */
@Entity
@Table(name = "stock_movements")
@Getter
@Setter
@NoArgsConstructor
public class MovimentoStock implements Persistable<UUID> {

    @Id
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    /**
     * A loja a que isto pertence.
     *
     * <p>O Hibernate preenche-a ao gravar e mete {@code tenant_id = ?} em cada
     * consulta, a partir do {@code ResolvedorDeTenant}. Nenhum servico lhe
     * mexe: e precisamente por nao se poder esquecer que esta aqui e nao num
     * {@code where} escrito a mao.
     */
    @TenantId
    @Column(name = "tenant_id", nullable = false, updatable = false)
    private UUID tenantId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Produto produto;

    @Column(name = "kind", nullable = false)
    private TipoMovimento tipo;

    @Column(name = "base_quantity", nullable = false)
    private BigDecimal qtdBase;

    /** Venda que originou o movimento, quando aplicavel. */
    @Column(name = "sale_id")
    private UUID vendaId;

    @Column(name = "note")
    private String nota;

    @Column(name = "created_by")
    private UUID criadoPor;

    /**
     * Quando o movimento aconteceu de facto.
     *
     * <p>Diferente de {@code criadoEm}, que e quando a linha chegou a base. Um
     * ajuste feito offline, ou uma entrada de mercadoria que se registou no
     * dia seguinte, aconteceram no dia em que aconteceram -- e e por essa data
     * que o stock de uma data passada tem de ser contado.
     */
    @Column(name = "occurred_at", nullable = false)
    private OffsetDateTime ocorridoEm;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    /**
     * Como o id vem de fora, o Spring Data nao consegue adivinhar se a entidade
     * e nova. Esta marca evita um SELECT desnecessario antes de cada insercao.
     */
    @Transient
    private boolean novo = true;

    public MovimentoStock(UUID id, Produto produto, TipoMovimento tipo, BigDecimal qtdBase) {
        this.id = id;
        this.produto = produto;
        this.tipo = tipo;
        this.qtdBase = qtdBase;
    }

    @Override
    public boolean isNew() {
        return novo;
    }

    @jakarta.persistence.PostLoad
    @jakarta.persistence.PostPersist
    void marcarComoGravado() {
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
        if (ocorridoEm == null) {
            ocorridoEm = criadoEm;
        }
    }
}
