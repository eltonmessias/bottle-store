import type { ReactNode } from 'react';
import { IconeVazio } from './Icone';

/**
 * Estado vazio: diz o que não há e o que fazer a seguir.
 *
 * Uma lista vazia sem explicação parece uma avaria.
 */
export function Vazio({
  titulo,
  texto,
  acao,
}: {
  titulo: string;
  texto?: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <div className="vazio">
      <IconeVazio className="vazio__icone" />
      <p className="vazio__titulo">{titulo}</p>
      {texto && <p className="vazio__texto">{texto}</p>}
      {acao}
    </div>
  );
}
