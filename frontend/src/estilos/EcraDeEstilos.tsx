import { useState } from 'react';
import { Aviso } from '../components/Aviso';
import { CabecalhoDePagina } from '../components/CabecalhoDePagina';
import { Carregando } from '../components/Carregando';
import { EsqueletoDeCartoesDeProduto } from '../components/Esqueleto';
import {
  IconeAlerta,
  IconeBalcao,
  IconeCaixa,
  IconeDescarregar,
  IconeGarrafa,
  IconeMais,
  IconeProcurar,
  IconeRecibo,
  IconeRelatorio,
  IconeStock,
  IconeUtilizadores,
} from '../components/Icone';
import { BarraDeProporcao } from '../components/BarraDeProporcao';
import { GraficoDeBarras } from '../components/GraficoDeBarras';
import { Logotipo, LogotipoCompleto } from '../components/Logotipo';
import { Modal } from '../components/Modal';
import { Paginacao } from '../components/Paginacao';
import { Segmentado } from '../components/Segmentado';
import { Vazio } from '../components/Vazio';
import { formatMT } from '../lib/moeda';
import { formatarPorNiveis } from '../lib/niveis';

/**
 * Catálogo visual do sistema de design.
 *
 * Serve para ver as peças todas num sítio só — cores, texto, botões, campos,
 * tabelas, estados — sem ter de passar pelo login nem inventar dados. Só
 * existe em desenvolvimento; a rota não entra na build de produção.
 */
/** Uma semana de vendas inventada, só para o catálogo. */
const DIAS = [
  ['14/10', 12400, 2100],
  ['15/10', 9800, 1650],
  ['16/10', 16500, 2150],
  ['17/10', 7200, 1180],
  ['18/10', 21300, 3400],
  ['19/10', 18750, 2980],
  ['20/10', 11200, 1720],
] as const;

