import { useState } from 'react';
import { FilaDeOperacoes } from '../sync/FilaDeOperacoes';
import { useSincronizacao } from '../sync/useSincronizacao';
import { Modal } from './Modal';

/**
 * Diz se há ligação e quantas operações estão por enviar.
 *
 * Ao balcão isto tem de estar sempre à vista: é a diferença entre "a venda está
 * no servidor" e "a venda está neste telemóvel". Tocar abre a fila.
 */
export function EstadoDaLigacao() {
  const [aVerFila, setAVerFila] = useState(false);
  const { online, porEnviar, recusadas, aSincronizar, sincronizarAgora } = useSincronizacao();

  if (online && porEnviar === 0 && recusadas === 0) {
    return null;
  }

  const classe = online ? 'ligacao ligacao--pendente' : 'ligacao ligacao--offline';

  return (
    <>
      <div className={classe} role="status">
        <span>
          {!online && 'Sem ligação'}
          {!online && (porEnviar > 0 || recusadas > 0) && ' · '}
          {porEnviar > 0 && `${porEnviar} por enviar`}
          {recusadas > 0 &&
            `${porEnviar > 0 ? ' · ' : ''}${recusadas} recusada${recusadas > 1 ? 's' : ''}`}
        </span>

        <button type="button" className="botao botao--discreto" onClick={() => setAVerFila(true)}>
          Ver fila
        </button>

        {online && porEnviar > 0 && (
          <button
            type="button"
            className="botao botao--discreto"
            disabled={aSincronizar}
            onClick={() => void sincronizarAgora()}
          >
            {aSincronizar ? 'A enviar…' : 'Enviar agora'}
          </button>
        )}
      </div>

      {aVerFila && (
        <Modal titulo="Por enviar" aoFechar={() => setAVerFila(false)}>
          <FilaDeOperacoes />
        </Modal>
      )}
    </>
  );
}
