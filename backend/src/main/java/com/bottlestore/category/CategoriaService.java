package com.bottlestore.category;

import com.bottlestore.category.dto.CategoriaPedido;
import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoriaService {

    private final CategoriaRepository repositorio;

    public CategoriaService(CategoriaRepository repositorio) {
        this.repositorio = repositorio;
    }

    @Transactional(readOnly = true)
    public Page<Categoria> listar(Pageable paginacao) {
        return repositorio.findAllByOrderByNomeAsc(paginacao);
    }

    @Transactional(readOnly = true)
    public Categoria porId(UUID id) {
        return repositorio.findById(id)
                .orElseThrow(() -> RecursoNaoEncontradoException.categoria(id));
    }

    @Transactional
    public Categoria criar(CategoriaPedido pedido) {
        String nome = pedido.nome().trim();
        if (repositorio.existsByNomeIgnoreCase(nome)) {
            throw new RegraNegocioException("CATEGORIA_DUPLICADA",
                    "Já existe uma categoria chamada \"%s\".".formatted(nome));
        }
        return repositorio.save(new Categoria(nome));
    }
}
