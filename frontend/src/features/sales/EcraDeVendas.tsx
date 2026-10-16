import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { Vazio } from '../../components/Vazio';
import { mensagemDoErro } from '../../lib/api';
import { formatarDataHora, haDias, hoje } from '../../lib/datas';
import { formatMT } from '../../lib/moeda';
import type { EstadoVenda, Venda } from '../../types/dominio';
import { useEDono } from '../auth/useSessao';
import { Recibo } from '../pos/Recibo';
import { useCancelarVenda, useVendas } from './useVendas';

/**
 * Histórico de vendas.
 *
 * É daqui que se reimprime um recibo e se cancela uma venda — cancelar repõe o
 * stock e mantém a venda no histórico, nunca a apaga.
 */
export function EcraDeVendas() {
  const [de, setDe] = useState(hoje());
  const [ate, setAte] = useState(hoje());
  const [estado, setEstado] = useState<EstadoVenda | ''>('');
  const [aberta, setAberta] = useState<Venda | null>(null);

  const eDono = useEDono();
  const { data, isPending, error } = useVendas({ de, ate, estado: estado || null });
  const cancelar = useCancelarVenda();

  const vendas = data?.conteudo ?? [];
  const totalDoPeriodo = vendas
    .filter((venda) => venda.estado === 'ativa')
    .reduce((soma, venda) => soma + venda.total, 0);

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
    <section className="vendas">
      <CabecalhoDePagina titulo="Vendas" subtitulo="Histórico, recibos e cancelamentos." />

      <div className="resumos">
        <div className="resumo">
          <span className="resumo__titulo">Vendas</span>
          <strong className="resumo__valor">{data?.total ?? 0}</strong>
          <span className="resumo__nota">no intervalo escolhido</span>
        </div>
        <div className="resumo resumo--destaque">
          <span className="resumo__titulo">Recebido</span>
          <strong className="resumo__valor">{formatMT(totalDoPeriodo)}</strong>
          <span className="resumo__nota">só as vendas ativas</span>
        </div>
      </div>

      <div className="filtros">
        <label className="campo">
          <span className="campo__etiqueta">De</span>
          <input
            type="date"
            value={de}
            max={ate}
            onChange={(evento) => setDe(evento.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo__etiqueta">Até</span>
          <input
            type="date"
            value={ate}
            min={de}
            max={hoje()}
            onChange={(evento) => setAte(evento.target.value)}
          />
        </label>
        <label className="campo">
          <span className="campo__etiqueta">Estado</span>
          <select
            value={estado}
            onChange={(evento) => setEstado(evento.target.value as EstadoVenda | '')}
          >
            <option value="">Todas</option>
            <option value="ativa">Ativas</option>
            <option value="cancelada">Canceladas</option>
          </select>
        </label>
        <div className="filtros__grupo">
          <button
            type="button"
            className="botao"
            onClick={() => {
              setDe(hoje());
              setAte(hoje());
            }}
          >
            Hoje
          </button>
          <button
            type="button"
            className="botao"
            onClick={() => {
              setDe(haDias(6));
              setAte(hoje());
            }}
          >
            Últimos 7 dias
          </button>
        </div>
      </div>

      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}
      {cancelar.error ? <Aviso tipo="erro">{mensagemDoErro(cancelar.error)}</Aviso> : null}

      <div className="painel">
        {isPending && <Carregando texto="A carregar as vendas…" />}

        {!isPending && !error && vendas.length === 0 && (
          <Vazio
            titulo="Não há vendas neste intervalo."
            texto="Escolha outras datas ou registe uma venda no balcão."
          />
        )}

        {vendas.length > 0 && (
          <ul className="vendas-lista">
            {vendas.map((venda) => (
              <li
                key={venda.id}
                className={
                  venda.estado === 'cancelada'
                    ? 'venda-linha venda-linha--cancelada'
                    : 'venda-linha'
                }
              >
                <div className="venda-linha__dados">
                  <span className="venda-linha__hora">{formatarDataHora(venda.criadoEm)}</span>
                  <span className="venda-linha__detalhe">
                    {venda.itens.length} artigo{venda.itens.length === 1 ? '' : 's'} ·{' '}
                    {venda.formaPagamentoNome}
                    {venda.estado === 'cancelada' && ' · cancelada'}
                  </span>
                </div>

                <span className="venda-linha__total">{formatMT(venda.total)}</span>

                <button
                  type="button"
                  className="botao botao--pequeno"
                  onClick={() => setAberta(venda)}
                >
                  Ver recibo
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {aberta && (
        <Recibo
          venda={aberta}
          rotuloFechar="Fechar"
          aCancelar={cancelar.isPending}
          aoCancelarVenda={eDono ? () => cancelarVenda(aberta) : undefined}
          aoFechar={() => setAberta(null)}
        />
      )}
    </section>
  );
}
