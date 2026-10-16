import { useId } from 'react';
import { formatMT, paraNumero } from '../../lib/moeda';
import type { FormaPagamento } from '../../types/dominio';
import type { Carrinho as EstadoDoCarrinho } from './useCarrinho';

/** As formas de pagamento do MVP, com o nome que se usa em Moçambique. */
const FORMAS: { valor: FormaPagamento; nome: string }[] = [
  { valor: 'dinheiro', nome: 'Dinheiro' },
  { valor: 'mpesa', nome: 'M-Pesa' },
  { valor: 'emola', nome: 'e-Mola' },
  { valor: 'cartao', nome: 'Cartão' },
];

/** Desconto, forma de pagamento, troco e confirmação. */
export function PainelDePagamento({
  carrinho,
  aConfirmar,
  aoConfirmar,
}: {
  carrinho: EstadoDoCarrinho;
  aConfirmar: boolean;
  aoConfirmar: () => void;
}) {
  const campoDesconto = useId();
  const campoRecebido = useId();

  const descontoAMais = carrinho.desconto > carrinho.subtotal;
  const faltaDinheiro =
    carrinho.formaPagamento === 'dinheiro' &&
    carrinho.valorRecebido > 0 &&
    carrinho.valorRecebido < carrinho.total;

  return (
    <div className="pagamento">
      <dl className="totais">
        <div className="totais__linha">
          <dt>Subtotal</dt>
          <dd>{formatMT(carrinho.subtotal)}</dd>
        </div>
        {carrinho.desconto > 0 && (
          <div className="totais__linha">
            <dt>Desconto</dt>
            <dd>−{formatMT(carrinho.desconto)}</dd>
          </div>
        )}
        <div className="totais__linha totais__linha--destaque">
          <dt>Total a pagar</dt>
          <dd>{formatMT(carrinho.total)}</dd>
        </div>
      </dl>

      <label className="campo" htmlFor={campoDesconto}>
        <span className="campo__etiqueta">Desconto (MT)</span>
        <input
          id={campoDesconto}
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={carrinho.desconto || ''}
          placeholder="0"
          aria-invalid={descontoAMais}
          onChange={(evento) => carrinho.definirDesconto(paraNumero(evento.target.value))}
        />
        {descontoAMais && (
          <span className="campo__erro">O desconto não pode ser maior do que o subtotal.</span>
        )}
      </label>

      <fieldset className="formas">
        <legend className="campo__etiqueta">Forma de pagamento</legend>
        <div className="formas__botoes">
          {FORMAS.map((forma) => (
            <button
              key={forma.valor}
              type="button"
              className={
                carrinho.formaPagamento === forma.valor ? 'botao botao--principal' : 'botao'
              }
              aria-pressed={carrinho.formaPagamento === forma.valor}
              onClick={() => carrinho.definirFormaPagamento(forma.valor)}
            >
              {forma.nome}
            </button>
          ))}
        </div>
      </fieldset>

      {carrinho.formaPagamento === 'dinheiro' && (
        <>
          <label className="campo" htmlFor={campoRecebido}>
            <span className="campo__etiqueta">Valor recebido (MT)</span>
            <input
              id={campoRecebido}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              value={carrinho.valorRecebido || ''}
              placeholder="0"
              aria-invalid={faltaDinheiro}
              onChange={(evento) => carrinho.definirValorRecebido(paraNumero(evento.target.value))}
            />
            {faltaDinheiro && (
              <span className="campo__erro">
                Faltam {formatMT(carrinho.total - carrinho.valorRecebido)}.
              </span>
            )}
          </label>

          <dl className="totais">
            <div className="totais__linha totais__linha--destaque">
              <dt>Troco</dt>
              <dd>{formatMT(carrinho.troco)}</dd>
            </div>
          </dl>
        </>
      )}

      <button
        type="button"
        className="botao botao--positivo botao--grande botao--largo"
        disabled={!carrinho.prontoAConfirmar || aConfirmar}
        onClick={aoConfirmar}
      >
        {aConfirmar ? 'A registar…' : `Confirmar venda · ${formatMT(carrinho.total)}`}
      </button>

      {!carrinho.vazio && (
        <button
          type="button"
          className="botao botao--discreto botao--largo"
          disabled={aConfirmar}
          onClick={carrinho.limpar}
        >
          Cancelar venda
        </button>
      )}
    </div>
  );
}
