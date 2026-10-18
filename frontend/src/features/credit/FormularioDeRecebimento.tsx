import { useId, useState } from 'react';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { formatMT, paraNumero } from '../../lib/moeda';
import type { FormaDeRecebimento } from '../../types/dominio';

/** As formas com que se paga uma dívida. Fiado não paga fiado. */
const FORMAS: { valor: FormaDeRecebimento; nome: string }[] = [
  { valor: 'dinheiro', nome: 'Dinheiro' },
  { valor: 'mpesa', nome: 'M-Pesa' },
  { valor: 'emola', nome: 'e-Mola' },
  { valor: 'cartao', nome: 'Cartão' },
];

/**
 * Dinheiro recebido de uma venda fiada.
 *
 * Abre com o que falta, porque o normal é pagar tudo — mas aceita menos, e o
 * resto continua em dívida.
 */
export function FormularioDeRecebimento({
  falta,
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  falta: number;
  aGravar: boolean;
  erro: unknown;
  aoGravar: (dados: { valor: number; formaPagamento: FormaDeRecebimento; nota?: string }) => void;
  aoCancelar: () => void;
}) {
  const campoValor = useId();
  const campoForma = useId();
  const campoNota = useId();

  const [valor, setValor] = useState(falta);
  const [formaPagamento, setFormaPagamento] = useState<FormaDeRecebimento>('dinheiro');
  const [nota, setNota] = useState('');

  const aMais = valor > falta;
  const pronto = valor > 0 && !aMais;

  return (
    <form
      className="formulario"
      noValidate
      onSubmit={(evento) => {
        evento.preventDefault();
        if (pronto) {
          aoGravar({ valor, formaPagamento, nota: nota.trim() || undefined });
        }
      }}
    >
      <p className="formulario__nota">
        Esta venda tem <strong>{formatMT(falta)}</strong> por receber.
      </p>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoValor}>
          Valor recebido (MT)
        </label>
        <input
          id={campoValor}
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={valor || ''}
          autoFocus
          aria-invalid={aMais}
          onChange={(evento) => setValor(paraNumero(evento.target.value))}
        />
        {aMais && (
          <span className="campo__erro">Esta venda só tem {formatMT(falta)} por receber.</span>
        )}
      </div>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoForma}>
          Como pagou
        </label>
        <select
          id={campoForma}
          value={formaPagamento}
          onChange={(evento) => setFormaPagamento(evento.target.value as FormaDeRecebimento)}
        >
          {FORMAS.map((forma) => (
            <option key={forma.valor} value={forma.valor}>
              {forma.nome}
            </option>
          ))}
        </select>
      </div>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor={campoNota}>
          Nota
        </label>
        <input
          id={campoNota}
          value={nota}
          maxLength={200}
          placeholder="O que convém lembrar deste pagamento"
          onChange={(evento) => setNota(evento.target.value)}
        />
      </div>

      <AvisoDeErro erro={erro} />

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button type="submit" className="botao botao--positivo" disabled={!pronto || aGravar}>
          {aGravar ? 'A registar…' : `Receber ${formatMT(valor)}`}
        </button>
      </div>
    </form>
  );
}
