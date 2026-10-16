import { useId, useState } from 'react';
import { UNIDADES_BASE, unidadeConhecida } from '../lib/unidades';

/** Valor do select quando a loja vende em algo que não está na lista. */
const OUTRA = '__outra__';

/**
 * Escolha da unidade base, a partir da lista da loja.
 *
 * É uma lista e não um campo livre para o catálogo não acabar com "garrafa",
 * "Garrafas" e "grf" a significarem o mesmo. Mas há sempre um produto que foge
 * à regra, por isso a última opção abre um campo para escrever.
 */
export function CampoDeUnidade({
  valor,
  erro,
  aoMudar,
}: {
  valor: string;
  erro?: string;
  aoMudar: (valor: string) => void;
}) {
  const id = useId();
  // Um produto já gravado pode ter uma unidade fora da lista.
  const [aEscrever, setAEscrever] = useState(() => valor !== '' && !unidadeConhecida(valor));

  function escolher(escolha: string) {
    if (escolha === OUTRA) {
      setAEscrever(true);
      aoMudar('');
      return;
    }
    setAEscrever(false);
    aoMudar(escolha);
  }

  return (
    <div className="campo">
      <label className="campo__etiqueta" htmlFor={id}>
        Unidade base
      </label>

      <select
        id={id}
        value={aEscrever ? OUTRA : valor}
        aria-invalid={Boolean(erro)}
        onChange={(evento) => escolher(evento.target.value)}
      >
        {UNIDADES_BASE.map((unidade) => (
          <option key={unidade.valor} value={unidade.valor}>
            {unidade.nome}
          </option>
        ))}
        <option value={OUTRA}>Outra…</option>
      </select>

      {aEscrever && (
        <input
          aria-label="Escreva a unidade base"
          placeholder="ex.: barril"
          value={valor}
          autoFocus
          maxLength={40}
          onChange={(evento) => aoMudar(evento.target.value.toLowerCase())}
        />
      )}

      <span className="campo__dica">
        A coisa mais pequena que alguma vez vende deste produto. O stock é todo contado nela.
      </span>

      {erro && <span className="campo__erro">{erro}</span>}
    </div>
  );
}
