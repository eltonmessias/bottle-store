package com.bottlestore.tenant;

import java.util.Optional;
import java.util.UUID;

/**
 * A loja a que o pedido em curso pertence.
 *
 * <p>Fica numa variavel de thread porque e o unico sitio onde o Hibernate a
 * consegue ir buscar: o {@code @TenantId} e resolvido muito abaixo dos
 * controladores, dentro da sessao, e nao ha por onde lhe passar um argumento.
 *
 * <p>Quem a poe tem de a limpar. Nao limpar e pior do que nao a por: o pool
 * reaproveita threads, e a loja da pessoa anterior ficava a espera do pedido
 * seguinte. O {@link FiltroDeTenant} faz as duas coisas no mesmo
 * {@code try/finally}.
 */
public final class ContextoDoTenant {

    /**
     * Usada quando ainda nao se sabe a loja: antes da autenticacao, no arranque,
     * num job. Nao e uma loja a serio, por isso uma consulta filtrada por ela
     * nao devolve nada -- que e exactamente o que se quer. Devolver nada e
     * seguro; devolver a loja errada nao.
     */
    public static final UUID NENHUM = new UUID(0L, 0L);

    private static final ThreadLocal<UUID> ATUAL = new ThreadLocal<>();

    private ContextoDoTenant() {
    }

    public static void definir(UUID tenantId) {
        ATUAL.set(tenantId);
    }

    public static void limpar() {
        ATUAL.remove();
    }

    /** A loja do pedido, ou vazio fora de um pedido autenticado. */
    public static Optional<UUID> atual() {
        return Optional.ofNullable(ATUAL.get());
    }

    /** A loja do pedido, ou {@link #NENHUM} -- para quem nao aceita nulo. */
    public static UUID atualOuNenhum() {
        UUID tenantId = ATUAL.get();
        return tenantId == null ? NENHUM : tenantId;
    }

    /**
     * A loja do pedido, exigindo-a.
     *
     * @throws IllegalStateException se nao houver loja no contexto; e sempre um
     *                               erro de programacao, nunca algo que o
     *                               utilizador possa provocar
     */
    public static UUID exigir() {
        UUID tenantId = ATUAL.get();
        if (tenantId == null || NENHUM.equals(tenantId)) {
            throw new IllegalStateException(
                    "Sem loja no contexto: este código corre fora de um pedido autenticado.");
        }
        return tenantId;
    }
}
