import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { BarraDeProporcao } from '../../components/BarraDeProporcao';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Filtros } from '../../components/Filtros';
import { Carregando } from '../../components/Carregando';
import { GraficoDeBarras, type PontoDoGrafico } from '../../components/GraficoDeBarras';
import { IconeDescarregar } from '../../components/Icone';
import { Segmentado } from '../../components/Segmentado';
import { Vazio } from '../../components/Vazio';
import { mensagemDoErro } from '../../lib/api';
import { formatarData, formatarDia, haDias, hoje } from '../../lib/datas';
import { plural } from '../../lib/niveis';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import {
  exportarCsv,
  useMaisVendidos,
  useRelatorioDiario,
  useValorDoStock,
  type Intervalo,
} from './useRelatorios';

type Periodo = 'hoje' | 'semana' | 'mes' | 'personalizado';

const NOME_DO_PERIODO: Record<Exclude<Periodo, 'personalizado'>, string> = {
  hoje: 'Hoje',
  semana: 'Últimos 7 dias',
  mes: 'Últimos 30 dias',
};

/** O período em poucas palavras, para a linha dos filtros no telemóvel. */
function periodoEmPalavras(periodo: Periodo, intervalo: Intervalo): string {
  if (periodo === 'personalizado') {
    return intervalo.de === intervalo.ate
      ? formatarData(intervalo.de)
      : `${formatarData(intervalo.de)} a ${formatarData(intervalo.ate)}`;
  }
  return NOME_DO_PERIODO[periodo];
}

function intervaloDe(periodo: Periodo, atual: Intervalo): Intervalo {
  switch (periodo) {
    case 'hoje':
      return { de: hoje(), ate: hoje() };
    case 'semana':
      return { de: haDias(6), ate: hoje() };
    case 'mes':
      return { de: haDias(29), ate: hoje() };
    default:
      return atual;
  }
}

/** Dia curto para o eixo do gráfico: "2026-10-16" dá "16/10". */
function diaCurto(dia: string): string {
  const [, mes, data] = dia.split('-');
  return `${data}/${mes}`;
}

/** Relatórios: receita, lucro, mais vendidos, valor do stock e CSV. */
type Assunto = 'movimento' | 'produtos' | 'stock';

const ASSUNTOS: { valor: Assunto; nome: string }[] = [
  { valor: 'movimento', nome: 'O movimento' },
  { valor: 'produtos', nome: 'Produtos' },
  { valor: 'stock', nome: 'Valor do stock' },
];

