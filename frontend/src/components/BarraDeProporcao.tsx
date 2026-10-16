import { formatMT } from '../lib/moeda';

/**
 * Quanto é que cada forma de pagamento pesa no total.
 *
 * Uma barra por linha, com o valor ao lado: compara-se de relance sem precisar
 * de um gráfico de fatias, que é sempre pior a comparar grandezas parecidas.
 */
export function BarraDeProporcao({
  nome,
  valor,
  total,
  nota,
}: {
  nome: string;
  valor: number;
  total: number;
  nota?: string;
}) {
  const fatia = total > 0 ? Math.round((valor / total) * 100) : 0;

  return (
    <div className="proporcao">
      <div className="proporcao__topo">
        <span className="proporcao__nome">{nome}</span>
        <span className="proporcao__valor">{formatMT(valor)}</span>
      </div>
      <div className="proporcao__barra" role="img" aria-label={`${nome}: ${fatia}% do total`}>
        <span className="proporcao__preenchimento" style={{ width: `${fatia}%` }} />
      </div>
      <span className="proporcao__nota">
        {fatia}%{nota ? ` · ${nota}` : ''}
      </span>
    </div>
  );
}
