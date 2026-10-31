package com.bottlestore.credit;

import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.credit.dto.DividaDoCliente;
import com.bottlestore.credit.dto.RecebimentoPedido;
import com.bottlestore.credit.dto.RecebimentoResposta;
import com.bottlestore.credit.dto.VendaFiada;
import com.bottlestore.customer.Cliente;
import com.bottlestore.customer.ClienteRepository;
import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import com.bottlestore.sale.Venda;
import com.bottlestore.sale.VendaRepository;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * O fiado: quem deve, quanto, e o que foi pagando.
 *
 * <p>A divida nunca e um campo guardado: e sempre o total da venda menos a
 * soma dos recebimentos. E a mesma regra do stock, pela mesma razao.
 */
@Service
public class CreditoService {

    private final RecebimentoRepository recebimentos;
    private final DividaRepository dividas;
    private final VendaRepository vendas;
    private final ClienteRepository clientes;

    public CreditoService(RecebimentoRepository recebimentos, DividaRepository dividas,
            VendaRepository vendas, ClienteRepository clientes) {
        this.recebimentos = recebimentos;
        this.dividas = dividas;
        this.vendas = vendas;
        this.clientes = clientes;
    }

    /** Uma venda fiada por saldar, como vem da consulta. */
    private record Linha(UUID vendaId, UUID clienteId, OffsetDateTime vendidaEm,
            BigDecimal total, BigDecimal recebido) {

        static Linha de(Object[] colunas) {
            return new Linha(
                    (UUID) colunas[0],
                    (UUID) colunas[1],
                    (OffsetDateTime) colunas[2],
                    (BigDecimal) colunas[3],
                    (BigDecimal) colunas[4]);
        }

        BigDecimal emDivida() {
            return total.subtract(recebido);
        }

        boolean porSaldar() {
            return emDivida().signum() > 0;
        }
    }

    private List<Linha> porSaldar(UUID clienteId) {
        return dividas.fiadasAtivas(FormaPagamento.FIADO, EstadoVenda.ATIVA, clienteId).stream()
                .map(Linha::de)
                .filter(Linha::porSaldar)
                .toList();
    }

    /** Quem deve e quanto, do maior para o menor. */
    @Transactional(readOnly = true)
    public List<DividaDoCliente> porCliente() {
        List<Linha> linhas = porSaldar(null);
        if (linhas.isEmpty()) {
            return List.of();
        }

        Map<UUID, Cliente> porId = clientes
                .findAllById(linhas.stream().map(Linha::clienteId).distinct().toList())
                .stream()
                .collect(Collectors.toMap(Cliente::getId, Function.identity()));

        Map<UUID, List<Linha>> agrupadas = linhas.stream()
                .collect(Collectors.groupingBy(Linha::clienteId, LinkedHashMap::new,
                        Collectors.toList()));

        return agrupadas.entrySet().stream()
                .map(entrada -> {
                    Cliente cliente = porId.get(entrada.getKey());
                    List<Linha> doCliente = entrada.getValue();
                    return new DividaDoCliente(
                            entrada.getKey(),
                            cliente == null ? "(cliente apagado)" : cliente.getNome(),
                            cliente == null ? null : cliente.getTelefone(),
                            doCliente.stream().map(Linha::emDivida)
                                    .reduce(BigDecimal.ZERO, BigDecimal::add),
                            doCliente.size(),
                            doCliente.stream().map(Linha::vendidaEm)
                                    .min(Comparator.naturalOrder())
                                    .orElse(null));
                })
                .sorted(Comparator.comparing(DividaDoCliente::emDivida).reversed())
                .toList();
    }

    /** O que um cliente deve, venda a venda, da mais antiga para a mais nova. */
    @Transactional(readOnly = true)
    public List<VendaFiada> doCliente(UUID clienteId) {
        return porSaldar(clienteId).stream()
                .map(linha -> new VendaFiada(
                        linha.vendaId(),
                        linha.vendidaEm(),
                        linha.total(),
                        linha.recebido(),
                        linha.emDivida(),
                        recebimentos.findByVendaIdOrderByRecebidoEmDesc(linha.vendaId()).stream()
                                .map(RecebimentoResposta::de)
                                .toList()))
                .toList();
    }

    /** Tudo o que esta por receber, somado. Zero quando nao ha fiado nenhum. */
    @Transactional(readOnly = true)
    public BigDecimal totalEmDivida() {
        return porSaldar(null).stream()
                .map(Linha::emDivida)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /**
     * Regista dinheiro recebido de uma venda fiada.
     *
     * <p>Reenviar o mesmo {@code id} devolve o recebimento que ja existe, sem
     * cobrar duas vezes: e o que torna seguro voltar a enviar depois de uma
     * falha de rede.
     */
    @Transactional
    public RecebimentoResposta registar(RecebimentoPedido pedido, UUID criadoPor) {
        UUID id = pedido.id() == null ? UUID.randomUUID() : pedido.id();

        var jaExistente = recebimentos.findById(id);
        if (jaExistente.isPresent()) {
            return RecebimentoResposta.de(jaExistente.get());
        }

        Venda venda = vendas.findById(pedido.vendaId())
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Venda não encontrada: " + pedido.vendaId()));

        if (venda.getFormaPagamento() != FormaPagamento.FIADO) {
            throw new RegraNegocioException("VENDA_NAO_E_FIADA",
                    "Esta venda foi paga na altura; não há nada a receber dela.");
        }
        if (venda.getEstado() == EstadoVenda.CANCELADA) {
            throw new RegraNegocioException("VENDA_CANCELADA",
                    "Esta venda foi cancelada: a mercadoria voltou e não há dívida.");
        }
        if (pedido.formaPagamento() == FormaPagamento.FIADO) {
            throw new RegraNegocioException("FIADO_NAO_PAGA_FIADO",
                    "O recebimento tem de ser em dinheiro, M-Pesa, e-Mola ou cartão.");
        }

        BigDecimal falta = venda.getTotal().subtract(recebimentos.recebidoDa(venda.getId()));
        if (pedido.valor().compareTo(falta) > 0) {
            throw new RegraNegocioException("RECEBIMENTO_A_MAIS",
                    "Esta venda só tem %s por receber.".formatted(falta.toPlainString()));
        }

        Recebimento recebimento = new Recebimento(id);
        recebimento.setVendaId(venda.getId());
        recebimento.setValor(pedido.valor());
        recebimento.setFormaPagamento(pedido.formaPagamento());
        recebimento.setNota(pedido.nota() == null || pedido.nota().isBlank()
                ? null
                : pedido.nota().trim());
        recebimento.setCriadoPor(criadoPor);

        return RecebimentoResposta.de(recebimentos.save(recebimento));
    }
}
