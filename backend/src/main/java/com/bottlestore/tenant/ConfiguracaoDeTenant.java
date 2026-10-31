package com.bottlestore.tenant;

import javax.sql.DataSource;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Embrulha a fonte de dados para que cada ligacao entregue leve a loja consigo.
 *
 * <p>E um {@code BeanPostProcessor} e nao uma fonte de dados nova de proposito:
 * assim o Spring Boot continua a construir a dele, com o pool e toda a
 * configuracao de {@code spring.datasource.*}, e isto so lhe poe uma camada
 * por cima. Declarar aqui uma fonte propria significava reconstrui-la a mao e
 * perder o que nao fosse copiado -- e a configuracao que falta e sempre a que
 * so se nota em producao.
 */
@Configuration
public class ConfiguracaoDeTenant {

    @Bean
    public static BeanPostProcessor embrulharFonteDeDadosComTenant() {
        return new BeanPostProcessor() {
            @Override
            public Object postProcessAfterInitialization(Object bean, String nome) {
                if (bean instanceof DataSource fonte
                        && !(bean instanceof FonteDeDadosComTenant)) {
                    return new FonteDeDadosComTenant(fonte);
                }
                return bean;
            }
        };
    }
}
