package com.bottlestore.auth;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Perfis dos utilizadores.
 *
 * <p>Esta e a unica tabela sem {@code @TenantId}, porque e dela que a loja do
 * pedido se descobre -- se as consultas ja viessem filtradas por loja, nao
 * havia como fazer a primeira. O preco e que o filtro passa a ser trabalho de
 * quem escreve a consulta, e e por isso que todos os metodos daqui pedem o
 * {@code tenantId} e nenhum herda um {@code findAll} que o ignore.
 *
 * <p>A excepcao e {@link #findByAuthId}, a consulta do inicio de cada pedido:
 * essa procura em todas as lojas de proposito, porque e ela que responde a
 * pergunta "de que loja e esta pessoa?".
 */
public interface PerfilRepository extends JpaRepository<Perfil, UUID> {

    /**
     * A pessoa a quem pertence um {@code sub} de token, em qualquer loja.
     *
     * <p>Nao filtra por loja porque e ela que a determina. E o unico sitio do
     * codigo onde isso e correcto.
     */
    Optional<Perfil> findByAuthId(UUID authId);

    /**
     * A pessoa a quem pertence um email, em qualquer loja.
     *
     * <p>Nao filtra por loja de proposito: o email e o login, e quem o escreve
     * no ecra de entrada ainda nao disse a que loja pertence. E o unico outro
     * sitio, com o {@code findByAuthId}, onde isso e correcto.
     */
    Optional<Perfil> findByEmailIgnoreCase(String email);

    /**
     * Ha alguem que consiga entrar?
     *
     * <p>Usado uma vez, no arranque, pelo {@link PrimeiroDono}: se ninguem tem
     * password, a loja esta fechada de fora e ha que dar a chave a alguem.
     */
    boolean existsByPasswordHashNotNull();

    /**
     * Um perfil dentro de uma loja.
     *
     * <p>Com {@code findById} a seco, o dono da loja A editava o caixa da loja
     * B se lhe acertasse no id. O {@code tenantId} aqui nao e zelo: e o que
     * impede isso.
     */
    Optional<Perfil> findByIdAndTenantId(UUID id, UUID tenantId);

    Page<Perfil> findByTenantIdOrderByNomeAsc(UUID tenantId, Pageable paginacao);

    /** Donos que ainda entram: um dono sem acesso nao serve de nada a loja. */
    long countByTenantIdAndPapelAndAtivoTrue(UUID tenantId, PapelUtilizador papel);

    boolean existsByTenantId(UUID tenantId);
}
