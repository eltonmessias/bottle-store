/**
 * Esqueletos: a forma do conteúdo, enquanto ele não chega.
 *
 * Uma roda a girar não diz nada sobre o que vem, e quando o conteúdo chega
 * empurra o ecrã todo. O esqueleto ocupa desde já o espaço certo, por isso
 * nada salta — ao balcão, um botão que muda de sítio a meio do toque é uma
 * venda mal registada.
 */

/** Bloco cinzento. A forma vem da classe, não de medidas soltas. */
export function Esqueleto({ forma }: { forma: 'titulo' | 'legenda' | 'etiqueta' | 'nivel' }) {
  return <span className={`esqueleto esqueleto--${forma}`} aria-hidden="true" />;
}

/**
 * A grelha do catálogo, à espera.
 *
 * São seis cartões porque é mais ou menos o que cabe num ecrã — encher a
 * página de esqueletos promete mais do que costuma vir.
 */
export function EsqueletoDeCartoesDeProduto({
  quantos = 6,
  texto = 'A carregar…',
}: {
  quantos?: number;
  texto?: string;
}) {
  return (
    <div role="status" aria-busy="true">
      <span className="so-leitor">{texto}</span>
      <ul className="produtos-grelha" aria-hidden="true">
        {Array.from({ length: quantos }, (_, indice) => (
          <li key={indice} className="produto-cartao produto-cartao--esqueleto">
            <div className="produto-cartao__topo">
              <div className="esqueleto-pilha">
                <Esqueleto forma="titulo" />
                <Esqueleto forma="legenda" />
              </div>
              <Esqueleto forma="etiqueta" />
            </div>
            <div className="niveis-botoes">
              <Esqueleto forma="nivel" />
              <Esqueleto forma="nivel" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
