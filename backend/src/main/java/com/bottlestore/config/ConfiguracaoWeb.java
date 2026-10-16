package com.bottlestore.config;

import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import com.bottlestore.stock.TipoMovimento;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * CORS e conversao de parametros.
 *
 * <p>CORS restrito as origens configuradas em {@code app.cors.allowed-origins}
 * (variavel de ambiente CORS_ALLOWED_ORIGINS). Nunca usar "*".
 */
@Configuration
public class ConfiguracaoWeb implements WebMvcConfigurer {

    private final List<String> origensPermitidas;

    public ConfiguracaoWeb(@Value("${app.cors.allowed-origins}") List<String> origensPermitidas) {
        this.origensPermitidas = origensPermitidas;
    }

    @Override
    public void addCorsMappings(CorsRegistry registo) {
        registo.addMapping("/api/**")
                .allowedOrigins(origensPermitidas.toArray(String[]::new))
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("Authorization", "Content-Type")
                .maxAge(3600);
    }

    /**
     * Nos parametros de query as enumeracoes vem com os mesmos valores que no
     * JSON — {@code ?estado=cancelada}, nao {@code CANCELADA}. Sem isto, o
     * Spring converteria pelo nome da constante.
     */
    @Override
    public void addFormatters(FormatterRegistry registo) {
        registo.addConverter(String.class, EstadoVenda.class, EstadoVenda::de);
        registo.addConverter(String.class, FormaPagamento.class, FormaPagamento::de);
        registo.addConverter(String.class, TipoMovimento.class, TipoMovimento::de);
    }
}
