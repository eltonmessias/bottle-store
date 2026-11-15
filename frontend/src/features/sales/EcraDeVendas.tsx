import { useState } from 'react';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { Filtros } from '../../components/Filtros';
import { Paginacao } from '../../components/Paginacao';
import { Segmentado } from '../../components/Segmentado';
import { Vazio } from '../../components/Vazio';
import { formatarData, formatarDataHora, haDias, hoje } from '../../lib/datas';
import { formatMT } from '../../lib/moeda';
import type { EstadoVenda, Venda } from '../../types/dominio';
import { usePode } from '../auth/useSessao';
import { Recibo } from '../pos/Recibo';
import { useCancelarVenda, useResumoDeVendas, useVendas } from './useVendas';

const TAMANHO_DA_PAGINA = 25;

const NOME_DO_ESTADO: Record<FiltroDeEstado, string> = {
  todas: 'Todas',
  ativa: 'Ativas',
  cancelada: 'Canceladas',
};

/** O período em poucas palavras, para a linha dos filtros no telemóvel. */
function periodoEmPalavras(de: string, ate: string): string {
  if (de === ate) {
    return de === hoje() ? 'Hoje' : formatarData(de);
  }
  if (de === haDias(6) && ate === hoje()) {
    return 'Últimos 7 dias';
  }
  return `${formatarData(de)} a ${formatarData(ate)}`;
}

type FiltroDeEstado = 'todas' | EstadoVenda;

/**
 * Histórico de vendas.
 *
 * É daqui que se reimprime um recibo e se cancela uma venda — cancelar repõe o
 * stock e mantém a venda no histórico, nunca a apaga.
 */
