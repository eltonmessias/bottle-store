import type { SVGProps } from 'react';

/**
 * Ícones da aplicação, desenhados à mão em SVG.
 *
 * São poucos e pequenos: não vale a pena uma biblioteca inteira, que entraria
 * no pacote e teria de ser descarregada no primeiro arranque — e esse é o
 * único momento em que a app precisa mesmo de internet.
 *
 * Todos herdam a cor do texto e têm o mesmo traço, para parecerem do mesmo
 * conjunto.
 */

type Props = SVGProps<SVGSVGElement>;

function Base({ children, ...resto }: Props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...resto}
    >
      {children}
    </svg>
  );
}

/** Garrafa: a marca da loja. */
export function IconeGarrafa(props: Props) {
  return (
    <Base {...props}>
      <path d="M10 2h4v3.2a3 3 0 0 0 .7 1.9l1.1 1.3A5 5 0 0 1 17 11.6V20a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8.4a5 5 0 0 1 1.2-3.2l1.1-1.3a3 3 0 0 0 .7-1.9V2Z" />
      <path d="M7 14h10" />
    </Base>
  );
}

/** Balcão: onde se vende. */
export function IconeBalcao(props: Props) {
  return (
    <Base {...props}>
      <rect x="3" y="4" width="18" height="6" rx="1.5" />
      <path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9" />
      <path d="M10 14h4" />
    </Base>
  );
}

export function IconeRecibo(props: Props) {
  return (
    <Base {...props}>
      <path d="M6 2h12v20l-3-2-3 2-3-2-3 2V2Z" />
      <path d="M9 7h6M9 11h6M9 15h3" />
    </Base>
  );
}

export function IconeCaixa(props: Props) {
  return (
    <Base {...props}>
      <path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9Z" />
      <path d="m3 7.5 9 4.5 9-4.5M12 12v9" />
    </Base>
  );
}

export function IconeStock(props: Props) {
  return (
    <Base {...props}>
      <path d="M4 20V9m5 11V4m5 16v-7m5 7V7" />
    </Base>
  );
}

export function IconeRelatorio(props: Props) {
  return (
    <Base {...props}>
      <path d="M4 4v16h16" />
      <path d="m7 14 3.5-4 3 2.5L20 6" />
    </Base>
  );
}

export function IconeUtilizadores(props: Props) {
  return (
    <Base {...props}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M17 14.4a6 6 0 0 1 4 5.6" />
    </Base>
  );
}

export function IconeProcurar(props: Props) {
  return (
    <Base {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Base>
  );
}

export function IconeMais(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 5v14M5 12h14" />
    </Base>
  );
}

export function IconeMenos(props: Props) {
  return (
    <Base {...props}>
      <path d="M5 12h14" />
    </Base>
  );
}

export function IconeFechar(props: Props) {
  return (
    <Base {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Base>
  );
}

export function IconeSair(props: Props) {
  return (
    <Base {...props}>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="M16 16l4-4-4-4M20 12H9" />
    </Base>
  );
}

export function IconeDescarregar(props: Props) {
  return (
    <Base {...props}>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </Base>
  );
}

/** Três pontos ligados: o gesto de mandar isto a alguém. */
export function IconePartilhar(props: Props) {
  return (
    <Base {...props}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </Base>
  );
}

export function IconeAlerta(props: Props) {
  return (
    <Base {...props}>
      <path d="M10.3 3.9 2.6 17.1A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.9L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4.5M12 17h.01" />
    </Base>
  );
}

export function IconeSemLigacao(props: Props) {
  return (
    <Base {...props}>
      <path d="M3 3l18 18" />
      <path d="M8.5 16.4a5 5 0 0 1 7 0M5.3 13a9.5 9.5 0 0 1 4-2.4M18.7 13a9.5 9.5 0 0 0-3-2.1M2.5 9.5A14 14 0 0 1 7 6.7M21.5 9.5a14 14 0 0 0-9.8-3.4" />
      <path d="M12 20h.01" />
    </Base>
  );
}

export function IconeNuvem(props: Props) {
  return (
    <Base {...props}>
      <path d="M7 18a4 4 0 0 1-.4-8A6 6 0 0 1 18 9.6 3.8 3.8 0 0 1 17.5 18H7Z" />
    </Base>
  );
}

export function IconeVazio(props: Props) {
  return (
    <Base {...props}>
      <path d="M3 8.5 12 4l9 4.5v7L12 20l-9-4.5v-7Z" />
      <path d="M3 8.5 12 13l9-4.5" />
      <path d="M12 13v7" />
    </Base>
  );
}
