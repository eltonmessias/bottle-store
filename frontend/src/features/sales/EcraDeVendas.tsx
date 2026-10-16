import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { mensagemDoErro } from '../../lib/api';
import { formatMT } from '../../lib/moeda';
import type { EstadoVenda, Venda } from '../../types/dominio';
import { useEDono } from '../auth/useSessao';
import { Recibo } from '../pos/Recibo';
import { haDias, hoje } from '../reports/useRelatorios';
import { useCancelarVenda, useVendas } from './useVendas';

/** Hora da venda, no fuso do negócio. */
const HORA = new Intl.DateTimeFormat('pt-PT', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Africa/Maputo',
});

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
      <div className="produtos__cabecalho">
        <h1>Vendas</h1>
        <span className="etiqueta">
          {data?.total ?? 0} venda{(data?.total ?? 0) === 1 ? '' : 's'} · ativas:{' '}
          {formatMT(totalDoPeriodo)}
        </span>
      </div>

      <div className="produtos__filtros">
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
        <div className="atalhos">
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

      {isPending && <Carregando texto="A carregar as vendas…" />}
      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}
      {cancelar.error ? <Aviso tipo="erro">{mensagemDoErro(cancelar.error)}</Aviso> : null}

      {!isPending && !error && vendas.length === 0 && <Aviso>Não há vendas neste intervalo.</Aviso>}

      {vendas.length > 0 && (
        <ul className="lista">
          {vendas.map((venda) => (
            <li
              key={venda.id}
              className={
                venda.estado === 'cancelada' ? 'cartao venda venda--cancelada' : 'cartao venda'
              }
            >
              <div className="venda__dados">
                <span className="venda__hora">{HORA.format(new Date(venda.criadoEm))}</span>
                <span className="venda__detalhe">
                  {venda.itens.length} artigo{venda.itens.length === 1 ? '' : 's'} ·{' '}
                  {venda.formaPagamentoNome}
                  {venda.estado === 'cancelada' && ' · cancelada'}
                </span>
              </div>

              <span className="venda__total">{formatMT(venda.total)}</span>

              <button type="button" className="botao" onClick={() => setAberta(venda)}>
                Ver recibo
              </button>
            </li>
          ))}
        </ul>
      )}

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
