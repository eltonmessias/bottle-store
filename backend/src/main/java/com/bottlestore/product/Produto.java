package com.bottlestore.product;

import com.bottlestore.category.Categoria;
import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.BatchSize;

/**
 * Produto vendido na loja.
 *
 * <p>{@code stockInicial} e o stock de arranque na unidade base; o stock atual
 * NAO vive aqui — e sempre calculado a partir do ledger de movimentos.
 */
@Entity
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
public class Produto {

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @Column(name = "nome", nullable = false)
    private String nome;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "categoria_id")
    private Categoria categoria;

    /** Nome da menor unidade vendida (ex.: "unidade", "maço"). */
    @Column(name = "unidade_base", nullable = false)
    private String unidadeBase = "unidade";

    @Column(name = "stock_inicial", nullable = false)
    private BigDecimal stockInicial = BigDecimal.ZERO;

    /** Limite para o alerta de stock baixo, na unidade base. */
    @Column(name = "stock_minimo", nullable = false)
    private BigDecimal stockMinimo = BigDecimal.ZERO;

    @Column(name = "ativo", nullable = false)
    private boolean ativo = true;

    @Column(name = "criado_em", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    @OneToMany(mappedBy = "produto", cascade = CascadeType.ALL, orphanRemoval = true,
            fetch = FetchType.LAZY)
    @OrderBy("ordem desc")
    @BatchSize(size = 64)
    private List<NivelProduto> niveis = new ArrayList<>();

    public void adicionarNivel(NivelProduto nivel) {
        nivel.setProduto(this);
        niveis.add(nivel);
    }

    public void removerNivel(NivelProduto nivel) {
        niveis.remove(nivel);
        nivel.setProduto(null);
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
