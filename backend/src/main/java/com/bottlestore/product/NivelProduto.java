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
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Um nivel de venda de um produto (ex.: Caixa, Maco, Unidade).
 *
 * <p>{@code fatorBase} diz quantas unidades base vale 1 deste nivel: a unidade
 * vale 1, o maco 20, a caixa 200. Cada nivel tem o seu preco de compra e de
 * venda, porque a margem por caixa nao e a mesma que a margem por unidade.
 */
@Entity
@Table(name = "product_levels")
@Getter
@Setter
@NoArgsConstructor
public class NivelProduto {

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "produto_id", nullable = false)
    private Produto produto;

    @Column(name = "nome", nullable = false)
    private String nome;

    @Column(name = "fator_base", nullable = false)
    private BigDecimal fatorBase;

    @Column(name = "preco_compra", nullable = false)
    private BigDecimal precoCompra = BigDecimal.ZERO;

    @Column(name = "preco_venda", nullable = false)
    private BigDecimal precoVenda = BigDecimal.ZERO;

    /** Ordem de apresentacao, do maior nivel para o menor. */
    @Column(name = "ordem", nullable = false)
    private int ordem;

    /** Quantas unidades base valem {@code quantidade} deste nivel. */
    public BigDecimal paraUnidadesBase(BigDecimal quantidade) {
        return quantidade.multiply(fatorBase);
    }
}
