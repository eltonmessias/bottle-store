import { useState } from 'react';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { Modal } from '../../components/Modal';
import { Vazio } from '../../components/Vazio';
import { formatarData, formatarDataHora } from '../../lib/datas';
import { formatMT } from '../../lib/moeda';
import type { DividaDoCliente } from '../../types/dominio';
import { FormularioDeRecebimento } from './FormularioDeRecebimento';
import { useDividaDoCliente, useDividas, useReceber } from './useFiado';

/**
 * O fiado: quem deve, há quanto tempo, e receber.
 *
 * A venda fiada não conta na receita do dia em que se vendeu — conta à medida
 * que o cliente paga. É por isso que este ecrã existe: sem ele, o dinheiro
 * por receber não aparecia em lado nenhum.
 */
export function EcraDeFiado() {
  const [aberto, setAberto] = useState<DividaDoCliente | null>(null);
  const [aReceber, setAReceber] = useState<{ vendaId: string; falta: number } | null>(null);

  const dividas = useDividas();
  const doCliente = useDividaDoCliente(aberto?.clienteId ?? null);
  const receber = useReceber();

  const lista = dividas.data ?? [];
  const total = lista.reduce((soma, linha) => soma + linha.emDivida, 0);

  return (
    <section>
      <CabecalhoDePagina
        titulo="Fiado"
        subtitulo="Quem levou e ainda não pagou. Só conta na receita quando paga."
      />

      <div className="resumos">
        <div className="resumo resumo--destaque">
          <span className="resumo__titulo">Por receber</span>
          <strong className="resumo__valor">{dividas.data ? formatMT(total) : '—'}</strong>
          <span className="resumo__nota">de todas as vendas fiadas</span>
        </div>
        <div className="resumo">
          <span className="resumo__titulo">Clientes</span>
          <strong className="resumo__valor">{dividas.data ? lista.length : '—'}</strong>
          <span className="resumo__nota">com dívida em aberto</span>
        </div>
      </div>

      <AvisoDeErro
        erro={dividas.error}
        aoTentar={() => void dividas.refetch()}
        aTentar={dividas.isFetching}
      />
      <AvisoDeErro erro={receber.error} />

      {dividas.isPending && <Carregando texto="A carregar as dívidas…" />}

      {!dividas.isPending && !dividas.error && lista.length === 0 && (
        <div className="painel">
          <Vazio
            titulo="Ninguém deve nada"
            texto="Quando fiar uma venda no balcão, a dívida aparece aqui até ser paga."
          />
        </div>
      )}

      {lista.length > 0 && (
        <div className="painel tabela-envolvente">
          <table className="tabela tabela--numerica tabela--adaptavel">
            <caption className="so-leitor">Dívidas por cliente</caption>
            <thead>
              <tr>
                <th scope="col">Cliente</th>
                <th scope="col">Telefone</th>
                <th scope="col">Vendas</th>
                <th scope="col">Desde</th>
                <th scope="col">Em dívida</th>
                <th scope="col">Ações</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((divida) => (
                <tr key={divida.clienteId}>
                  <th scope="row">{divida.nome}</th>
                  <td data-etiqueta="Telefone">{divida.telefone ?? '—'}</td>
                  <td data-etiqueta="Vendas">{divida.vendas}</td>
                  <td data-etiqueta="Desde">{formatarData(divida.maisAntiga)}</td>
                  <td data-etiqueta="Em dívida" className="coluna--forte">
                    {formatMT(divida.emDivida)}
                  </td>
                  <td className="tabela__acoes">
                    <button
                      type="button"
                      className="botao botao--pequeno"
                      onClick={() => setAberto(divida)}
                    >
                      Ver e receber
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aberto && (
        <Modal titulo={`Fiado de ${aberto.nome}`} aoFechar={() => setAberto(null)}>
          {doCliente.isPending && <Carregando texto="A carregar…" />}
          <AvisoDeErro erro={doCliente.error} aoTentar={() => void doCliente.refetch()} />

          {(doCliente.data ?? []).map((venda) => (
            <div key={venda.vendaId} className="fiado-venda">
              <div className="fiado-venda__topo">
                <div>
                  <strong>{formatarData(venda.vendidaEm)}</strong>
                  <span className="pequeno texto-suave">
                    {' '}
                    · total {formatMT(venda.total)} · recebido {formatMT(venda.recebido)}
                  </span>
                </div>
                <strong className="mono-numero">{formatMT(venda.emDivida)}</strong>
              </div>

              {venda.recebimentos.length > 0 && (
                <ul className="fiado-venda__recebimentos">
                  {venda.recebimentos.map((recebimento) => (
                    <li key={recebimento.id}>
                      {formatarDataHora(recebimento.criadoEm)} · {recebimento.formaPagamentoNome} ·{' '}
                      {formatMT(recebimento.valor)}
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                className="botao botao--pequeno"
                onClick={() => setAReceber({ vendaId: venda.vendaId, falta: venda.emDivida })}
              >
                Receber
              </button>
            </div>
          ))}

          {doCliente.data?.length === 0 && (
            <p className="formulario__nota">Já não há nada por receber deste cliente.</p>
          )}
        </Modal>
      )}

      {aReceber && (
        <Modal titulo="Receber" aoFechar={() => setAReceber(null)}>
          <FormularioDeRecebimento
            falta={aReceber.falta}
            aGravar={receber.isPending}
            erro={receber.error}
            aoCancelar={() => setAReceber(null)}
            aoGravar={(dados) =>
              receber.mutate(
                { vendaId: aReceber.vendaId, ...dados },
                { onSuccess: () => setAReceber(null) },
              )
            }
          />
        </Modal>
      )}
    </section>
  );
}
