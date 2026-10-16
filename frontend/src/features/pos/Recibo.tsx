import { LogotipoCompleto } from '../../components/Logotipo';
import { formatarDataHora } from '../../lib/datas';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import type { Venda } from '../../types/dominio';

/**
 * Recibo da venda, no ecrã.
 *
 * Mostra o que o backend devolveu — não o que o carrinho calculou. É a conta
 * que ficou gravada.
 */
export function Recibo({
  venda,
  porEnviar = false,
  rotuloFechar = 'Nova venda',
  aCancelar = false,
  aoCancelarVenda,
  aoFechar,
}: {
  venda: Venda;
  /** Venda guardada no dispositivo, ainda por enviar ao servidor. */
  porEnviar?: boolean;
  /** No balcão fecha para a venda seguinte; no histórico é só fechar. */
  rotuloFechar?: string;
  aCancelar?: boolean;
  /** Só vem preenchido para quem pode cancelar (o dono). */
  aoCancelarVenda?: () => void;
  aoFechar: () => void;
}) {
  const podeCancelar = Boolean(aoCancelarVenda) && venda.estado === 'ativa' && !porEnviar;

  return (
    <div className="modal-fundo" role="dialog" aria-modal="true" aria-labelledby="recibo-titulo">
      <div className="modal recibo">
        <div className="modal__corpo">
          {/* O recibo abre com a marca: é o papel que fica com o cliente. */}
          <div className="recibo__marca">
            <LogotipoCompleto tamanho="pequeno" descricao="Bebidas e tabaco" />
          </div>

          <h2 id="recibo-titulo" className="recibo__titulo">
            {porEnviar ? 'Venda guardada' : 'Venda registada'}
          </h2>
          <p className="recibo__data">{formatarDataHora(venda.criadoEm)}</p>

          {porEnviar && (
            <p className="aviso aviso--alerta">
              Guardada neste dispositivo. É enviada assim que houver ligação.
            </p>
          )}

          <ul className="recibo__linhas">
            {venda.itens.map((item) => (
              <li key={item.id} className="recibo__linha">
                <span>
                  {formatarQuantidade(item.quantidade)} × {item.produtoNome}
                  <span className="recibo__nivel"> ({item.nivelNome})</span>
                </span>
                <span>{formatMT(item.totalLinha)}</span>
              </li>
            ))}
          </ul>

          <dl className="totais">
            <div className="totais__linha">
              <dt>Subtotal</dt>
              <dd>{formatMT(venda.subtotal)}</dd>
            </div>
            {venda.desconto > 0 && (
              <div className="totais__linha">
                <dt>Desconto</dt>
                <dd>−{formatMT(venda.desconto)}</dd>
              </div>
            )}
            <div className="totais__linha totais__linha--destaque">
              <dt>Total</dt>
              <dd>{formatMT(venda.total)}</dd>
            </div>
            <div className="totais__linha">
              <dt>Pagamento</dt>
              <dd>{venda.formaPagamentoNome}</dd>
            </div>
            {venda.formaPagamento === 'dinheiro' && (
              <>
                <div className="totais__linha">
                  <dt>Recebido</dt>
                  <dd>{formatMT(venda.valorRecebido)}</dd>
                </div>
                <div className="totais__linha totais__linha--destaque">
                  <dt>Troco</dt>
                  <dd>{formatMT(venda.troco)}</dd>
                </div>
              </>
            )}
          </dl>

          <div className="recibo__botoes">
            <button type="button" className="botao" onClick={() => window.print()}>
              Imprimir
            </button>
            <button
              type="button"
              className="botao botao--principal botao--grande"
              autoFocus
              onClick={aoFechar}
            >
              {rotuloFechar}
            </button>
          </div>

          {venda.estado === 'cancelada' && (
            <p className="aviso aviso--alerta">
              Venda cancelada. O stock foi reposto e ela não conta nos relatórios.
            </p>
          )}

          {podeCancelar && (
            <button
              type="button"
              className="botao botao--perigo botao--largo"
              disabled={aCancelar}
              onClick={aoCancelarVenda}
            >
              {aCancelar ? 'A cancelar…' : 'Cancelar esta venda e repor o stock'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
