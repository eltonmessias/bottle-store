import { useId, useState } from 'react';
import { formatMT, paraNumero } from '../../lib/moeda';
import { useEcraEstreito } from '../../lib/useEcraEstreito';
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
 * Como se paga.
 *
 * Num ecrã largo são quatro botões, que se leem de uma vez. Num telemóvel
 * seriam duas filas de botões a roubar metade da altura ao carrinho, por isso
 * passam a uma lista — a forma de pagamento escolhe-se uma vez por venda e
 * não precisa de estar toda à vista.
 */
function EscolhaDaForma({ carrinho }: { carrinho: EstadoDoCarrinho }) {
  const id = useId();
  const estreito = useEcraEstreito();

  if (estreito) {
    return (
      <div className="campo">
        <label className="campo__etiqueta" htmlFor={id}>
          Forma de pagamento
        </label>
        <select
          id={id}
          value={carrinho.formaPagamento}
          onChange={(evento) =>
            carrinho.definirFormaPagamento(evento.target.value as FormaPagamento)
          }
        >
          {FORMAS.map((forma) => (
            <option key={forma.valor} value={forma.valor}>
              {forma.nome}
            </option>
          ))}
        </select>
      </div>
    );
  }

  return (
    <fieldset className="formas">
      <legend className="campo__etiqueta">Forma de pagamento</legend>
      <div className="formas__botoes">
        {FORMAS.map((forma) => (
          <button
            key={forma.valor}
            type="button"
            className={carrinho.formaPagamento === forma.valor ? 'botao botao--principal' : 'botao'}
            aria-pressed={carrinho.formaPagamento === forma.valor}
            onClick={() => carrinho.definirFormaPagamento(forma.valor)}
          >
            {forma.nome}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * O desconto, escondido até ser preciso.
 *
 * A maior parte das vendas não leva desconto, e um campo sempre aberto custa
 * uma altura que faz falta às linhas do carrinho.
 */
function Desconto({ carrinho }: { carrinho: EstadoDoCarrinho }) {
  const id = useId();
  const [aberto, setAberto] = useState(() => carrinho.desconto > 0);
  const aMais = carrinho.desconto > carrinho.subtotal;

  if (!aberto) {
    return (
      <button
        type="button"
        className="botao botao--discreto botao--pequeno"
        onClick={() => setAberto(true)}
      >
        Aplicar desconto
      </button>
    );
  }

  return (
    <div className="campo">
      <label className="campo__etiqueta" htmlFor={id}>
        Desconto (MT)
      </label>
      <input
        id={id}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        value={carrinho.desconto || ''}
        placeholder="0"
        autoFocus
        aria-invalid={aMais}
        onChange={(evento) => carrinho.definirDesconto(paraNumero(evento.target.value))}
      />
      {aMais && (
        <span className="campo__erro">O desconto não pode ser maior do que o subtotal.</span>
      )}
    </div>
  );
}

/**
 * O fecho da venda: como se paga, quanto dá, quanto é o troco, e o gesto que
 * a regista.
 *
 * Fica tudo fora da lista que rola. Os campos de pagamento viviam lá dentro e
 * desapareciam com o carrinho cheio — e são precisamente o que é preciso
 * alcançar para terminar a venda.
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
  const campoRecebido = useId();
  const faltaDinheiro =
    carrinho.formaPagamento === 'dinheiro' &&
    carrinho.valorRecebido > 0 &&
    carrinho.valorRecebido < carrinho.total;

  return (
    <div className="fecho">
      {!carrinho.vazio && (
        <div className="fecho__campos">
          <EscolhaDaForma carrinho={carrinho} />

          {carrinho.formaPagamento === 'dinheiro' && (
            <div className="campo">
              <label className="campo__etiqueta" htmlFor={campoRecebido}>
                Valor recebido (MT)
              </label>
              <input
                id={campoRecebido}
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={carrinho.valorRecebido || ''}
                placeholder="0"
                aria-invalid={faltaDinheiro}
                onChange={(evento) =>
                  carrinho.definirValorRecebido(paraNumero(evento.target.value))
                }
              />
            </div>
          )}
        </div>
      )}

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

      {/* Um botão apagado sem explicação lê-se como avariado. */}
      {carrinho.faltaParaConfirmar && !carrinho.vazio && (
        <p className="fecho__falta" role="status">
          {carrinho.faltaParaConfirmar}
        </p>
      )}

      {!carrinho.vazio && (
        <div className="fecho__secundario">
          <Desconto carrinho={carrinho} />
          <button
            type="button"
            className="botao botao--discreto botao--pequeno"
            disabled={aConfirmar}
            onClick={carrinho.limpar}
          >
            Cancelar venda
          </button>
        </div>
      )}
    </div>
  );
}
