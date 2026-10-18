package com.bottlestore.customer.dto;

import com.bottlestore.customer.Cliente;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ClienteResposta(
        UUID id,
        String nome,
        String telefone,
        String nota,
        boolean ativo,
        OffsetDateTime criadoEm) {

    public static ClienteResposta de(Cliente cliente) {
        return new ClienteResposta(
                cliente.getId(),
                cliente.getNome(),
                cliente.getTelefone(),
                cliente.getNota(),
                cliente.isAtivo(),
                cliente.getCriadoEm());
    }
}
