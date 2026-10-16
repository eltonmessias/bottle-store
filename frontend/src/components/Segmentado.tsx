/**
 * Escolha entre poucas opções, sempre à vista.
 *
 * Num sistema de gestão vale mais ver os estados possíveis do que abrir uma
 * lista para os descobrir — e ao balcão poupa um toque.
 */
export function Segmentado<T extends string>({
  etiqueta,
  valor,
  opcoes,
  aoMudar,
}: {
  etiqueta: string;
  valor: T;
  opcoes: { valor: T; nome: string }[];
  aoMudar: (valor: T) => void;
}) {
  return (
    <div className="segmentado-campo">
      <span className="campo__etiqueta">{etiqueta}</span>
      <div className="segmentado" role="group" aria-label={etiqueta}>
        {opcoes.map((opcao) => (
          <button
            key={opcao.valor}
            type="button"
            className={opcao.valor === valor ? 'segmentado__opcao ativa' : 'segmentado__opcao'}
            aria-pressed={opcao.valor === valor}
            onClick={() => aoMudar(opcao.valor)}
          >
            {opcao.nome}
          </button>
        ))}
      </div>
    </div>
  );
}
