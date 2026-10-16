package com.bottlestore.sale;

import com.bottlestore.product.NivelProduto;
import com.bottlestore.product.Produto;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Uma linha de venda, no nivel em que foi vendida.
 *
 * <p>{@code nivelNome}, {@code fatorBase}, {@code precoVenda} e
 * {@code precoCompra} sao copias do momento da venda. Nao se vai buscar o preco
 * ao produto depois: se o preco mudar amanha, o relatorio de hoje tem de
 * continuar a dar o mesmo valor.
 */
@Entity
@Table(name = "sale_items")
@Getter
@Setter
@NoArgsConstructor
public class ItemVenda {

    /** Casas decimais do Metical. */
    private static final int CASAS_DE_DINHEIRO = 2;

    @Id
    @GeneratedValue
    @Column(name = "id", nullable = false, updatable = false)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "venda_id", nullable = false)
    private Venda venda;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "produto_id", nullable = false)
    private Produto produto;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "nivel_id")
    private NivelProduto nivel;

    @Column(name = "nivel_nome", nullable = false)
    private String nivelNome;

    @Column(name = "fator_base", nullable = false)
    private BigDecimal fatorBase;

    @Column(name = "quantidade", nullable = false)
    private BigDecimal quantidade;

    @Column(name = "preco_venda", nullable = false)
    private BigDecimal precoVenda;

    @Column(name = "preco_compra", nullable = false)
    private BigDecimal precoCompra = BigDecimal.ZERO;

    /** Unidades base que esta linha move no stock (sempre positivo). */
    public BigDecimal unidadesBase() {
        return quantidade.multiply(fatorBase);
    }

    public BigDecimal totalDaLinha() {
        return arredondar(precoVenda.multiply(quantidade));
    }

    /** Lucro da linha: (preco de venda - preco de compra) x quantidade. */
    public BigDecimal lucroDaLinha() {
        return arredondar(precoVenda.subtract(precoCompra).multiply(quantidade));
    }

    private static BigDecimal arredondar(BigDecimal valor) {
        return valor.setScale(CASAS_DE_DINHEIRO, RoundingMode.HALF_UP);
    }
}
