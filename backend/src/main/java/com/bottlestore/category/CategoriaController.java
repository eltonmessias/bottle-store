package com.bottlestore.category;

import com.bottlestore.category.dto.CategoriaPedido;
import com.bottlestore.category.dto.CategoriaResposta;
import com.bottlestore.common.PaginaResposta;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/categories")
public class CategoriaController {

    private final CategoriaService servico;

    public CategoriaController(CategoriaService servico) {
        this.servico = servico;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public PaginaResposta<CategoriaResposta> listar(
            @PageableDefault(size = 50) Pageable paginacao) {
        return PaginaResposta.de(servico.listar(paginacao), CategoriaResposta::de);
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('DONO', 'GERENTE')")
    public ResponseEntity<CategoriaResposta> criar(@Valid @RequestBody CategoriaPedido pedido) {
        CategoriaResposta criada = CategoriaResposta.de(servico.criar(pedido));
        return ResponseEntity.status(HttpStatus.CREATED).body(criada);
    }
}
