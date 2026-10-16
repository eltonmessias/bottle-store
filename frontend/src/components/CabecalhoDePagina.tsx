import type { ReactNode } from 'react';

/**
 * Cabeçalho de um ecrã: título, uma linha de contexto e as ações principais.
 *
 * Todos os ecrãs abrem da mesma forma — é o que faz a aplicação parecer uma só
 * coisa, e não um conjunto de páginas.
 */
export function CabecalhoDePagina({
  titulo,
  subtitulo,
  acoes,
}: {
  titulo: string;
  subtitulo?: ReactNode;
  acoes?: ReactNode;
}) {
  return (
    <header className="pagina__cabecalho">
      <div className="pagina__titulos">
        <h1>{titulo}</h1>
        {subtitulo && <p className="pagina__subtitulo">{subtitulo}</p>}
      </div>
      {acoes && <div className="pagina__acoes">{acoes}</div>}
    </header>
  );
}
