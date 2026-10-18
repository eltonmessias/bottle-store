package com.bottlestore.customer;

import com.bottlestore.common.RecursoNaoEncontradoException;
import com.bottlestore.common.RegraNegocioException;
import com.bottlestore.customer.dto.ClientePedido;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Os clientes da loja.
 *
 * <p>Dois clientes com o mesmo nome sao quase sempre um engano -- a mesma
 * pessoa registada duas vezes --, e com o fiado a vir a seguir isso partia a
 * divida ao meio. O nome e unico; para distinguir dois homonimos reais usa-se
 * o telefone ou a nota.
 */
@Service
public class ClienteService {

    private final ClienteRepository clientes;

    public ClienteService(ClienteRepository clientes) {
        this.clientes = clientes;
    }

    @Transactional(readOnly = true)
    public Page<Cliente> listar(String procura, Boolean ativos, Pageable paginacao) {
        String texto = procura == null || procura.isBlank() ? null : procura.trim();
        return clientes.procurar(texto, ativos, paginacao);
    }

    @Transactional(readOnly = true)
    public Cliente porId(UUID id) {
        return clientes.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException(
                        "Cliente não encontrado: " + id));
    }

    @Transactional
    public Cliente criar(ClientePedido pedido) {
        String nome = pedido.nome().trim();
        recusarNomeRepetido(nome, null);
        return clientes.save(new Cliente(nome, limpar(pedido.telefone()), limpar(pedido.nota())));
    }

    @Transactional
    public Cliente atualizar(UUID id, ClientePedido pedido) {
        Cliente cliente = porId(id);
        String nome = pedido.nome().trim();
        recusarNomeRepetido(nome, id);

        cliente.setNome(nome);
        cliente.setTelefone(limpar(pedido.telefone()));
        cliente.setNota(limpar(pedido.nota()));
        return cliente;
    }

    /** Tira o cliente da lista sem o apagar: as vendas dele continuam de pe. */
    @Transactional
    public Cliente desativar(UUID id) {
        Cliente cliente = porId(id);
        cliente.setAtivo(false);
        return cliente;
    }

    @Transactional
    public Cliente reativar(UUID id) {
        Cliente cliente = porId(id);
        cliente.setAtivo(true);
        return cliente;
    }

    private void recusarNomeRepetido(String nome, UUID excepto) {
        clientes.findByNomeIgnoreCase(nome)
                .filter(outro -> !outro.getId().equals(excepto))
                .ifPresent(outro -> {
                    throw new RegraNegocioException("CLIENTE_DUPLICADO",
                            "Já existe um cliente chamado \"%s\".".formatted(nome));
                });
    }

    private static String limpar(String valor) {
        if (valor == null) {
            return null;
        }
        String limpo = valor.trim();
        return limpo.isEmpty() ? null : limpo;
    }
}
