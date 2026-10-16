import { useSincronizacao } from '../sync/useSincronizacao';

/**
 * Diz se há ligação e quantas operações estão por enviar.
 *
 * Ao balcão isto tem de estar sempre à vista: é a diferença entre "a venda está
 * no servidor" e "a venda está neste telemóvel".
 */
export function EstadoDaLigacao() {
  const { online, porEnviar, recusadas, aSincronizar, sincronizarAgora } = useSincronizacao();

  if (online && porEnviar === 0 && recusadas === 0) {
    return null;
  }

  const classe = online ? 'ligacao ligacao--pendente' : 'ligacao ligacao--offline';

  return (
    <div className={classe} role="status">
      <span>
        {!online && 'Sem ligação'}
        {!online && porEnviar > 0 && ' · '}
        {porEnviar > 0 && `${porEnviar} por enviar`}
        {recusadas > 0 && ` · ${recusadas} recusada${recusadas > 1 ? 's' : ''}`}
      </span>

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
  );
}
