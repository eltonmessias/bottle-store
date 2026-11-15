import { useState, type ReactNode } from 'react';
import { useEcraEstreito } from '../lib/useEcraEstreito';
import { IconeProcurar } from './Icone';
import { Modal } from './Modal';

/**
 * Os filtros de um ecrã de lista.
 *
 * Num ecrã largo ficam todos à vista, como sempre estiveram. Num telemóvel
 * não: medidos a 375x812, o cabeçalho, os cartões de resumo e os filtros do
 * ecrã de Vendas somavam 535px dos 700 que sobram entre as duas barras — a
 * primeira venda ficava fora do ecrã. Abria-se o histórico e não se via
 * histórico nenhum.
 *
 * A troca é esta: no telemóvel fica uma linha que diz como está filtrado, e
 * os campos abrem numa folha quando são precisos. Filtrar faz-se de vez em
 * quando; ler a lista é o que se faz sempre.
 */
export function Filtros({
  resumo,
  children,
}: {
  /** Como está filtrado agora, em poucas palavras: "Hoje · Todas". */
  resumo: ReactNode;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(false);
  const estreito = useEcraEstreito();

  if (!estreito) {
    return <div className="filtros">{children}</div>;
  }

  return (
    <>
      <button
        type="button"
        className="filtros-resumo"
        onClick={() => setAberto(true)}
        aria-haspopup="dialog"
      >
        <IconeProcurar className="filtros-resumo__icone" />
        <span className="filtros-resumo__texto">{resumo}</span>
        <span className="filtros-resumo__acao">Filtrar</span>
      </button>

      {aberto && (
        <Modal titulo="Filtrar" variante="folha" aoFechar={() => setAberto(false)}>
          <div className="filtros filtros--folha">{children}</div>
          <button
            type="button"
            className="botao botao--principal botao--largo"
            onClick={() => setAberto(false)}
          >
            Ver a lista
          </button>
        </Modal>
      )}
    </>
  );
}
