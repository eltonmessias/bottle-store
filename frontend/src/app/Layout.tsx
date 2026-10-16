import { NavLink, Outlet } from 'react-router-dom';
import { EstadoDaLigacao } from '../components/EstadoDaLigacao';
import {
  IconeBalcao,
  IconeCaixa,
  IconeGarrafa,
  IconeRecibo,
  IconeRelatorio,
  IconeSair,
  IconeStock,
  IconeUtilizadores,
} from '../components/Icone';
import { LimiteDeErro } from '../components/LimiteDeErro';
import { useSessao } from '../features/auth/useSessao';

interface Entrada {
  para: string;
  nome: string;
  Icone: typeof IconeBalcao;
  fim?: boolean;
  soDono?: boolean;
  /** Na barra de baixo (telemóvel) só cabe o essencial. */
  noTelemovel?: boolean;
}

const NAVEGACAO: Entrada[] = [
  { para: '/', nome: 'Balcão', Icone: IconeBalcao, fim: true, noTelemovel: true },
  { para: '/vendas', nome: 'Vendas', Icone: IconeRecibo, noTelemovel: true },
  { para: '/produtos', nome: 'Produtos', Icone: IconeCaixa, noTelemovel: true },
  { para: '/stock', nome: 'Stock', Icone: IconeStock, noTelemovel: true },
  { para: '/relatorios', nome: 'Relatórios', Icone: IconeRelatorio, soDono: true },
  { para: '/utilizadores', nome: 'Utilizadores', Icone: IconeUtilizadores, soDono: true },
];

/** Iniciais para o avatar: "Dona Maria" dá "DM". */
function iniciais(nome: string): string {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte.charAt(0).toUpperCase())
    .join('');
}

/** Moldura da aplicação: navegação, quem está a usar, e sair. */
export function Layout() {
  const { perfil, sair } = useSessao();
  const eDono = perfil?.dono ?? false;
  const entradas = NAVEGACAO.filter((entrada) => !entrada.soDono || eDono);

  return (
    <div className="moldura">
      <aside className="lado">
        <div className="lado__marca">
          <span className="lado__logotipo">
            <IconeGarrafa />
          </span>
          <span className="lado__nome">
            <strong>Bottle Store</strong>
            <span>Gestão e vendas</span>
          </span>
        </div>

        <nav className="lado__navegacao" aria-label="Navegação principal">
          <span className="lado__grupo">Operação</span>
          {entradas
            .filter((entrada) => !entrada.soDono)
            .map(({ para, nome, Icone, fim }) => (
              <NavLink key={para} to={para} end={fim} className="lado__ligacao">
                <Icone />
                {nome}
              </NavLink>
            ))}

          {eDono && (
            <>
              <span className="lado__grupo">Gestão</span>
              {entradas
                .filter((entrada) => entrada.soDono)
                .map(({ para, nome, Icone }) => (
                  <NavLink key={para} to={para} className="lado__ligacao">
                    <Icone />
                    {nome}
                  </NavLink>
                ))}
            </>
          )}
        </nav>

        <p className="lado__rodape">
          Funciona sem internet enquanto estiver aberta: as vendas ficam no dispositivo e seguem
          quando a ligação voltar.
        </p>
      </aside>

      <header className="topo">
        <span className="topo__marca">
          <span className="topo__logotipo">
            <IconeGarrafa />
          </span>
          Bottle Store
        </span>

        <span className="topo__espaco" />

        <div className="topo__utilizador">
          <span className="topo__pessoa">
            <span className="topo__nome">{perfil?.nome}</span>
            <span className="topo__papel">{eDono ? 'Dono' : 'Funcionário'}</span>
          </span>
          <span className="avatar" aria-hidden="true">
            {iniciais(perfil?.nome ?? '?')}
          </span>
          <button
            type="button"
            className="botao botao--discreto botao--quadrado"
            title="Sair"
            onClick={() => void sair()}
          >
            <IconeSair className="botao__icone" />
            <span className="so-leitor">Sair</span>
          </button>
        </div>
      </header>

      <main className="conteudo">
        <EstadoDaLigacao />

        {/* Um ecrã que falhe não leva a app toda atrás. */}
        <LimiteDeErro>
          <Outlet />
        </LimiteDeErro>

        <footer className="rodape">
          <p>
            A app funciona sem internet enquanto estiver aberta: as vendas ficam guardadas no
            dispositivo e seguem assim que houver ligação.
          </p>
          <p>
            A primeira abertura em cada dispositivo precisa de internet. Ao balcão, convém deixá-la
            aberta.
          </p>
        </footer>
      </main>

      <nav className="navegacao-inferior" aria-label="Navegação">
        {entradas
          .filter((entrada) => entrada.noTelemovel || eDono)
          .slice(0, 5)
          .map(({ para, nome, Icone, fim }) => (
            <NavLink key={para} to={para} end={fim} className="navegacao-inferior__ligacao">
              <Icone />
              {nome}
            </NavLink>
          ))}
      </nav>
    </div>
  );
}
