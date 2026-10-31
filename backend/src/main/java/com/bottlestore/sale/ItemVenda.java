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
import org.hibernate.annotations.TenantId;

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
    @JoinColumn(name = "sale_id", nullable = false)
    private Venda venda;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Produto produto;

    /**
     * O nome do produto no momento da venda.
     *
     * <p>Copia, como o preco e o fator. Renomear "Castle Lite" amanha nao deve
     * reescrever a factura de hoje, e um recibo reimpresso daqui a um ano tem
     * de sair igual ao que saiu no dia.
     */
    @Column(name = "product_name", nullable = false)
    private String produtoNome;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sale_unit_id")
    private NivelProduto nivel;

    @Column(name = "unit_name", nullable = false)
    private String nivelNome;

    @Column(name = "factor", nullable = false)
    private BigDecimal fatorBase;

    @Column(name = "quantity", nullable = false)
    private BigDecimal quantidade;

    @Column(name = "unit_price", nullable = false)
    private BigDecimal precoVenda;

    @Column(name = "unit_cost", nullable = false)
    private BigDecimal precoCompra = BigDecimal.ZERO;

    /**
     * O total da linha, guardado.
     *
     * <p>E {@code preco x quantidade}, que {@link #totalDaLinha()} sabe fazer.
     * Fica guardado para que uma soma de vendas nao tenha de multiplicar linha
     * a linha, e e preenchido ao gravar -- nao ha caminho por onde divirja do
     * preco e da quantidade que estao ao lado.
     */
    @Column(name = "line_total", nullable = false)
    private BigDecimal totalDeLinha;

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

    /**
     * Fecha as copias antes de gravar: o nome do produto e o total da linha.
     *
     * <p>Sao os dois valores que a base exige e que os servicos nao tem de se
     * lembrar de preencher. Esquecer-se deles aqui e um erro que rebenta logo;
     * esquecer-se deles em cada sitio que cria um item e um erro que so se ve
     * meses depois, num recibo que mudou.
     */
    @jakarta.persistence.PrePersist
    void fecharAsCopias() {
        if (produtoNome == null && produto != null) {
            produtoNome = produto.getNome();
        }
        totalDeLinha = totalDaLinha();
    }

    private static BigDecimal arredondar(BigDecimal valor) {
        return valor.setScale(CASAS_DE_DINHEIRO, RoundingMode.HALF_UP);
    }
}
