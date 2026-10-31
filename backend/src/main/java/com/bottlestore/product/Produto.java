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
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.UpdateTimestamp;

/**
 * Produto vendido na loja.
 *
 * <p>O stock NAO vive aqui, nem como stock de arranque: a partir da V6 o
 * arranque e um movimento {@code opening} do ledger, como qualquer outra
 * entrada. O stock e sempre a soma do ledger, sem excepcoes.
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

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime atualizadoEm;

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

    @Column(name = "name", nullable = false)
    private String nome;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Categoria categoria;

    /** Nome da menor unidade vendida (ex.: "unidade", "maço"). */
    @Column(name = "base_unit", nullable = false)
    private String unidadeBase = "unidade";

    /** Limite para o alerta de stock baixo, na unidade base. */
    @Column(name = "low_stock", nullable = false)
    private BigDecimal stockMinimo = BigDecimal.ZERO;

    @Column(name = "active", nullable = false)
    private boolean ativo = true;

    @Column(name = "created_at", nullable = false, updatable = false)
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
