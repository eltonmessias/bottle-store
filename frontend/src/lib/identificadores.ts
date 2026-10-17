/**
 * Ids gerados no dispositivo.
 *
 * A venda leva o id de casa: é isso que deixa reenviá-la sem medo depois de
 * uma falha de rede, porque o backend reconhece o id e não grava duas vezes.
 *
 * `crypto.randomUUID()` só existe em contexto seguro — `localhost` ou HTTPS.
 * Ao balcão, a app abre-se pelo endereço da máquina na rede local
 * (`http://192.168.x.x:5173`), que não é contexto seguro: ali a função não
 * existe e o que se obtinha era um erro a meio do registo da venda, sem nada
 * no ecrã. `crypto.getRandomValues()` existe nos dois casos.
 */

/** Formata 16 bytes como UUID da versão 4. */
function comoUuid(bytes: Uint8Array): string {
  // Os bits que dizem "versão 4" e "variante RFC 4122".
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;

  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

/** Um identificador único, em qualquer sítio onde a app abra. */
export function novoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    // Último recurso: pior aleatoriedade, mas uma venda registada vale mais
    // do que uma venda perdida.
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return comoUuid(bytes);
}
