import { describe, expect, it } from 'vitest';
import { traduzirErroDeLogin } from './traducaoDeErros';

/** O Supabase responde em inglês; ao balcão as mensagens têm de ser em Português. */
describe('traduzirErroDeLogin', () => {
  it('traduz credenciais erradas', () => {
    expect(traduzirErroDeLogin('Invalid login credentials')).toBe('Email ou password errados.');
  });

  it('traduz email não confirmado', () => {
    expect(traduzirErroDeLogin('Email not confirmed')).toBe(
      'Esta conta ainda não confirmou o email.',
    );
  });

  it('traduz demasiadas tentativas', () => {
    expect(traduzirErroDeLogin('For security purposes, rate limit exceeded')).toContain(
      'Demasiadas tentativas',
    );
  });

  it('traduz falta de ligação', () => {
    expect(traduzirErroDeLogin('Failed to fetch')).toContain('Sem ligação');
  });

  it('tem uma mensagem em Português para o que não conhece', () => {
    expect(traduzirErroDeLogin('Something exploded')).toBe(
      'Não foi possível iniciar sessão. Tente outra vez.',
    );
  });
});
