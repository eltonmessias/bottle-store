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
import org.hibernate.annotations.TenantId;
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

    /**
     * O numero humano da venda, sequencial dentro da loja.
     *
     * <p>Nao e o {@code id}: o id e um uuid gerado no telemovel, que serve as
     * maquinas e nao se diz a ninguem. Este e o numero que se escreve no
     * recibo e pelo qual o dono procura uma venda. E atribuido no servico, a
     * partir do contador da loja.
     */
    @Column(name = "number", nullable = false, updatable = false)
    private Long numero;

    @Column(name = "total", nullable = false)
    private BigDecimal total;

    /**
     * A soma das linhas antes do desconto, guardada.
     *
     * <p>Sabe-se derivar -- e o que {@link #subtotal()} faz -- e fica guardada
     * mesmo assim, porque um relatorio que precise dela nao devia ter de abrir
     * os itens de cada venda para a somar. E preenchida ao gravar, a partir
     * dos itens, por isso nao pode divergir deles.
     */
    @Column(name = "subtotal", nullable = false)
    private BigDecimal subtotal;

    @Column(name = "discount", nullable = false)
    private BigDecimal desconto = BigDecimal.ZERO;

    @Column(name = "payment_method", nullable = false)
    private FormaPagamento formaPagamento;

    /** Dinheiro entregue pelo cliente; so faz sentido no pagamento em dinheiro. */
    @Column(name = "amount_received")
    private BigDecimal valorRecebido;

    @Column(name = "change_due", nullable = false)
    private BigDecimal troco = BigDecimal.ZERO;

    @Column(name = "status", nullable = false)
    private EstadoVenda estado = EstadoVenda.ATIVA;

    /** So vem preenchido quando a venda e fiada: e quem ficou a dever. */
    @Column(name = "customer_id")
    private UUID clienteId;

    /**
     * A caixa em que esta venda foi feita.
     *
     * <p>Nulo nas vendas do dono fora de qualquer sessao -- ele vende sempre,
     * com a caixa aberta ou fechada. E isso que impede de ser `not null`.
     */
    @Column(name = "cash_session_id", updatable = false)
    private UUID sessaoDeCaixaId;

    @Column(name = "created_by")
    private UUID criadoPor;

    /**
     * A hora do balcao.
     *
     * <p>Diferente de {@code criadoEm}, que e a hora em que a linha chegou a
     * base. Numa venda feita offline e sincronizada no dia seguinte sao dias
     * diferentes, e o relatorio do dia tem de contar pelo balcao -- senao a
     * caixa de ontem nunca bate.
     */
    @Column(name = "sold_at", nullable = false)
    private OffsetDateTime vendidoEm;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    /** Quem cancelou a venda, e porque. Nulos enquanto a venda esta de pe. */
    @Column(name = "cancelled_by")
    private UUID canceladoPor;

    @Column(name = "cancelled_at")
    private OffsetDateTime canceladoEm;

    @Column(name = "cancel_reason")
    private String motivoDoCancelamento;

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
        // Sem hora de balcao vinda do dispositivo, vale a de agora: a venda
        // esta a acontecer neste momento.
        if (vendidoEm == null) {
            vendidoEm = criadoEm;
        }
        subtotal = subtotal();
    }
}
