package com.bottlestore.credit;

import com.bottlestore.auth.UtilizadorAtual;
import com.bottlestore.credit.dto.DividaDoCliente;
import com.bottlestore.credit.dto.RecebimentoPedido;
import com.bottlestore.credit.dto.RecebimentoResposta;
import com.bottlestore.credit.dto.VendaFiada;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * O fiado.
 *
 * <p>Quem esta ao balcao recebe dinheiro e ve quanto um cliente deve -- e
 * trabalho de balcao, e sem isso nao se sabe se vale a pena fiar mais. A
 * lista de todas as dividas da loja e outra coisa: e dinheiro do negocio, e
 * fica para o gerente e para o dono.
 */
@RestController
@RequestMapping("/api/credit")
public class CreditoController {

    private final CreditoService servico;
    private final UtilizadorAtual utilizador;

    public CreditoController(CreditoService servico, UtilizadorAtual utilizador) {
        this.servico = servico;
        this.utilizador = utilizador;
    }

    /** Quem deve e quanto, do maior para o menor. */
    @GetMapping("/debts")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public List<DividaDoCliente> porCliente() {
        return servico.porCliente();
    }

    /** O que um cliente deve, venda a venda. */
    @GetMapping("/customers/{clienteId}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public List<VendaFiada> doCliente(@PathVariable UUID clienteId) {
        return servico.doCliente(clienteId);
    }

    /** Dinheiro recebido de uma venda fiada. */
    @PostMapping("/payments")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public ResponseEntity<RecebimentoResposta> receber(
            @Valid @RequestBody RecebimentoPedido pedido) {
        RecebimentoResposta recebimento = servico.registar(pedido, utilizador.idOuNulo());
        return ResponseEntity.status(HttpStatus.CREATED).body(recebimento);
    }
}
