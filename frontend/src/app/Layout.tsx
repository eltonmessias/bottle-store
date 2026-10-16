import { NavLink, Outlet } from 'react-router-dom';
import { EstadoDaLigacao } from '../components/EstadoDaLigacao';
import { LimiteDeErro } from '../components/LimiteDeErro';
import { useSessao } from '../features/auth/useSessao';

/** Moldura da aplicação: navegação, quem está a usar, e sair. */
export function Layout() {
  const { perfil, sair } = useSessao();

  return (
    <div className="moldura">
      <header className="barra">
        <span className="barra__marca">Bottle Store</span>

        <nav className="barra__navegacao" aria-label="Navegação principal">
          <NavLink to="/" end className="barra__ligacao">
            Balcão
          </NavLink>
          <NavLink to="/vendas" className="barra__ligacao">
            Vendas
          </NavLink>
          <NavLink to="/produtos" className="barra__ligacao">
            Produtos
          </NavLink>
          <NavLink to="/stock" className="barra__ligacao">
            Stock
          </NavLink>
          {perfil?.dono && (
            <>
              <NavLink to="/relatorios" className="barra__ligacao">
                Relatórios
              </NavLink>
              <NavLink to="/utilizadores" className="barra__ligacao">
                Utilizadores
              </NavLink>
            </>
          )}
        </nav>

        <div className="barra__utilizador">
          <span className="barra__nome">
            {perfil?.nome}
            <span className="barra__papel">{perfil?.dono ? 'Dono' : 'Funcionário'}</span>
          </span>
          <button type="button" className="botao botao--discreto" onClick={() => void sair()}>
            Sair
          </button>
        </div>
      </header>

      <EstadoDaLigacao />

      <main className="pagina">
        {/* Um ecrã que falhe não leva a app toda atrás. */}
        <LimiteDeErro>
          <Outlet />
        </LimiteDeErro>
      </main>

      {/* Limites honestos, à vista de quem usa. */}
      <footer className="rodape">
        <p>
          A app funciona sem internet enquanto estiver aberta: as vendas ficam guardadas no
          dispositivo e seguem assim que houver ligação.
        </p>
        <p>
          A primeira abertura em cada dispositivo precisa de internet. Se a app for totalmente
          fechada sem ligação, pode não reabrir até haver rede — ao balcão, convém deixá-la aberta.
        </p>
      </footer>
    </div>
  );
}
