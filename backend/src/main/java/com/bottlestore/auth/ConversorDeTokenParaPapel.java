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
 * {@code profiles}. Assim o dono muda um papel na base de dados e passa a
 * valer logo, sem esperar que o token do funcionario expire.
 */
@Component
public class ConversorDeTokenParaPapel implements Converter<Jwt, AbstractAuthenticationToken> {

    private final PerfilService perfis;

    public ConversorDeTokenParaPapel(PerfilService perfis) {
        this.perfis = perfis;
    }

    @Override
    public AbstractAuthenticationToken convert(Jwt token) {
        Perfil perfil = perfis.doToken(token);

        return new JwtAuthenticationToken(
                token,
                List.of(new SimpleGrantedAuthority(perfil.getPapel().getAutoridade())),
                perfil.getNome());
    }
}