export function EcraDeEstilos() {
  const [modalAberta, setModalAberta] = useState(false);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const [periodo, setPeriodo] = useState<'hoje' | 'semana' | 'mes'>('semana');
  const [pagina, setPagina] = useState(0);

  return (
    <section>
      <CabecalhoDePagina
        titulo="Sistema de design"
        subtitulo="As peças de que os ecrãs são feitos."
        acoes={
          <button type="button" className="botao botao--principal">
            <IconeMais className="botao__icone" />
            Ação principal
          </button>
        }
      />

      <div className="resumos">
        <div className="resumo">
          <span className="resumo__titulo">Vendas</span>
          <strong className="resumo__valor">24</strong>
          <span className="resumo__nota">hoje</span>
        </div>
        <div className="resumo resumo--destaque">
          <span className="resumo__titulo">Receita</span>
          <strong className="resumo__valor">{formatMT(48250)}</strong>
          <span className="resumo__nota">só vendas ativas</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Lucro</span>
          <strong className="resumo__valor">{formatMT(9180)}</strong>
          <span className="resumo__nota">já sem descontos</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Em alerta</span>
          <strong className="resumo__valor">3</strong>
          <span className="resumo__nota">produtos no mínimo</span>
        </div>
      </div>

      <Seccao titulo="Marca">
        <div className="filtros__grupo" style={{ alignItems: 'center', gap: '1.5rem' }}>
          <Logotipo tamanho="pequeno" />
          <Logotipo tamanho="medio" />
          <Logotipo tamanho="grande" />
          <LogotipoCompleto tamanho="medio" />
          <LogotipoCompleto tamanho="pequeno" descricao="Bebidas e tabaco" />
        </div>
      </Seccao>

      <Seccao titulo="Cores">
        <div className="amostras">
          {[
            ['Primária', 'var(--primaria)'],
            ['Positivo', 'var(--positivo)'],
            ['Alerta', 'var(--alerta)'],
            ['Erro', 'var(--erro)'],
            ['Superfície', 'var(--superficie)'],
            ['Fundo', 'var(--fundo)'],
            ['Borda', 'var(--borda-forte)'],
            ['Texto', 'var(--texto)'],
          ].map(([nome, cor]) => (
            <div key={nome} className="amostra">
              <span className="amostra__cor" style={{ background: cor }} />
              <span className="amostra__nome">{nome}</span>
            </div>
          ))}
        </div>
      </Seccao>

      <Seccao titulo="Texto">
        <h1>Título de ecrã</h1>
        <h2>Título de secção</h2>
        <p>
          Texto base da aplicação. Os números usam sempre o mesmo espaço:{' '}
          <strong className="mono-numero">{formatMT(1234.5)}</strong>.
        </p>
        <p className="pequeno texto-suave">Texto de apoio, para contexto e notas.</p>
      </Seccao>

      <Seccao titulo="Botões">
        <div className="filtros__grupo">
          <button type="button" className="botao botao--principal">
            Principal
          </button>
          <button type="button" className="botao botao--positivo">
            Confirmar venda
          </button>
          <button type="button" className="botao">
            Secundário
          </button>
          <button type="button" className="botao botao--perigo">
            Cancelar venda
          </button>
          <button type="button" className="botao botao--discreto">
            Discreto
          </button>
          <button type="button" className="botao" disabled>
            Desativado
          </button>
          <button type="button" className="botao botao--pequeno">
            Pequeno
          </button>
          <button type="button" className="botao botao--grande">
            Grande
          </button>
        </div>
      </Seccao>

      <Seccao titulo="Campos">
        <div className="formulario__par">
          <label className="campo">
            <span className="campo__etiqueta">Nome do produto</span>
            <input defaultValue="Cigarros SM" />
          </label>
          <div className="campo campo--com-icone">
            <label className="campo__etiqueta" htmlFor="estilos-procura">
              Procurar
            </label>
            <IconeProcurar className="campo__icone" />
            <input id="estilos-procura" type="search" placeholder="Nome do produto" />
          </div>
          <label className="campo">
            <span className="campo__etiqueta">Forma de pagamento</span>
            <select defaultValue="mpesa">
              <option value="dinheiro">Dinheiro</option>
              <option value="mpesa">M-Pesa</option>
            </select>
          </label>
          <label className="campo">
            <span className="campo__etiqueta">Preço de venda</span>
            <input defaultValue="-50" aria-invalid />
            <span className="campo__erro">O preço de venda não pode ser negativo.</span>
          </label>
        </div>
        <label className="caixa-de-visto">
          <input type="checkbox" defaultChecked />
          Mostrar também os desativados
        </label>
      </Seccao>

      <Seccao titulo="Etiquetas e avisos">
        <div className="filtros__grupo">
          <span className="etiqueta">neutra</span>
          <span className="etiqueta etiqueta--primaria">3 artigos</span>
          <span className="etiqueta etiqueta--positiva">enviada</span>
          <span className="etiqueta etiqueta--alerta">no mínimo</span>
          <span className="etiqueta etiqueta--erro">cancelada</span>
        </div>
        <Aviso>Informação simples, sem alarme.</Aviso>
        <Aviso tipo="alerta">O stock deste produto chegou ao mínimo.</Aviso>
        <Aviso tipo="erro">
          Stock insuficiente para Cigarros SM: existem 150 unidade e foram pedidas 200.
        </Aviso>
        <Aviso tipo="sucesso">Está tudo enviado. Não há nada à espera.</Aviso>
      </Seccao>

      <Seccao titulo="Período e gráfico">
        <Segmentado
          etiqueta="Período"
          valor={periodo}
          opcoes={[
            { valor: 'hoje', nome: 'Hoje' },
            { valor: 'semana', nome: '7 dias' },
            { valor: 'mes', nome: '30 dias' },
          ]}
          aoMudar={setPeriodo}
        />

        <div className="painel">
          <div className="painel__cabecalho">
            <div>
              <h3 className="painel__titulo">Receita e lucro por dia</h3>
              <p className="painel__legenda">Os dois já sem descontos.</p>
            </div>
          </div>
          <div className="painel__corpo">
            <GraficoDeBarras
              pontos={DIAS.map(([etiqueta, receita, lucro]) => ({
                etiqueta,
                descricao: etiqueta,
                primeiro: receita,
                segundo: lucro,
              }))}
              nomePrimeiro="Receita"
              nomeSegundo="Lucro"
              titulo="Receita e lucro por dia"
            />
          </div>
        </div>

        <div className="painel">
          <div className="painel__cabecalho">
            <h3 className="painel__titulo">Formas de pagamento</h3>
          </div>
          <div className="painel__corpo">
            <div className="proporcoes">
              <BarraDeProporcao nome="M-Pesa" valor={28400} total={48250} nota="14 vendas" />
              <BarraDeProporcao nome="Dinheiro" valor={14600} total={48250} nota="8 vendas" />
              <BarraDeProporcao nome="e-Mola" valor={5250} total={48250} nota="2 vendas" />
            </div>
          </div>
        </div>
      </Seccao>

      <Seccao titulo="Tabela">
        <div className="painel tabela-envolvente">
          <table className="tabela tabela--numerica tabela--adaptavel">
            <caption className="tabela__legenda">Stock em unidades base</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Stock</th>
                <th scope="col">Mínimo</th>
                <th scope="col">Valor</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Cigarros SM</th>
                <td data-etiqueta="Stock">800 unidade</td>
                <td data-etiqueta="Mínimo">100</td>
                <td data-etiqueta="Valor">{formatMT(28000)}</td>
              </tr>
              <tr className="linha--alerta">
                <th scope="row">Cerveja 2M</th>
                <td data-etiqueta="Stock">18 unidade</td>
                <td data-etiqueta="Mínimo">24</td>
                <td data-etiqueta="Valor">{formatMT(1080)}</td>
              </tr>
              <tr>
                <th scope="row">Vinho Tinto</th>
                <td data-etiqueta="Stock">42 garrafa</td>
                <td data-etiqueta="Mínimo">10</td>
                <td data-etiqueta="Valor">{formatMT(25200)}</td>
              </tr>
            </tbody>
          </table>
          <Paginacao pagina={pagina} tamanho={25} total={64} aoMudarPagina={setPagina} />
        </div>
      </Seccao>

      <Seccao titulo="Produto no balcão">
        <ul className="produtos-grelha">
          <li className="produto-cartao">
            <div className="produto-cartao__topo">
              <div>
                <h2 className="produto-cartao__nome">Cigarros SM</h2>
                <span className="produto-cartao__categoria">Cigarros</span>
              </div>
              <span className="etiqueta">800 unidade</span>
            </div>
            <div className="niveis-botoes">
              <button type="button" className="nivel-botao">
                <span className="nivel-botao__nome">
                  Caixa
                  <span className="nivel-botao__equivalencia">200 unidade</span>
                </span>
                <span className="nivel-botao__preco">{formatMT(8000)}</span>
              </button>
              <button type="button" className="nivel-botao">
                <span className="nivel-botao__nome">
                  Maço
                  <span className="nivel-botao__equivalencia">20 unidade</span>
                </span>
                <span className="nivel-botao__preco">{formatMT(850)}</span>
              </button>
              <button type="button" className="nivel-botao" disabled>
                <span className="nivel-botao__nome">
                  Unidade
                  <span className="nivel-botao__equivalencia">1 unidade</span>
                </span>
                <span className="nivel-botao__preco">{formatMT(50)}</span>
              </button>
            </div>
          </li>

          <li className="painel">
            <div className="painel__cabecalho">
              <h2 className="painel__titulo">Venda</h2>
              <span className="etiqueta etiqueta--primaria">2 artigos</span>
            </div>
            <div className="painel__corpo">
              <dl className="totais">
                <div className="totais__linha">
                  <dt>Subtotal</dt>
                  <dd>{formatMT(16150)}</dd>
                </div>
                <div className="totais__linha">
                  <dt>Desconto</dt>
                  <dd>−{formatMT(150)}</dd>
                </div>
                <div className="totais__linha totais__linha--destaque">
                  <dt>Total a pagar</dt>
                  <dd>{formatMT(16000)}</dd>
                </div>
              </dl>
            </div>
          </li>
        </ul>
      </Seccao>

      <Seccao titulo="Stock repartido pelos níveis">
        <p className="texto-suave pequeno">
          O stock vive numa só unidade; estas frases são a tradução para como se conta na loja.
          Castle Lite: a caixa leva 4 embalagens.
        </p>
        <div className="painel tabela-envolvente">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Em unidades base</th>
                <th scope="col">Como se diz na loja</th>
              </tr>
            </thead>
            <tbody>
              {[8, 7, 4, 3, 1, 0].map((unidades) => (
                <tr key={unidades}>
                  <th scope="row">
                    {unidades} {unidades === 1 ? 'embalagem' : 'embalagens'}
                  </th>
                  <td>
                    {formatarPorNiveis(unidades, {
                      unidadeBase: 'embalagem',
                      niveis: [
                        { nome: 'Caixa', fatorBase: 4 },
                        { nome: 'Embalagem', fatorBase: 1 },
                      ],
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Seccao>

      <Seccao titulo="Estados">
        <EsqueletoDeCartoesDeProduto quantos={2} texto="A carregar os produtos…" />
        <div className="painel">
          <Carregando texto="A carregar as vendas…" />
        </div>
        <Aviso
          tipo="erro"
          acao={
            <button type="button" className="botao botao--pequeno">
              Tentar outra vez
            </button>
          }
        >
          Não foi possível carregar os produtos.
        </Aviso>
        <div className="painel">
          <Vazio
            titulo="Não há vendas neste intervalo."
            texto="Escolha outras datas ou registe uma venda no balcão."
            acao={
              <button type="button" className="botao">
                Ver hoje
              </button>
            }
          />
        </div>
        <div className="estilos__linha">
          <button type="button" className="botao" onClick={() => setModalAberta(true)}>
            Abrir uma janela
          </button>
          <button type="button" className="botao" onClick={() => setFolhaAberta(true)}>
            Abrir uma folha
          </button>
        </div>
      </Seccao>

      <Seccao titulo="Ícones">
        <div className="icones">
          {[
            IconeGarrafa,
            IconeBalcao,
            IconeRecibo,
            IconeCaixa,
            IconeStock,
            IconeRelatorio,
            IconeUtilizadores,
            IconeProcurar,
            IconeDescarregar,
            IconeAlerta,
          ].map((Icone, posicao) => (
            <span key={posicao} className="icones__item">
              <Icone />
            </span>
          ))}
        </div>
      </Seccao>

      {folhaAberta && (
        <Modal titulo="Venda" variante="folha" aoFechar={() => setFolhaAberta(false)}>
          <p className="formulario__nota">
            A folha sobe do fundo e fica ao alcance do polegar. É assim que a venda em curso se
            mostra num telemóvel.
          </p>
        </Modal>
      )}

      {modalAberta && (
        <Modal titulo="Entrada de stock" aoFechar={() => setModalAberta(false)}>
          <form className="formulario">
            <p className="formulario__nota">Cigarros SM · stock atual 800 unidade</p>
            <label className="campo">
              <span className="campo__etiqueta">Quantidade</span>
              <input defaultValue="2" />
            </label>
            <p className="formulario__nota">
              Entram <strong>400 unidade</strong>. Stock depois: <strong>1 200</strong>.
            </p>
            <div className="formulario__botoes">
              <button type="button" className="botao" onClick={() => setModalAberta(false)}>
                Cancelar
              </button>
              <button type="button" className="botao botao--principal">
                Registar
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}

function Seccao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="estilos__seccao">
      <h2 className="estilos__titulo">{titulo}</h2>
      <div className="estilos__corpo">{children}</div>
    </section>
  );
}
