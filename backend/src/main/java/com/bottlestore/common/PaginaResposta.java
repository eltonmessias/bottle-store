package com.bottlestore.common;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/**
 * Envelope de paginacao usado por todas as listagens.
 *
 * <p>Nao se devolve o {@code Page} do Spring Data diretamente: o seu JSON nao e
 * um contrato estavel entre versoes.
 */
public record PaginaResposta<T>(
        List<T> conteudo,
        int pagina,
        int tamanho,
        long total,
        int totalPaginas) {

    public static <E, T> PaginaResposta<T> de(Page<E> pagina, Function<E, T> conversor) {
        return new PaginaResposta<>(
                pagina.getContent().stream().map(conversor).toList(),
                pagina.getNumber(),
                pagina.getSize(),
                pagina.getTotalElements(),
                pagina.getTotalPages());
    }

    public static <T> PaginaResposta<T> de(Page<T> pagina) {
        return de(pagina, Function.identity());
    }
}
