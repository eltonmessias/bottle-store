import { describe, expect, it } from 'vitest';
import { traduzirErroDeLogin } from './traducaoDeErros';

/**
 * O backend da loja já responde em Português, com a mensagem pronta a mostrar.
 * O que sobra para esta função é o que o backend não chega a dizer — porque
 * não foi alcançado.
 */
describe('traduzirErroDeLogin', () => {
  it('passa à frente a mensagem que o backend já deu', () => {
    expect(traduzirErroDeLogin('Email ou password errados.')).toBe('Email ou password errados.');
    expect(
      traduzirErroDeLogin('Demasiadas tentativas. Tente outra vez dentro de 15 minuto(s).'),
    ).toContain('Demasiadas tentativas');
  });

  it('explica a falta de ligação, que é o que o backend não pode dizer', () => {
    expect(traduzirErroDeLogin('Sem ligação ao servidor. A operação fica guardada.')).toContain(
      'Verifique a rede',
    );
    expect(traduzirErroDeLogin('Failed to fetch')).toContain('Verifique a rede');
  });
});
