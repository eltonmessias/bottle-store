package com.bottlestore.config;

import com.bottlestore.auth.PapelUtilizador;
import com.bottlestore.sale.EstadoVenda;
import com.bottlestore.sale.FormaPagamento;
import com.bottlestore.stock.TipoMovimento;
import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * Conversao de parametros de query.
 *
 * <p>O CORS vive na cadeia de seguranca ({@link ConfiguracaoSeguranca}), para
 * nao haver duas configuracoes a dizer coisas diferentes.
 */
@Configuration
public class ConfiguracaoWeb implements WebMvcConfigurer {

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
        registo.addConverter(String.class, PapelUtilizador.class, PapelUtilizador::de);
    }
}
