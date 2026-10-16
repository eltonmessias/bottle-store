package com.bottlestore;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;

@DisplayName("Arranque da aplicacao")
class BackendApplicationTests extends TesteIntegracaoBase {

    @Autowired
    private ApplicationContext contexto;

    @Test
    @DisplayName("o contexto arranca e as migracoes do Flyway sao aplicadas")
    void contextoArranca() {
        assertThat(contexto).isNotNull();
    }
}
