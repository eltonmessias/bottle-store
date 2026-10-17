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

/**
 * O que se preenche: desconto, forma de pagamento e valor recebido.
 *
 * Está separado do fecho de propósito. Isto tudo junto passa dos 600px num
 * telemóvel, e com o carrinho cheio empurrava o total e o Confirmar para fora
 * do ecrã — o balcão tinha de procurar o botão com a fila à espera.
 */
export function PainelDePagamento({ carrinho }: { carrinho: EstadoDoCarrinho }) {
  const campoDesconto = useId();
  const campoRecebido = useId();

  const descontoAMais = carrinho.desconto > carrinho.subtotal;
  const faltaDinheiro =
    carrinho.formaPagamento === 'dinheiro' &&
    carrinho.valorRecebido > 0 &&
    carrinho.valorRecebido < carrinho.total;

  return (
    <div className="pagamento">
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
      )}
    </div>
  );
}

/**
 * O fecho da venda: o que se diz em voz alta e o gesto que a regista.
 *
 * Fica sempre à vista, por mais linhas que o carrinho tenha.
 */
export function FechoDaVenda({
  carrinho,
  aConfirmar,
  aoConfirmar,
}: {
  carrinho: EstadoDoCarrinho;
  aConfirmar: boolean;
  aoConfirmar: () => void;
}) {
  return (
    <div className="fecho">
      <dl className="totais">
        {/* Sem desconto, o subtotal é o total: dizer duas vezes só rouba espaço. */}
        {carrinho.desconto > 0 && (
          <>
            <div className="totais__linha">
              <dt>Subtotal</dt>
              <dd>{formatMT(carrinho.subtotal)}</dd>
            </div>
            <div className="totais__linha">
              <dt>Desconto</dt>
              <dd>−{formatMT(carrinho.desconto)}</dd>
            </div>
          </>
        )}
        <div className="totais__linha totais__linha--destaque">
          <dt>Total a pagar</dt>
          <dd>{formatMT(carrinho.total)}</dd>
        </div>
        {carrinho.formaPagamento === 'dinheiro' && (
          <div className="totais__linha totais__linha--destaque">
            <dt>Troco</dt>
            <dd>{formatMT(carrinho.troco)}</dd>
          </div>
        )}
      </dl>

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
