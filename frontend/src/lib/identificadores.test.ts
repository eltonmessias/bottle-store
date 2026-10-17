import { afterEach, describe, expect, it, vi } from 'vitest';
import { novoId } from './identificadores';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Como o browser do telemóvel se comporta fora de um contexto seguro. */
function semContextoSeguro() {
  vi.stubGlobal('crypto', { getRandomValues: globalThis.crypto.getRandomValues.bind(crypto) });
}

describe('novoId', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('dá um UUID da versão 4', () => {
    expect(novoId()).toMatch(UUID);
  });

  it('continua a dar ids sem randomUUID', () => {
    // Ao balcão a app abre-se por http://192.168.x.x, que não é contexto
    // seguro: lá `crypto.randomUUID` não existe. Era aqui que a venda morria
    // em silêncio.
    semContextoSeguro();

    expect(novoId()).toMatch(UUID);
  });

  it('continua a dar ids sem crypto nenhum', () => {
    vi.stubGlobal('crypto', undefined);

    expect(novoId()).toMatch(UUID);
  });

  it('não repete', () => {
    semContextoSeguro();
    const ids = new Set(Array.from({ length: 500 }, () => novoId()));

    expect(ids.size).toBe(500);
  });
});
