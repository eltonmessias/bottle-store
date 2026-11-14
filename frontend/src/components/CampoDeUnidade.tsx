import { UNIDADES_BASE } from '../lib/unidades';
import { CampoDeEscolha } from './CampoDeEscolha';

/**
 * Escolha da unidade base, a partir do vocabulário da loja.
 *
 * As unidades ficam em minúsculas porque aparecem no meio de frases: "80
 * unidades", "1 caixa e 3 embalagens".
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
  return (
    <CampoDeEscolha
      etiqueta="Conta o stock em"
      opcoes={UNIDADES_BASE}
      valor={valor}
      erro={erro}
      etiquetaLivre="Escreva em que conta o stock"
      exemploLivre="ex.: barril"
      normalizar={(texto) => texto.toLowerCase()}
      aoMudar={aoMudar}
      dica="A coisa mais pequena que vende à parte. Se vende garrafas soltas, é a garrafa — mesmo que compre à caixa. É nela que o stock é todo contado."
    />
  );
}
