package com.bottlestore.product;

import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/**
 * Filtros da listagem do catalogo.
 *
 * <p>Construidos como {@code Specification} em vez de uma consulta com
 * {@code :param is null or ...}: um parametro nulo numa consulta JPQL nao tem
 * tipo e o Postgres recusa-o (ex.: {@code lower(bytea)}). Aqui, o filtro que
 * nao vem simplesmente nao entra na consulta.
 */
public final class FiltrosDeProduto {

    private FiltrosDeProduto() {
    }

    public static Specification<Produto> apenasAtivos() {
        return (produto, consulta, construtor) -> construtor.isTrue(produto.get("ativo"));
    }

    public static Specification<Produto> daCategoria(UUID categoriaId) {
        return (produto, consulta, construtor) ->
                construtor.equal(produto.get("categoria").get("id"), categoriaId);
    }

    /** Procura no nome, sem distinguir maiusculas. */
    public static Specification<Produto> comNomeParecido(String procura) {
        String padrao = "%" + procura.toLowerCase() + "%";
        return (produto, consulta, construtor) ->
                construtor.like(construtor.lower(produto.get("nome")), padrao);
    }

    /** Junta os filtros que vierem preenchidos. */
    public static Specification<Produto> de(boolean apenasAtivos, UUID categoriaId,
            String procura) {
        Specification<Produto> filtro = Specification.where(null);
        if (apenasAtivos) {
            filtro = filtro.and(apenasAtivos());
        }
        if (categoriaId != null) {
            filtro = filtro.and(daCategoria(categoriaId));
        }
        if (procura != null && !procura.isBlank()) {
            filtro = filtro.and(comNomeParecido(procura.trim()));
        }
        return filtro;
    }
}
