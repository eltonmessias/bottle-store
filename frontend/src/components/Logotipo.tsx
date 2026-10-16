/**
 * A marca da loja.
 *
 * O símbolo são duas garrafas sobrepostas: o par sugere o duplo B de Big
 * Brother e continua a ler-se como loja de bebidas a 16px, que é o tamanho do
 * ícone no separador do browser. A garrafa da frente tem uma faixa de rótulo,
 * que é o que impede o símbolo de parecer um ícone genérico.
 *
 * Desenhado à mão em SVG para herdar as cores da marca e não depender de
 * ficheiros de imagem — que teriam de ser descarregados no primeiro arranque,
 * o único momento em que a app precisa mesmo de internet.
 */

/** Garrafa, desenhada numa caixa de 48×48. */
const GARRAFA =
  'M22 5h6v7.5c0 1.5.5 3 1.5 4.2l1.6 1.9A8 8 0 0 1 33 23.8V39.5a3.5 3.5 0 0 1-3.5 3.5h-12A3.5 3.5 0 0 1 16 39.5V23.8a8 8 0 0 1 1.9-5.2l1.6-1.9A6.5 6.5 0 0 0 21 12.5V5Z';

export function Simbolo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      {/*
        O par ocupa x 6..33, por isso o centro geométrico do quadrado deixaria
        o símbolo encostado à esquerda: desloca-se para ficar ao centro à vista.
      */}
      <g transform="translate(2.5 0)">
        {/* A garrafa de trás dá profundidade e faz o par. */}
        <path
          d={GARRAFA}
          transform="translate(-7.5 5.5) scale(0.8)"
          fill="currentColor"
          opacity="0.42"
        />
        <path d={GARRAFA} fill="currentColor" />
        {/* Faixa do rótulo, vazada: fica da cor do fundo da marca. */}
        <rect x="18" y="29" width="13" height="6" rx="1.2" fill="var(--marca-fundo, #2544e4)" />
      </g>
    </svg>
  );
}

/** O símbolo dentro do quadrado da marca. */
export function Logotipo({ tamanho = 'medio' }: { tamanho?: 'pequeno' | 'medio' | 'grande' }) {
  return (
    <span className={`logotipo logotipo--${tamanho}`} aria-hidden="true">
      <Simbolo className="logotipo__simbolo" />
    </span>
  );
}

/**
 * Símbolo e nome, para a barra lateral e para a entrada.
 *
 * O nome é texto a sério, não uma imagem: lê-se em qualquer tamanho, é
 * procurável e acompanha o tema claro ou escuro.
 */
export function LogotipoCompleto({
  tamanho = 'medio',
  descricao = 'Gestão e vendas',
}: {
  tamanho?: 'pequeno' | 'medio' | 'grande';
  descricao?: string;
}) {
  return (
    <span className={`marca marca--${tamanho}`}>
      <Logotipo tamanho={tamanho} />
      <span className="marca__texto">
        <strong className="marca__nome">Big Brother</strong>
        <span className="marca__descricao">{descricao}</span>
      </span>
    </span>
  );
}
