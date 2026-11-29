import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { BarraDeProporcao } from '../../components/BarraDeProporcao';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Filtros } from '../../components/Filtros';
import { Carregando } from '../../components/Carregando';
import { GraficoDeBarras, type PontoDoGrafico } from '../../components/GraficoDeBarras';
import { IconeDescarregar, IconePartilhar } from '../../components/Icone';
import { Segmentado } from '../../components/Segmentado';
import { Vazio } from '../../components/Vazio';
import { mensagemDoErro } from '../../lib/api';
import { formatarData, formatarDia, haDias, hoje } from '../../lib/datas';
import { plural } from '../../lib/niveis';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { useSessao } from '../auth/useSessao';
import { descarregarRelatorioEmPdf, margem as margemEmPalavras, variacao } from './pdfDoRelatorio';
import { partilharRelatorio } from './partilhaDoRelatorio';
import {
  exportarCsv,
  useRelatorioCompleto,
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

/** Relatórios: movimento, produtos, categorias, horas, equipa e stock. */
type Assunto = 'movimento' | 'produtos' | 'categorias' | 'horas' | 'equipa' | 'stock';

const ASSUNTOS: { valor: Assunto; nome: string }[] = [
  { valor: 'movimento', nome: 'Movimento' },
  { valor: 'produtos', nome: 'Produtos' },
  { valor: 'categorias', nome: 'Categorias' },
  { valor: 'horas', nome: 'Horas' },
  { valor: 'equipa', nome: 'Equipa' },
  { valor: 'stock', nome: 'Stock' },
];

/** Como a mercadoria saiu: "1 grade · 6 unidades". */
function comoSaiu(niveis: { nome: string; quantidade: number }[]): string {
  if (niveis.length === 0) {
    return '—';
  }
  return niveis
    .map((n) => `${formatarQuantidade(n.quantidade)} ${plural(n.nome, n.quantidade).toLowerCase()}`)
    .join(' · ');
}

/** A hora como se escreve numa escala: 9 dá "09:00". */
function horaCerta(hora: number): string {
  return `${String(hora).padStart(2, '0')}:00`;
}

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

  const [erroDoPdf, setErroDoPdf] = useState<string | null>(null);
  const [aFazerPdf, setAFazerPdf] = useState(false);
  const [aPartilhar, setAPartilhar] = useState(false);
  const [notaDaPartilha, setNotaDaPartilha] = useState<string | null>(null);
  const { perfil } = useSessao();

  const diario = useRelatorioDiario(intervalo);
  const completo = useRelatorioCompleto(intervalo);
  const valorDoStock = useValorDoStock();

  function escolherPeriodo(novo: Periodo) {
    setPeriodo(novo);
    setIntervalo((atual) => intervaloDe(novo, atual));
  }

  async function descarregarPdf() {
    setErroDoPdf(null);
    if (!completo.data) {
      return;
    }
    // A biblioteca do PDF só é descarregada ao primeiro toque. Numa rede
    // fraca isso demora, e por isso o botão diz que está a trabalhar.
    setAFazerPdf(true);
    try {
      // O nome da loja, e não o da pessoa: é um relatório da loja. Vem no
      // `eu()` e não custa um pedido.
      await descarregarRelatorioEmPdf(completo.data, perfil?.loja?.nome ?? 'A minha loja');
    } catch (erro) {
      /*
       * A biblioteca do PDF não vem dentro da aplicação instalada — são
       * perto de 800 KB que só servem para isto. Da primeira vez tem de
       * ser descarregada, e sem rede isso falha com um erro de módulo que
       * não diz nada a ninguém.
       */
      setErroDoPdf(
        navigator.onLine
          ? mensagemDoErro(erro)
          : 'O PDF precisa de ligação da primeira vez. Ligue-se e tente outra vez — ' +
              'depois disso fica guardado no telemóvel.',
      );
    } finally {
      setAFazerPdf(false);
    }
  }

  /**
   * O relatório para onde o dono quiser: WhatsApp, email, o que o telemóvel
   * tiver. Quem escolhe é a folha de partilha do sistema, não a aplicação.
   */
  async function partilhar() {
    setErroDoPdf(null);
    setNotaDaPartilha(null);
    if (!completo.data) {
      return;
    }
    setAPartilhar(true);
    try {
      const nomeDaLoja = perfil?.loja?.nome ?? 'A minha loja';
      const como = await partilharRelatorio(completo.data, nomeDaLoja);

      if (como.tipo === 'partilhado' && !como.comPdf) {
        setNotaDaPartilha('Este aparelho não anexa ficheiros, por isso foi só o resumo.');
      } else if (como.tipo === 'copiado') {
        setNotaDaPartilha('Resumo copiado. Cole-o no WhatsApp ou no email.');
      } else if (como.tipo === 'semSaida') {
        setNotaDaPartilha('Este browser não sabe partilhar. Descarregue o PDF e anexe-o.');
      }
      // Cancelar não é falhar: quem fechou a folha fê-lo de propósito, e um
      // aviso a seguir é a aplicação a ralhar com quem mudou de ideias.
    } catch (erro) {
      setErroDoPdf(
        navigator.onLine
          ? mensagemDoErro(erro)
          : 'A partilha precisa de ligação da primeira vez, para preparar o PDF.',
      );
    } finally {
      setAPartilhar(false);
    }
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
  const receitaPorForma = diario.data?.porFormaPagamento ?? [];
  const totalPorForma = receitaPorForma.reduce((soma, forma) => soma + forma.receita, 0);

  const pontos: PontoDoGrafico[] = (diario.data?.dias ?? []).map((dia) => ({
    etiqueta: diaCurto(dia.dia),
    descricao: formatarDia(dia.dia),
    primeiro: dia.receita,
    segundo: dia.lucro,
  }));

  const pontosDasHoras: PontoDoGrafico[] = (completo.data?.porHora ?? []).map((h) => ({
    etiqueta: horaCerta(h.hora),
    descricao: `${horaCerta(h.hora)} — ${h.vendas} ${h.vendas === 1 ? 'venda' : 'vendas'}`,
    primeiro: h.liquido,
    segundo: h.vendas,
  }));

  return (
    <section>
      <CabecalhoDePagina
        titulo="Relatórios"
        subtitulo="Receita, lucro e stock. Só contam vendas ativas — as canceladas ficam de fora."
        acoes={
          <>
            <button
              type="button"
              className="botao botao--principal"
              disabled={aPartilhar || !completo.data}
              onClick={() => void partilhar()}
            >
              <IconePartilhar className="botao__icone" />
              {aPartilhar ? 'A preparar…' : 'Partilhar'}
            </button>
            <button
              type="button"
              className="botao"
              disabled={aFazerPdf || !completo.data}
              onClick={() => void descarregarPdf()}
            >
              <IconeDescarregar className="botao__icone" />
              {aFazerPdf ? 'A preparar…' : 'PDF'}
            </button>
            <button
              type="button"
              className="botao"
              disabled={aExportar}
              onClick={() => void descarregarCsv()}
            >
              {aExportar ? 'A exportar…' : 'Exportar CSV'}
            </button>
          </>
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
      {erroDoPdf && <Aviso tipo="erro">{erroDoPdf}</Aviso>}
      {notaDaPartilha && <Aviso>{notaDaPartilha}</Aviso>}
      {diario.error && <Aviso tipo="erro">{mensagemDoErro(diario.error)}</Aviso>}
      {completo.error && <Aviso tipo="erro">{mensagemDoErro(completo.error)}</Aviso>}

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
          <strong className="resumo__valor">{margemEmPalavras(lucro, receita)}</strong>
          <span className="resumo__nota">do que vende, fica na loja</span>
        </div>
        {/*
         * Esta compara mercadoria que saiu, e nao dinheiro que entrou -- e a
         * unica das duas de que ha o periodo anterior para comparar. A nota
         * di-lo, porque o numero sozinho parecia contradizer os de cima.
         */}
        <div className="resumo">
          <span className="resumo__titulo">Face ao anterior</span>
          <strong className="resumo__valor">
            {completo.data
              ? variacao(completo.data.totais.liquido, completo.data.anterior.liquido)
              : '—'}
          </strong>
          <span className="resumo__nota">
            {completo.data
              ? `saiu ${formatMT(completo.data.totais.liquido)}, contra ${formatMT(completo.data.anterior.liquido)}`
              : 'no que saiu da loja'}
          </span>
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
        <div className="painel seccao">
          <div className="painel__cabecalho">
            <div>
              <h2 className="painel__titulo">Quanto se vendeu de cada produto</h2>
              <p className="painel__legenda">
                Todos os que saíram no período, do que mais rendeu para o que menos. A receita é a
                soma das linhas, antes do desconto da venda.
              </p>
            </div>
          </div>

          {completo.isPending && <Carregando texto="A calcular…" />}
          {completo.data?.produtos.length === 0 && <Vazio titulo="Sem vendas neste período" />}

          {(completo.data?.produtos.length ?? 0) > 0 && (
            <div className="tabela-envolvente">
              <table className="tabela tabela--numerica tabela--adaptavel">
                <caption className="so-leitor">
                  Quantidade e valor de cada produto vendido no período
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Produto</th>
                    <th scope="col">Como saiu</th>
                    <th scope="col">Quantidade</th>
                    <th scope="col">Vendas</th>
                    <th scope="col">Receita</th>
                    <th scope="col">Lucro</th>
                  </tr>
                </thead>
                <tbody>
                  {completo.data?.produtos.map((produto) => (
                    <tr key={produto.produtoId}>
                      <th scope="row">{produto.nome}</th>
                      {/*
                       * "1 grade e 6 unidades" e o que se reconhece da
                       * prateleira; "30 unidades" e so a conta.
                       */}
                      <td data-etiqueta="Como saiu">{comoSaiu(produto.niveis)}</td>
                      <td data-etiqueta="Quantidade">
                        {formatarQuantidade(produto.quantidade)}{' '}
                        {plural(produto.unidadeBase, produto.quantidade)}
                      </td>
                      <td data-etiqueta="Vendas">{produto.vendas}</td>
                      <td data-etiqueta="Receita">{formatMT(produto.receita)}</td>
                      <td data-etiqueta="Lucro">{formatMT(produto.lucro)}</td>
                    </tr>
                  ))}
                </tbody>
                {completo.data && (
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th>
                      <td />
                      <td data-etiqueta="Quantidade">
                        {formatarQuantidade(completo.data.totais.unidades)} un. base
                      </td>
                      <td data-etiqueta="Vendas">{completo.data.totais.vendas}</td>
                      <td data-etiqueta="Receita">{formatMT(completo.data.totais.bruto)}</td>
                      <td data-etiqueta="Lucro">
                        {formatMT(completo.data.totais.bruto - completo.data.totais.custo)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}

      {assunto === 'categorias' && (
        <div className="painel seccao">
          <div className="painel__cabecalho">
            <h2 className="painel__titulo">Por categoria</h2>
          </div>

          {completo.isPending && <Carregando texto="A calcular…" />}
          {completo.data?.porCategoria.length === 0 && <Vazio titulo="Sem vendas neste período" />}

          {(completo.data?.porCategoria.length ?? 0) > 0 && (
            <div className="painel__corpo">
              <div className="proporcoes">
                {completo.data?.porCategoria.map((categoria) => (
                  <BarraDeProporcao
                    key={categoria.nome}
                    nome={categoria.nome}
                    valor={categoria.receita}
                    total={completo.data?.totais.bruto ?? 0}
                    nota={`${categoria.produtos} ${
                      categoria.produtos === 1 ? 'produto' : 'produtos'
                    } · ${formatMT(categoria.lucro)} de lucro`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {assunto === 'horas' && (
        <div className="painel seccao">
          <div className="painel__cabecalho">
            <div>
              <h2 className="painel__titulo">A que horas se vende</h2>
              <p className="painel__legenda">Hora da loja. Serve para decidir turnos.</p>
            </div>
          </div>

          {completo.isPending && <Carregando texto="A calcular…" />}
          {completo.data?.porHora.length === 0 && <Vazio titulo="Sem vendas neste período" />}

          {(completo.data?.porHora.length ?? 0) > 0 && (
            <>
              <div className="painel__corpo">
                <GraficoDeBarras
                  pontos={pontosDasHoras}
                  nomePrimeiro="Vendido"
                  nomeSegundo="Vendas"
                  titulo="Vendido por hora do dia"
                />
              </div>

              <div className="tabela-envolvente">
                <table className="tabela tabela--numerica tabela--adaptavel">
                  <caption className="so-leitor">Vendas e valor por hora do dia</caption>
                  <thead>
                    <tr>
                      <th scope="col">Hora</th>
                      <th scope="col">Vendas</th>
                      <th scope="col">Vendido</th>
                    </tr>
                  </thead>
                  <tbody>
                    {completo.data?.porHora.map((h) => (
                      <tr key={h.hora}>
                        <th scope="row">{horaCerta(h.hora)}</th>
                        <td data-etiqueta="Vendas">{h.vendas}</td>
                        <td data-etiqueta="Vendido">{formatMT(h.liquido)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {assunto === 'equipa' && (
        <div className="painel seccao">
          <div className="painel__cabecalho">
            <div>
              <h2 className="painel__titulo">Quem vendeu</h2>
              <p className="painel__legenda">Quanto cada pessoa registou, e quanto desconto deu.</p>
            </div>
          </div>

          {completo.isPending && <Carregando texto="A calcular…" />}
          {completo.data?.porPessoa.length === 0 && <Vazio titulo="Sem vendas neste período" />}

          {(completo.data?.porPessoa.length ?? 0) > 0 && (
            <div className="tabela-envolvente">
              <table className="tabela tabela--numerica tabela--adaptavel">
                <caption className="so-leitor">Vendas por pessoa da equipa</caption>
                <thead>
                  <tr>
                    <th scope="col">Pessoa</th>
                    <th scope="col">Vendas</th>
                    <th scope="col">Vendido</th>
                    <th scope="col">Desconto dado</th>
                  </tr>
                </thead>
                <tbody>
                  {completo.data?.porPessoa.map((pessoa) => (
                    <tr key={pessoa.utilizadorId ?? pessoa.nome}>
                      <th scope="row">{pessoa.nome}</th>
                      <td data-etiqueta="Vendas">{pessoa.vendas}</td>
                      <td data-etiqueta="Vendido">{formatMT(pessoa.liquido)}</td>
                      <td data-etiqueta="Desconto dado">{formatMT(pessoa.desconto)}</td>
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
