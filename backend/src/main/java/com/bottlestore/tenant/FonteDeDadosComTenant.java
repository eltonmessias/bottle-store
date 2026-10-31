package com.bottlestore.tenant;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.DelegatingDataSource;

/**
 * Pousa a loja do pedido na sessao do Postgres, para o RLS a poder ler.
 *
 * <p>As politicas criadas na migracao V6 comparam {@code tenant_id} com
 * {@code current_tenant()}, que le {@code app.tenant_id} da sessao. Alguem tem
 * de pousar esse valor, e o unico sitio que serve e aqui: tem de ser na mesma
 * ligacao que a transacao vai usar, e e esta que a entrega.
 *
 * <p>O valor e de sessao, nao de transacao. As ligacoes sao reaproveitadas pelo
 * pool, por isso cada entrega reescreve o que lá estava -- nunca sobra o valor
 * de outra pessoa. Fora de um pedido autenticado pousa a loja nenhuma, que nao
 * tem linhas.
 *
 * <p>Isto e a segunda linha de defesa, nao a primeira. Quem garante hoje o
 * isolamento e o {@code @TenantId} do Hibernate, porque o backend liga-se como
 * dono das tabelas e o dono ignora o RLS. Passa a primeira no dia em que a
 * aplicacao tiver um papel proprio na base com {@code force row level
 * security} -- e para esse dia que isto fica preparado.
 */
public class FonteDeDadosComTenant extends DelegatingDataSource {

    public FonteDeDadosComTenant(DataSource original) {
        super(original);
    }

    @Override
    public Connection getConnection() throws SQLException {
        return preparar(super.getConnection());
    }

    @Override
    public Connection getConnection(String utilizador, String palavraPasse) throws SQLException {
        return preparar(super.getConnection(utilizador, palavraPasse));
    }

    private static Connection preparar(Connection ligacao) throws SQLException {
        UUID tenantId = ContextoDoTenant.atualOuNenhum();
        try (Statement comando = ligacao.createStatement()) {
            // O valor e um UUID, nao texto do utilizador: nao ha aqui por onde
            // injectar nada. Um PreparedStatement nao servia -- `set` nao
            // aceita parametros.
            comando.execute("set app.tenant_id = '" + tenantId + "'");
        } catch (SQLException falha) {
            // Devolver a ligacao antes de propagar, ou o pool perde-a.
            ligacao.close();
            throw falha;
        }
        return ligacao;
    }
}
