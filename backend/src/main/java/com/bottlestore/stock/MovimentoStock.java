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

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "produto_id", nullable = false)
    private Produto produto;

    @Column(name = "tipo", nullable = false)
    private TipoMovimento tipo;

    @Column(name = "qtd_base", nullable = false)
    private BigDecimal qtdBase;

    /** Venda que originou o movimento, quando aplicavel. */
    @Column(name = "venda_id")
    private UUID vendaId;

    @Column(name = "nota")
    private String nota;

    @Column(name = "criado_por")
    private UUID criadoPor;

    @Column(name = "criado_em", nullable = false, updatable = false)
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
    }
}
