package com.bottlestore.credit;

import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import com.bottlestore.sale.Venda;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/**
 * As vendas fiadas por saldar.
 *
 * <p>A divida nunca e uma coluna: e sempre o total da venda menos a soma dos
 * recebimentos. E a mesma regra do stock, pela mesma razao -- um numero
 * guardado a mao desacerta-se, e aqui o que desacerta e dinheiro.
 *
 * <p>A conta esta escrita uma vez, aqui. Cada linha traz o id da venda, o
 * cliente, quando foi, o total e o que ja se recebeu; quem chama faz a
 * subtracao e agrupa. Com as vendas por saldar de uma bottle store isso e
 * barato, e poupa uma segunda definicao da mesma regra em SQL.
 */
public interface DividaRepository extends Repository<Venda, UUID> {

    @Query("""
            select v.id, v.clienteId, v.vendidoEm, v.total,
                   coalesce((select sum(r.valor) from Recebimento r where r.vendaId = v.id), 0)
            from Venda v
            where v.formaPagamento = :fiado
              and v.estado = :ativa
              and (:clienteId is null or v.clienteId = :clienteId)
            order by v.vendidoEm asc
            """)
    List<Object[]> fiadasAtivas(
            @Param("fiado") FormaPagamento fiado,
            @Param("ativa") EstadoVenda ativa,
            @Param("clienteId") UUID clienteId);
}
