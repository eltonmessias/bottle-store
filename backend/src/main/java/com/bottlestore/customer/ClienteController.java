package com.bottlestore.customer;

import com.bottlestore.common.PaginaResposta;
import com.bottlestore.customer.dto.ClientePedido;
import com.bottlestore.customer.dto.ClienteResposta;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Clientes da loja.
 *
 * <p>O caixa le a lista -- vai precisar dela para dizer de quem e a venda --
 * mas quem a mantem e o gerente ou o dono.
 */
@RestController
@RequestMapping("/api/customers")
public class ClienteController {

    private final ClienteService servico;

    public ClienteController(ClienteService servico) {
        this.servico = servico;
    }

    /**
     * @param q      procura no nome ou no telefone
     * @param ativos por omissao devolve so os clientes ativos
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public PaginaResposta<ClienteResposta> listar(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "true") boolean ativos,
            @PageableDefault(size = 50) Pageable paginacao) {

        return PaginaResposta.de(servico.listar(q, ativos ? Boolean.TRUE : null, paginacao),
                ClienteResposta::de);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public ClienteResposta porId(@PathVariable UUID id) {
        return ClienteResposta.de(servico.porId(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ResponseEntity<ClienteResposta> criar(@Valid @RequestBody ClientePedido pedido) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ClienteResposta.de(servico.criar(pedido)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ClienteResposta atualizar(@PathVariable UUID id,
            @Valid @RequestBody ClientePedido pedido) {
        return ClienteResposta.de(servico.atualizar(id, pedido));
    }

    /** Tira o cliente da lista. Nunca apaga: as vendas dele continuam de pé. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ClienteResposta desativar(@PathVariable UUID id) {
        return ClienteResposta.de(servico.desativar(id));
    }

    @PostMapping("/{id}/reactivate")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ClienteResposta reativar(@PathVariable UUID id) {
        return ClienteResposta.de(servico.reativar(id));
    }
}
