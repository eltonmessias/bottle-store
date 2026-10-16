import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconeFechar } from './Icone';

/**
 * Janela sobreposta, para formulários curtos.
 *
 * Fecha com Escape e devolve o foco a quem a abriu — ao balcão, mexe-se muito
 * por teclado.
 */
export function Modal({
  titulo,
  children,
  aoFechar,
}: {
  titulo: string;
  children: ReactNode;
  aoFechar: () => void;
}) {
  const tituloId = useId();
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    caixa.current?.focus();

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        aoFechar();
      }
    }
    document.addEventListener('keydown', aoTeclar);

    return () => {
      document.removeEventListener('keydown', aoTeclar);
      anterior?.focus();
    };
  }, [aoFechar]);

  return (
    <div
      className="modal-fundo"
      onMouseDown={(evento) => evento.target === evento.currentTarget && aoFechar()}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={tituloId}
        tabIndex={-1}
        ref={caixa}
      >
        <div className="modal__cabecalho">
          <h2 id={tituloId} className="modal__titulo">
            {titulo}
          </h2>
          <button
            type="button"
            className="botao botao--discreto botao--quadrado"
            aria-label="Fechar"
            onClick={aoFechar}
          >
            <IconeFechar className="botao__icone" />
          </button>
        </div>
        <div className="modal__corpo">{children}</div>
      </div>
    </div>
  );
}
