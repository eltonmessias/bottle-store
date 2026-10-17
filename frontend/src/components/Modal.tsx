import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconeFechar } from './Icone';

/**
 * Janela sobreposta, para formulários curtos.
 *
 * Fecha com Escape e devolve o foco a quem a abriu — ao balcão, mexe-se muito
 * por teclado.
 *
 * Com `variante="folha"` sobe do fundo do ecrã em vez de ficar ao centro: é o
 * que serve quando o conteúdo é para usar com o polegar, num telemóvel.
 */
export function Modal({
  titulo,
  children,
  aoFechar,
  variante = 'centro',
}: {
  titulo: string;
  children: ReactNode;
  aoFechar: () => void;
  variante?: 'centro' | 'folha';
}) {
  const tituloId = useId();
  const caixa = useRef<HTMLDivElement>(null);

  /*
   * O que fecha a janela guarda-se numa referência, de propósito: quem a abre
   * costuma passar uma função nova a cada render, e se o efeito dependesse
   * dela voltava a pôr o foco na caixa a cada tecla — escrever num campo
   * ficava impossível.
   */
  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  }, [aoFechar]);

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    caixa.current?.focus();

    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') {
        fechar.current();
      }
    }
    document.addEventListener('keydown', aoTeclar);

    return () => {
      document.removeEventListener('keydown', aoTeclar);
      anterior?.focus();
    };
  }, []);

  return (
    <div
      className={`modal-fundo modal-fundo--${variante}`}
      onMouseDown={(evento) => evento.target === evento.currentTarget && aoFechar()}
    >
      <div
        className={`modal modal--${variante}`}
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