export function EcraDeRelatorios() {
  const [periodo, setPeriodo] = useState<Periodo>('hoje');
  const [intervalo, setIntervalo] = useState<Intervalo>({ de: hoje(), ate: hoje() });
  const [erroDoCsv, setErroDoCsv] = useState<string | null>(null);
  const [aExportar, setAExportar] = useState(false);

  /*
   * Um assunto de cada vez. Os três viviam no mesmo ecrã com o mesmo peso,
   * e o dono que abre isto de manhã para ver o que falta tinha de o
   * procurar no meio do resto.
   */
  const [assunto, setAssunto] = useState<Assunto>('movimento');

  const diario = useRelatorioDiario(intervalo);
  const maisVendidos = useMaisVendidos(intervalo);
  const valorDoStock = useValorDoStock();

  function escolherPeriodo(novo: Periodo) {
    setPeriodo(novo);
    setIntervalo((atual) => intervaloDe(novo, atual));
  }

  async function descarregarCsv() {
    setErroDoCsv(null);
    setAExportar(true);
    try {
      await exportarCsv(intervalo);
    } catch (erro) {
      setErroDoCsv(mensagemDoErro(erro));
    } finally {
      setAExportar(false);
    }
  }

  const totais = diario.data?.totais;
  const receita = totais?.receita ?? 0;
  const lucro = totais?.lucro ?? 0;
  // Quanto de cada 100 MT vendidos fica na loja.
  const margem = receita > 0 ? Math.round((lucro / receita) * 100) : 0;
  const receitaPorForma = diario.data?.porFormaPagamento ?? [];
  const totalPorForma = receitaPorForma.reduce((soma, forma) => soma + forma.receita, 0);

  const pontos: PontoDoGrafico[] = (diario.data?.dias ?? []).map((dia) => ({
    etiqueta: diaCurto(dia.dia),
    descricao: formatarDia(dia.dia),
    primeiro: dia.receita,
    segundo: dia.lucro,
  }));

  return (
    <section>
      <CabecalhoDePagina
        titulo="Relatórios"
        subtitulo="Receita, lucro e stock. Só contam vendas ativas — as canceladas ficam de fora."
        acoes={
          <button
            type="button"
            className="botao botao--principal"
            disabled={aExportar}
            onClick={() => void descarregarCsv()}
          >
            <IconeDescarregar className="botao__icone" />
            {aExportar ? 'A exportar…' : 'Exportar CSV'}
          </button>
        }
      />

      <Filtros resumo={periodoEmPalavras(periodo, intervalo)}>
        <Segmentado
          etiqueta="Período"
          valor={periodo}
          opcoes={[
            { valor: 'hoje', nome: 'Hoje' },
            { valor: 'semana', nome: '7 dias' },
            { valor: 'mes', nome: '30 dias' },
            { valor: 'personalizado', nome: 'Escolher' },
          ]}
          aoMudar={escolherPeriodo}
        />

        <label className="campo">
          <span className="campo__etiqueta">De</span>
          <input
            type="date"
            value={intervalo.de}
            max={intervalo.ate}
            onChange={(evento) => {
              setPeriodo('personalizado');
              setIntervalo((atual) => ({ ...atual, de: evento.target.value }));
            }}
          />
        </label>
        <label className="campo">
          <span className="campo__etiqueta">Até</span>
          <input
            type="date"
            value={intervalo.ate}
            min={intervalo.de}
            max={hoje()}
            onChange={(evento) => {
              setPeriodo('personalizado');
              setIntervalo((atual) => ({ ...atual, ate: evento.target.value }));
            }}
          />
        </label>
      </Filtros>

      {erroDoCsv && <Aviso tipo="erro">{erroDoCsv}</Aviso>}
      {diario.error && <Aviso tipo="erro">{mensagemDoErro(diario.error)}</Aviso>}

      {/* ----------------------------------------------------- indicadores */}

      <div className="resumos">
        <div className="resumo">
          <span className="resumo__titulo">Vendas</span>
          <strong className="resumo__valor">{totais?.vendas ?? 0}</strong>
          <span className="resumo__nota">registadas no período</span>
        </div>
        <div className="resumo resumo--destaque">
          <span className="resumo__titulo">Receita</span>
          <strong className="resumo__valor">{formatMT(receita)}</strong>
          <span className="resumo__nota">já com os descontos aplicados</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Lucro</span>
          <strong className="resumo__valor">{formatMT(lucro)}</strong>
          <span className="resumo__nota">venda menos compra, menos descontos</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Margem</span>
          <strong className="resumo__valor">{margem}%</strong>
          <span className="resumo__nota">do que vende, fica na loja</span>
        </div>
      </div>

      <Segmentado etiqueta="Assunto" valor={assunto} opcoes={ASSUNTOS} aoMudar={setAssunto} />

      {assunto === 'movimento' && (
        <>
          <div className="painel seccao">
            <div className="painel__cabecalho">
              <div>
                <h2 className="painel__titulo">Receita e lucro por dia</h2>
                <p className="painel__legenda">
                  Os dois já sem descontos. Os números estão na tabela abaixo.
                </p>
              </div>
            </div>

            <div className="painel__corpo">
              {diario.isPending && <Carregando texto="A calcular…" />}
              {!diario.isPending && pontos.length === 0 && (
                <Vazio
                  titulo="Sem vendas neste período"
                  texto="Escolha outro intervalo ou registe uma venda no balcão."
                />
              )}
              {pontos.length > 0 && (
                <GraficoDeBarras
                  pontos={pontos}
                  nomePrimeiro="Receita"
                  nomeSegundo="Lucro"
                  titulo="Receita e lucro por dia"
                />
              )}
            </div>

            {(diario.data?.dias.length ?? 0) > 0 && (
              <div className="tabela-envolvente">
                <table className="tabela tabela--numerica tabela--adaptavel">
                  <caption className="so-leitor">Receita e lucro, dia a dia</caption>
                  <thead>
                    <tr>
                      <th scope="col">Dia</th>
                      <th scope="col">Vendas</th>
                      <th scope="col">Receita</th>
                      <th scope="col">Desconto</th>
                      <th scope="col">Lucro</th>
                    </tr>
                  </thead>
                  <tbody>
                    {diario.data?.dias.map((dia) => (
                      <tr key={dia.dia}>
                        <th scope="row">{formatarDia(dia.dia)}</th>
                        <td data-etiqueta="Vendas">{dia.vendas}</td>
                        <td data-etiqueta="Receita">{formatMT(dia.receita)}</td>
                        <td data-etiqueta="Desconto">{formatMT(dia.desconto)}</td>
                        <td data-etiqueta="Lucro">{formatMT(dia.lucro)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="painel">
            <div className="painel__cabecalho">
              <h2 className="painel__titulo">Formas de pagamento</h2>
            </div>
            <div className="painel__corpo">
              {receitaPorForma.length === 0 ? (
                <Vazio titulo="Sem pagamentos no período" />
              ) : (
                <div className="proporcoes">
                  {receitaPorForma.map((forma) => (
                    <BarraDeProporcao
                      key={forma.formaPagamento}
                      nome={forma.nome}
                      valor={forma.receita}
                      total={totalPorForma}
                      nota={`${forma.vendas} venda${forma.vendas === 1 ? '' : 's'}`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {assunto === 'produtos' && (
        <div className="painel">
          <div className="painel__cabecalho">
            <div>
              <h2 className="painel__titulo">Produtos mais vendidos</h2>
              <p className="painel__legenda">Por quantidade, em unidades base</p>
            </div>
          </div>

          {maisVendidos.isPending && <Carregando texto="A calcular…" />}
          {maisVendidos.error && (
            <div className="painel__corpo">
              <Aviso tipo="erro">{mensagemDoErro(maisVendidos.error)}</Aviso>
            </div>
          )}
          {maisVendidos.data?.length === 0 && <Vazio titulo="Sem vendas neste período" />}

          {(maisVendidos.data?.length ?? 0) > 0 && (
            <div className="tabela-envolvente">
              <table className="tabela tabela--numerica tabela--adaptavel">
                <caption className="so-leitor">
                  Produtos mais vendidos, por quantidade em unidades base
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">Quantidade</th>
                    <th scope="col">Receita</th>
                    <th scope="col">Lucro</th>
                  </tr>
                </thead>
                <tbody>
                  {maisVendidos.data?.map((produto) => (
                    <tr key={produto.produtoId}>
                      <th scope="row">{produto.nome}</th>
                      <td data-etiqueta="Quantidade">
                        {formatarQuantidade(produto.unidadesBase)}{' '}
                        {plural(produto.unidadeBase, produto.unidadesBase)}
                      </td>
                      <td data-etiqueta="Receita">{formatMT(produto.receita)}</td>
                      <td data-etiqueta="Lucro">{formatMT(produto.lucro)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {assunto === 'stock' && (
        <div className="painel seccao">
          <div className="painel__cabecalho">
            <div>
              <h2 className="painel__titulo">Valor do stock</h2>
              <p className="painel__legenda">
                Custo pelo nível de compra, venda ao preço de balcão. Não depende do período.
              </p>
            </div>
            {valorDoStock.data && (
              <div className="painel__numeros">
                <span>
                  <span className="painel__legenda">Ao custo</span>
                  <strong>{formatMT(valorDoStock.data.totalDeCusto)}</strong>
                </span>
                <span>
                  <span className="painel__legenda">A preço de venda</span>
                  <strong>{formatMT(valorDoStock.data.totalDeVenda)}</strong>
                </span>
              </div>
            )}
          </div>

          {valorDoStock.isPending && <Carregando texto="A calcular…" />}
          {valorDoStock.error && (
            <div className="painel__corpo">
              <Aviso tipo="erro">{mensagemDoErro(valorDoStock.error)}</Aviso>
            </div>
          )}
          {valorDoStock.data?.produtos.conteudo.length === 0 && (
            <Vazio titulo="Não há produtos com stock." />
          )}

          {(valorDoStock.data?.produtos.conteudo.length ?? 0) > 0 && (
            <div className="tabela-envolvente">
              <table className="tabela tabela--numerica tabela--adaptavel">
                <caption className="so-leitor">Valor do stock por produto</caption>
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">Stock</th>
                    <th scope="col">Ao custo</th>
                    <th scope="col">A preço de venda</th>
                  </tr>
                </thead>
                <tbody>
                  {valorDoStock.data?.produtos.conteudo.map((produto) => (
                    <tr key={produto.produtoId}>
                      <th scope="row">{produto.nome}</th>
                      <td data-etiqueta="Stock">
                        {formatarQuantidade(produto.stock)}{' '}
                        {plural(produto.unidadeBase, produto.stock)}
                      </td>
                      <td data-etiqueta="Ao custo">{formatMT(produto.valorDeCusto)}</td>
                      <td data-etiqueta="A preço de venda">{formatMT(produto.valorDeVenda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
