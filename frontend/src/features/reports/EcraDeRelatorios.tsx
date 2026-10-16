import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import {
  exportarCsv,
  haDias,
  hoje,
  useMaisVendidos,
  useRelatorioDiario,
  useValorDoStock,
  type Intervalo,
} from './useRelatorios';

/** Datas como se lêem em Português. */
const DATA = new Intl.DateTimeFormat('pt-PT', { dateStyle: 'short', timeZone: 'Africa/Maputo' });

function formatarDia(dia: string): string {
  // As datas do relatório vêm como aaaa-mm-dd, já no fuso do negócio.
  const [ano, mes, data] = dia.split('-').map(Number);
  return DATA.format(new Date(ano ?? 1970, (mes ?? 1) - 1, data ?? 1));
}

/** Relatórios: receita, lucro, mais vendidos, valor do stock e CSV. */
export function EcraDeRelatorios() {
  const [intervalo, setIntervalo] = useState<Intervalo>({ de: hoje(), ate: hoje() });
  const [erroDoCsv, setErroDoCsv] = useState<string | null>(null);
  const [aExportar, setAExportar] = useState(false);

  const diario = useRelatorioDiario(intervalo);
  const maisVendidos = useMaisVendidos(intervalo);
  const valorDoStock = useValorDoStock();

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

  return (
    <section className="relatorios">
      <div className="produtos__cabecalho">
        <h1>Relatórios</h1>
        <button
          type="button"
          className="botao botao--principal"
          disabled={aExportar}
          onClick={() => void descarregarCsv()}
        >
          {aExportar ? 'A exportar…' : 'Exportar CSV'}
        </button>
      </div>

      <div className="produtos__filtros">
        <label className="campo">
          <span className="campo__etiqueta">De</span>
          <input
            type="date"
            value={intervalo.de}
            max={intervalo.ate}
            onChange={(evento) => setIntervalo((atual) => ({ ...atual, de: evento.target.value }))}
          />
        </label>
        <label className="campo">
          <span className="campo__etiqueta">Até</span>
          <input
            type="date"
            value={intervalo.ate}
            min={intervalo.de}
            max={hoje()}
            onChange={(evento) => setIntervalo((atual) => ({ ...atual, ate: evento.target.value }))}
          />
        </label>
        <div className="atalhos">
          <button
            type="button"
            className="botao"
            onClick={() => setIntervalo({ de: hoje(), ate: hoje() })}
          >
            Hoje
          </button>
          <button
            type="button"
            className="botao"
            onClick={() => setIntervalo({ de: haDias(6), ate: hoje() })}
          >
            Últimos 7 dias
          </button>
          <button
            type="button"
            className="botao"
            onClick={() => setIntervalo({ de: haDias(29), ate: hoje() })}
          >
            Últimos 30 dias
          </button>
        </div>
      </div>

      {erroDoCsv && <Aviso tipo="erro">{erroDoCsv}</Aviso>}

      {/* ------------------------------------------------------ vendas por dia */}

      <h2>Vendas</h2>
      {diario.isPending && <Carregando texto="A calcular…" />}
      {diario.error && <Aviso tipo="erro">{mensagemDoErro(diario.error)}</Aviso>}

      {diario.data && (
        <>
          <div className="cartoes-resumo">
            <Resumo titulo="Vendas" valor={String(diario.data.totais.vendas)} />
            <Resumo titulo="Receita" valor={formatMT(diario.data.totais.receita)} />
            <Resumo titulo="Lucro" valor={formatMT(diario.data.totais.lucro)} destaque />
            <Resumo titulo="Descontos" valor={formatMT(diario.data.totais.desconto)} />
          </div>

          {diario.data.dias.length === 0 ? (
            <Aviso>Não há vendas neste intervalo.</Aviso>
          ) : (
            <table className="tabela">
              <caption className="tabela__legenda">Receita e lucro por dia</caption>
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
                {diario.data.dias.map((dia) => (
                  <tr key={dia.dia}>
                    <th scope="row">{formatarDia(dia.dia)}</th>
                    <td>{dia.vendas}</td>
                    <td>{formatMT(dia.receita)}</td>
                    <td>{formatMT(dia.desconto)}</td>
                    <td>{formatMT(dia.lucro)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {diario.data.porFormaPagamento.length > 0 && (
            <table className="tabela">
              <caption className="tabela__legenda">Receita por forma de pagamento</caption>
              <thead>
                <tr>
                  <th scope="col">Forma</th>
                  <th scope="col">Vendas</th>
                  <th scope="col">Receita</th>
                </tr>
              </thead>
              <tbody>
                {diario.data.porFormaPagamento.map((forma) => (
                  <tr key={forma.formaPagamento}>
                    <th scope="row">{forma.nome}</th>
                    <td>{forma.vendas}</td>
                    <td>{formatMT(forma.receita)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {/* --------------------------------------------------- produtos vendidos */}

      <h2>Produtos mais vendidos</h2>
      {maisVendidos.isPending && <Carregando texto="A calcular…" />}
      {maisVendidos.error && <Aviso tipo="erro">{mensagemDoErro(maisVendidos.error)}</Aviso>}

      {maisVendidos.data &&
        (maisVendidos.data.length === 0 ? (
          <Aviso>Não há vendas neste intervalo.</Aviso>
        ) : (
          <table className="tabela">
            <caption className="tabela__legenda">Por quantidade vendida, em unidades base</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Quantidade</th>
                <th scope="col">Receita</th>
                <th scope="col">Lucro</th>
              </tr>
            </thead>
            <tbody>
              {maisVendidos.data.map((produto) => (
                <tr key={produto.produtoId}>
                  <th scope="row">{produto.nome}</th>
                  <td>
                    {formatarQuantidade(produto.unidadesBase)} {produto.unidadeBase}
                  </td>
                  <td>{formatMT(produto.receita)}</td>
                  <td>{formatMT(produto.lucro)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}

      {/* -------------------------------------------------------- valor do stock */}

      <h2>Valor do stock</h2>
      {valorDoStock.isPending && <Carregando texto="A calcular…" />}
      {valorDoStock.error && <Aviso tipo="erro">{mensagemDoErro(valorDoStock.error)}</Aviso>}

      {valorDoStock.data && (
        <>
          <div className="cartoes-resumo">
            <Resumo titulo="Ao custo" valor={formatMT(valorDoStock.data.totalDeCusto)} destaque />
            <Resumo titulo="A preço de venda" valor={formatMT(valorDoStock.data.totalDeVenda)} />
          </div>

          {valorDoStock.data.produtos.conteudo.length === 0 ? (
            <Aviso>Não há produtos com stock.</Aviso>
          ) : (
            <table className="tabela">
              <caption className="tabela__legenda">
                Custo por unidade base do nível de compra; venda ao preço de balcão
              </caption>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Stock</th>
                  <th scope="col">Ao custo</th>
                  <th scope="col">A preço de venda</th>
                </tr>
              </thead>
              <tbody>
                {valorDoStock.data.produtos.conteudo.map((produto) => (
                  <tr key={produto.produtoId}>
                    <th scope="row">{produto.nome}</th>
                    <td>
                      {formatarQuantidade(produto.stock)} {produto.unidadeBase}
                    </td>
                    <td>{formatMT(produto.valorDeCusto)}</td>
                    <td>{formatMT(produto.valorDeVenda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  );
}

function Resumo({
  titulo,
  valor,
  destaque = false,
}: {
  titulo: string;
  valor: string;
  destaque?: boolean;
}) {
  return (
    <div className={destaque ? 'resumo resumo--destaque' : 'resumo'}>
      <span className="resumo__titulo">{titulo}</span>
      <strong className="resumo__valor">{valor}</strong>
    </div>
  );
}
