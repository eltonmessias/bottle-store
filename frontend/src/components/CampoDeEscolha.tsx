import { useId, useState, type ReactNode } from 'react';

/** Valor do select quando a loja usa algo que não está na lista. */
const OUTRA = '__outra__';

export interface Opcao {
  valor: string;
  nome: string;
}

/** A escolha está na lista? A comparação ignora maiúsculas e espaços. */
function naLista(opcoes: Opcao[], valor: string): boolean {
  const procurado = valor.trim().toLowerCase();
  return opcoes.some((opcao) => opcao.valor.toLowerCase() === procurado);
}

/**
 * Escolha de uma lista, com saída para o que fugir à regra.
 *
 * Campo livre onde devia haver vocabulário é o caminho mais curto para um
 * catálogo com "garrafa", "Garrafas" e "grf" a significarem o mesmo. Mas há
 * sempre o produto que não cabe na lista, por isso a última opção abre um
 * campo para escrever.
 *
 * Uma lista de sugestões (`datalist`) não serve: não se vê que existe, não se
 * anuncia a quem usa leitor de ecrã, e no telemóvel quase não aparece.
 */
export function CampoDeEscolha({
  etiqueta,
  opcoes,
  valor,
  erro,
  dica,
  etiquetaLivre,
  exemploLivre,
  normalizar = (texto) => texto,
  aoMudar,
}: {
  etiqueta: string;
  opcoes: Opcao[];
  valor: string;
  erro?: string;
  dica?: ReactNode;
  /** Como se chama o campo de texto que a opção "Outro…" abre. */
  etiquetaLivre: string;
  exemploLivre?: string;
  /** Arruma o que foi escrito à mão (ex.: passar a minúsculas). */
  normalizar?: (texto: string) => string;
  aoMudar: (valor: string) => void;
}) {
  const id = useId();
  // Um registo já gravado pode trazer algo fora da lista.
  const [aEscrever, setAEscrever] = useState(() => valor !== '' && !naLista(opcoes, valor));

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
        {etiqueta}
      </label>

      <select
        id={id}
        value={aEscrever ? OUTRA : valor}
        aria-invalid={Boolean(erro)}
        onChange={(evento) => escolher(evento.target.value)}
      >
        {/* Sem isto, um valor vazio aparecia como se já estivesse escolhido. */}
        {!aEscrever && !naLista(opcoes, valor) && (
          <option value="" disabled>
            Escolha…
          </option>
        )}
        {opcoes.map((opcao) => (
          <option key={opcao.valor} value={opcao.valor}>
            {opcao.nome}
          </option>
        ))}
        <option value={OUTRA}>Outro…</option>
      </select>

      {aEscrever && (
        <input
          aria-label={etiquetaLivre}
          placeholder={exemploLivre}
          value={valor}
          autoFocus
          maxLength={40}
          onChange={(evento) => aoMudar(normalizar(evento.target.value))}
        />
      )}

      {dica && <span className="campo__dica">{dica}</span>}
      {erro && <span className="campo__erro">{erro}</span>}
    </div>
  );
}
