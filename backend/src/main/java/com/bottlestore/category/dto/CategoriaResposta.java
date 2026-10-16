package com.bottlestore.category.dto;

import com.bottlestore.category.Categoria;
import java.util.UUID;

public record CategoriaResposta(UUID id, String nome) {

    public static CategoriaResposta de(Categoria categoria) {
        return new CategoriaResposta(categoria.getId(), categoria.getNome());
    }
}
