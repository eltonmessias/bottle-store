package com.bottlestore.product;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.UpdateTimestamp;

/**
 * Um nivel de venda de um produto (ex.: Caixa, Maco, Unidade).
 *
 * <p>{@code fatorBase} diz quantas unidades base vale 1 deste nivel: a unidade
 * vale 1, o maco 20, a caixa 200. Cada nivel tem o seu preco de compra e de
 * venda, porque a margem por caixa nao e a mesma que a margem por unidade.
 */
@Entity
@Table(name = "sale_units")
@Getter
@Setter
@NoArgsConstructor
public class NivelProduto {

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

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Produto produto;

    @Column(name = "name", nullable = false)
    private String nome;

    @Column(name = "factor", nullable = false)
    private BigDecimal fatorBase;

    @Column(name = "cost_price", nullable = false)
    private BigDecimal precoCompra = BigDecimal.ZERO;

    @Column(name = "sale_price", nullable = false)
    private BigDecimal precoVenda = BigDecimal.ZERO;

    /** Ordem de apresentacao, do maior nivel para o menor. */
    @Column(name = "position", nullable = false)
    private int ordem;

    /** Quantas unidades base valem {@code quantidade} deste nivel. */
    public BigDecimal paraUnidadesBase(BigDecimal quantidade) {
        return quantidade.multiply(fatorBase);
    }
}
