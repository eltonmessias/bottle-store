import { NavLink, Outlet } from 'react-router-dom';
import { EstadoDaLigacao } from '../components/EstadoDaLigacao';
import {
  IconeBalcao,
  IconeCaixa,
  IconeRecibo,
  IconeRelatorio,
  IconeSair,
  IconeStock,
  IconeUtilizadores,
} from '../components/Icone';
import { LimiteDeErro } from '../components/LimiteDeErro';
import { Logotipo, LogotipoCompleto } from '../components/Logotipo';
import { pode, nomeDoPapel, type Permissao } from '../features/auth/permissoes';
import { useSessao } from '../features/auth/useSessao';

interface Entrada {
  para: string;
  nome: string;
  Icone: typeof IconeBalcao;
  fim?: boolean;
  /** Quem não tem esta permissão nem vê a entrada. */
  permissao: Permissao;
  /** Na barra de baixo (telemóvel) só cabe o essencial. */
  noTelemovel?: boolean;
}

const NAVEGACAO: Entrada[] = [
  {
    para: '/',
    nome: 'Balcão',
    Icone: IconeBalcao,
    fim: true,
    noTelemovel: true,
    permissao: 'balcao',
  },
  { para: '/vendas', nome: 'Vendas', Icone: IconeRecibo, noTelemovel: true, permissao: 'vendas' },
  {
    para: '/produtos',
    nome: 'Produtos',
    Icone: IconeCaixa,
    noTelemovel: true,
    permissao: 'catalogo',
  },
  { para: '/stock', nome: 'Stock', Icone: IconeStock, noTelemovel: true, permissao: 'stock' },
  { para: '/clientes', nome: 'Clientes', Icone: IconeUtilizadores, permissao: 'clientes' },
  { para: '/fiado', nome: 'Fiado', Icone: IconeRecibo, permissao: 'fiado' },
  { para: '/relatorios', nome: 'Relatórios', Icone: IconeRelatorio, permissao: 'relatorios' },
  {
    para: '/utilizadores',
    nome: 'Utilizadores',
    Icone: IconeUtilizadores,
    permissao: 'utilizadores',
  },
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
  const entradas = NAVEGACAO.filter((entrada) => pode(perfil?.papel, entrada.permissao));
  const daOperacao = entradas.filter((entrada) => entrada.noTelemovel);
  const doEscritorio = entradas.filter((entrada) => !entrada.noTelemovel);

  return (
    <div className="moldura">
      <aside className="lado">
        <div className="lado__marca">
          <LogotipoCompleto />
        </div>

        <nav className="lado__navegacao" aria-label="Navegação principal">
          <span className="lado__grupo">Operação</span>
          {daOperacao.map(({ para, nome, Icone, fim }) => (
            <NavLink key={para} to={para} end={fim} className="lado__ligacao">
              <Icone />
              {nome}
            </NavLink>
          ))}

          {doEscritorio.length > 0 && (
            <>
              <span className="lado__grupo">Gestão</span>
              {doEscritorio.map(({ para, nome, Icone }) => (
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
          <Logotipo tamanho="pequeno" />
          Big Brother
        </span>

        <span className="topo__espaco" />

        <div className="topo__utilizador">
          <span className="topo__pessoa">
            <span className="topo__nome">{perfil?.nome}</span>
            <span className="topo__papel">{perfil ? nomeDoPapel(perfil.papel) : ''}</span>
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
        {/*
         * Só aparece no papel. Uma folha de vendas impressa sem o nome da
         * loja não diz de quem é, e ao fim de uns meses não se sabe.
         */}
        <div className="marca-impressa" aria-hidden="true">
          <LogotipoCompleto tamanho="pequeno" />
        </div>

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
        {entradas.slice(0, 5).map(({ para, nome, Icone, fim }) => (
          <NavLink key={para} to={para} end={fim} className="navegacao-inferior__ligacao">
            <Icone />
            {nome}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
