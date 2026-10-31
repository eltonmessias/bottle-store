package com.bottlestore.credit;

import com.bottlestore.sale.FormaPagamento;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.TenantId;

/**
 * Dinheiro que o cliente foi pagando de uma venda fiada.
 *
 * <p>Nunca se apaga nem se edita: se foi mal registado, regista-se o
 * contrario. E a mesma regra do stock -- a verdade e a soma dos movimentos, e
 * nao um numero que alguem corrige.
 *
 * <p>O {@code id} vem do dispositivo, como o das vendas: reenviar o mesmo
 * recebimento depois de uma falha de rede nao cobra duas vezes.
 */
@Entity
@Table(name = "credit_payments")
@Getter
@Setter
@NoArgsConstructor
public class Recebimento {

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

    @Column(name = "sale_id", nullable = false, updatable = false)
    private UUID vendaId;

    @Column(name = "amount", nullable = false)
    private BigDecimal valor;

    @Column(name = "payment_method", nullable = false)
    private FormaPagamento formaPagamento;

    @Column(name = "note")
    private String nota;

    @Column(name = "created_by")
    private UUID criadoPor;

    /**
     * Quando o dinheiro entrou de facto.
     *
     * <p>E esta a data que conta na receita e no lucro, nao a da venda fiada:
     * foi a regra que a loja escolheu. Separada de {@code criadoEm} pela mesma
     * razao das outras -- um recebimento anotado no caderno a sabado e lancado
     * na segunda entrou no sabado.
     */
    @Column(name = "received_at", nullable = false)
    private OffsetDateTime recebidoEm;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime criadoEm;

    public Recebimento(UUID id) {
        this.id = id;
    }

    @PrePersist
    void preencherCriadoEm() {
        if (criadoEm == null) {
            criadoEm = OffsetDateTime.now();
        }
        if (recebidoEm == null) {
            recebidoEm = criadoEm;
        }
    }
}