export function EcraDeVendas() {
  const [de, setDe] = useState(hoje());
  const [ate, setAte] = useState(hoje());
  const [estado, setEstado] = useState<FiltroDeEstado>('todas');
  const [pagina, setPagina] = useState(0);
  const [aberta, setAberta] = useState<Venda | null>(null);

  const podeCancelar = usePode('cancelarVenda');
  const { data, isPending, error, refetch, isFetching } = useVendas({
    de,
    ate,
    estado: estado === 'todas' ? null : estado,
    pagina,
    tamanho: TAMANHO_DA_PAGINA,
  });
  const cancelar = useCancelarVenda();
  const resumo = useResumoDeVendas({ de, ate });

  const vendas = data?.conteudo ?? [];
  // Um filtro que não devolve nada não é o mesmo que uma loja sem vendas.
  const filtrado = estado !== 'todas' || de !== hoje() || ate !== hoje();

  /** Qualquer mudança de filtro volta à primeira página. */
  function mudarFiltro(aplicar: () => void) {
    aplicar();
    setPagina(0);
  }

  function cancelarVenda(venda: Venda) {
    if (
      !window.confirm(
        `Cancelar esta venda de ${formatMT(venda.total)}? O stock é reposto e a venda deixa de contar nos relatórios.`,
      )
    ) {
      return;
    }
    cancelar.mutate(venda.id, {
      onSuccess: (atualizada) => setAberta(atualizada),
    });
  }

  return (
    <section>
      <CabecalhoDePagina
        titulo="Vendas"
        subtitulo="Histórico do período, recibos e cancelamentos."
      />

      {/*
       * Os números são do período inteiro e vêm do backend: somar as vinte
       * vendas da página dava um total que mudava ao carregar em "Seguinte".
       */}
      <div className="resumos">
        <div className="resumo">
          <span className="resumo__titulo">Vendas</span>
          <strong className="resumo__valor">{resumo.data?.vendas ?? '—'}</strong>
          <span className="resumo__nota">ativas no período</span>
        </div>
        <div className="resumo resumo--destaque">
          <span className="resumo__titulo">Recebido</span>
          <strong className="resumo__valor">
            {resumo.data ? formatMT(resumo.data.recebido) : '—'}
          </strong>
          <span className="resumo__nota">no período, só vendas ativas</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Venda média</span>
          <strong className="resumo__valor">
            {resumo.data ? formatMT(resumo.data.vendaMedia) : '—'}
          </strong>
          <span className="resumo__nota">por venda ativa</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Canceladas</span>
          <strong className="resumo__valor">{resumo.data?.canceladas ?? '—'}</strong>
          <span className="resumo__nota">stock já reposto</span>
        </div>
      </div>

      <Filtros resumo={`${periodoEmPalavras(de, ate)} · ${NOME_DO_ESTADO[estado]}`}>
        <label className="campo">
          <span className="campo__etiqueta">De</span>
          <input
            type="date"
            value={de}
            max={ate}
            onChange={(evento) => mudarFiltro(() => setDe(evento.target.value))}
          />
        </label>
        <label className="campo">
          <span className="campo__etiqueta">Até</span>
          <input
            type="date"
            value={ate}
            min={de}
            max={hoje()}
            onChange={(evento) => mudarFiltro(() => setAte(evento.target.value))}
          />
        </label>

        <Segmentado
          etiqueta="Estado"
          valor={estado}
          opcoes={[
            { valor: 'todas', nome: 'Todas' },
            { valor: 'ativa', nome: 'Ativas' },
            { valor: 'cancelada', nome: 'Canceladas' },
          ]}
          aoMudar={(novo) => mudarFiltro(() => setEstado(novo))}
        />

        <div className="filtros__grupo">
          <button
            type="button"
            className="botao"
            onClick={() =>
              mudarFiltro(() => {
                setDe(hoje());
                setAte(hoje());
              })
            }
          >
            Hoje
          </button>
          <button
            type="button"
            className="botao"
            onClick={() =>
              mudarFiltro(() => {
                setDe(haDias(6));
                setAte(hoje());
              })
            }
          >
            Últimos 7 dias
          </button>
        </div>
      </Filtros>

      <AvisoDeErro erro={error} aoTentar={() => void refetch()} aTentar={isFetching} />
      <AvisoDeErro erro={cancelar.error} />

      <div className="painel">
        <div className="painel__cabecalho">
          <h2 className="painel__titulo">Movimento do período</h2>
          <span className="painel__legenda">
            {estado === 'todas'
              ? 'Todas as vendas'
              : estado === 'ativa'
                ? 'Só as vendas ativas'
                : 'Só as vendas canceladas'}
          </span>
        </div>

        {isPending && <Carregando texto="A carregar as vendas…" />}

        {!isPending && !error && vendas.length === 0 && (
          <Vazio
            titulo={
              filtrado ? 'Nada corresponde a este filtro.' : 'Ainda não há vendas registadas.'
            }
            texto={
              filtrado
                ? 'O intervalo de datas ou o estado escolhido não devolvem nenhuma venda.'
                : 'Assim que registar a primeira venda no balcão, ela aparece aqui.'
            }
            acao={
              filtrado && (
                <button
                  type="button"
                  className="botao"
                  onClick={() =>
                    mudarFiltro(() => {
                      setDe(hoje());
                      setAte(hoje());
                      setEstado('todas');
                    })
                  }
                >
                  Ver hoje, todas
                </button>
              )
            }
          />
        )}

        {vendas.length > 0 && (
          <>
            <div className="tabela-envolvente">
              <table className="tabela tabela--adaptavel">
                <caption className="so-leitor">Vendas do período</caption>
                <thead>
                  <tr>
                    <th scope="col">Data e hora</th>
                    <th scope="col">Produtos</th>
                    <th scope="col">Pagamento</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="coluna--numero">
                      Total
                    </th>
                    <th scope="col">
                      <span className="so-leitor">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {vendas.map((venda) => (
                    <tr
                      key={venda.id}
                      className={venda.estado === 'cancelada' ? 'linha--apagada' : undefined}
                    >
                      <th scope="row">{formatarDataHora(venda.criadoEm)}</th>
                      <td data-etiqueta="Produtos">{venda.itens.length}</td>
                      <td data-etiqueta="Pagamento">{venda.formaPagamentoNome}</td>
                      <td data-etiqueta="Estado">
                        {venda.estado === 'cancelada' ? (
                          <span className="etiqueta etiqueta--erro">cancelada</span>
                        ) : (
                          <span className="etiqueta etiqueta--positiva">ativa</span>
                        )}
                      </td>
                      <td className="coluna--numero coluna--forte" data-etiqueta="Total">
                        {formatMT(venda.total)}
                      </td>
                      <td className="tabela__acoes">
                        <button
                          type="button"
                          className="botao botao--pequeno"
                          onClick={() => setAberta(venda)}
                        >
                          Ver recibo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacao
              pagina={pagina}
              tamanho={TAMANHO_DA_PAGINA}
              total={data?.total ?? 0}
              aoMudarPagina={setPagina}
            />
          </>
        )}
      </div>

      {aberta && (
        <Recibo
          venda={aberta}
          rotuloFechar="Fechar"
          aCancelar={cancelar.isPending}
          aoCancelarVenda={podeCancelar ? () => cancelarVenda(aberta) : undefined}
          aoFechar={() => setAberta(null)}
        />
      )}
    </section>
  );
}
