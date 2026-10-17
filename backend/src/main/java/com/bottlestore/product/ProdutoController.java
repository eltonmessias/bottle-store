package com.bottlestore.product;

import com.bottlestore.common.PaginaResposta;
import com.bottlestore.product.dto.ProdutoPedido;
import com.bottlestore.product.dto.ProdutoResposta;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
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

@RestController
@RequestMapping("/api/products")
public class ProdutoController {

    private final ProdutoService servico;

    public ProdutoController(ProdutoService servico) {
        this.servico = servico;
    }

    /**
     * @param ativos      por omissao devolve so os produtos ativos
     * @param categoriaId filtro opcional por categoria
     * @param q           procura no nome do produto
     */
    @GetMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public PaginaResposta<ProdutoResposta> listar(
            @RequestParam(defaultValue = "true") boolean ativos,
            @RequestParam(required = false) UUID categoriaId,
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "nome", direction = Sort.Direction.ASC)
            Pageable paginacao) {
        return PaginaResposta.de(servico.listar(ativos, categoriaId, q, paginacao));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE', 'CAIXA')")
    public ProdutoResposta porId(@PathVariable UUID id) {
        return servico.porId(id);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ResponseEntity<ProdutoResposta> criar(@Valid @RequestBody ProdutoPedido pedido) {
        return ResponseEntity.status(HttpStatus.CREATED).body(servico.criar(pedido));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ProdutoResposta atualizar(@PathVariable UUID id,
            @Valid @RequestBody ProdutoPedido pedido) {
        return servico.atualizar(id, pedido);
    }

    /** Desativa o produto (nunca apaga, para o histórico de vendas se manter). */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ResponseEntity<Void> desativar(@PathVariable UUID id) {
        servico.desativar(id);
        return ResponseEntity.noContent().build();
    }

    /** Devolve ao balcão um produto que tinha sido desativado. */
    @PostMapping("/{id}/reactivate")
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ProdutoResposta reativar(@PathVariable UUID id) {
        return servico.reativar(id);
    }
}
