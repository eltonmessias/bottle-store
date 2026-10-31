package com.bottlestore.auth;

import java.util.List;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;

/**
 * Transforma o token do Supabase na autenticacao da aplicacao.
 *
 * <p>As autoridades nao vem do token: vem do papel guardado na tabela
 * {@code users}. Assim o dono muda um papel na base de dados e passa a valer
 * logo, sem esperar que o token da pessoa expire.
 *
 * <p>E tambem aqui que a caixa barra quem nao e dono fora da sessao -- na
 * autenticacao, por pedido, para nao haver endpoint nenhum que se esqueca
 * dela.
 */
@Component
public class ConversorDeTokenParaPapel implements Converter<Jwt, AbstractAuthenticationToken> {

    private final PerfilService perfis;
    private final com.bottlestore.cash.SessaoDeCaixaService caixa;

    public ConversorDeTokenParaPapel(PerfilService perfis,
            com.bottlestore.cash.SessaoDeCaixaService caixa) {
        this.perfis = perfis;
        this.caixa = caixa;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt token) {
        Perfil perfil = perfis.doToken(token);

        // A caixa so se pode perguntar DEPOIS de a loja ser conhecida, e fora
        // da transacao que a descobriu: o Hibernate fixa a loja ao abrir a
        // sessao, e essa abriu antes de haver loja. Por isso e uma chamada a
        // parte, com transacao propria, e nao mais uma linha dentro do
        // doToken.
        caixa.exigirCaixaAberta(perfil);

        return new JwtAuthenticationToken(
                token,
                List.of(new SimpleGrantedAuthority(perfil.getPapel().getAutoridade())),
                perfil.getNome());
    }
}
