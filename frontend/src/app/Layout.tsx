import { NavLink, Outlet } from 'react-router-dom';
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
          <NavLink to="/produtos" className="barra__ligacao">
            Produtos
          </NavLink>
          {perfil?.dono && (
            <NavLink to="/relatorios" className="barra__ligacao">
              Relatórios
            </NavLink>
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

      <main className="pagina">
        <Outlet />
      </main>
    </div>
  );
}
