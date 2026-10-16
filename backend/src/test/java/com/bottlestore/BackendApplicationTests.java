package com.bottlestore;

import org.junit.jupiter.api.Test;

/**
 * Teste de fumo da Fase 0: garante que o modulo compila e os testes correm.
 * O arranque do contexto com Postgres (Testcontainers) entra na Fase 1,
 * quando existir a migracao V1__schema.sql.
 */
class BackendApplicationTests {

    @Test
    void contextoDeTestesArranca() {
        // Sem asserts: valida apenas a infraestrutura de build e testes.
    }
}
