import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ContextoDeSessao, type Sessao } from './contexto';
import { EcraDeLogin } from './EcraDeLogin';

/** Monta o ecrã com uma sessão simulada. */
function mostrar(sessao: Partial<Sessao> = {}) {
  const entrar = sessao.entrar ?? vi.fn().mockResolvedValue(undefined);
  const valor: Sessao = {
    aCarregar: false,
    autenticado: false,
    perfil: null,
    erroDeAcesso: null,
    entrar,
    sair: vi.fn(),
    ...sessao,
  };

  render(
    <ContextoDeSessao.Provider value={valor}>
      <EcraDeLogin />
    </ContextoDeSessao.Provider>,
  );
  return { entrar };
}

describe('EcraDeLogin', () => {
  it('está todo em Português', () => {
    mostrar();

    expect(screen.getByRole('heading', { name: 'Bottle Store' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('entra com o email e a password escritos', async () => {
    const utilizador = userEvent.setup();
    const { entrar } = mostrar();

    await utilizador.type(screen.getByLabelText('Email'), 'dona@loja.co.mz');
    await utilizador.type(screen.getByLabelText('Password'), 'segredo123');
    await utilizador.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(entrar).toHaveBeenCalledWith('dona@loja.co.mz', 'segredo123');
  });

  it('avisa quando os campos estão vazios, e não tenta entrar', async () => {
    const utilizador = userEvent.setup();
    const { entrar } = mostrar();

    await utilizador.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('O email é obrigatório.')).toBeInTheDocument();
    expect(screen.getByText('A password é obrigatória.')).toBeInTheDocument();
    expect(entrar).not.toHaveBeenCalled();
  });

  it('avisa quando o email não é válido', async () => {
    const utilizador = userEvent.setup();
    const { entrar } = mostrar();

    await utilizador.type(screen.getByLabelText('Email'), 'nao-e-email');
    await utilizador.type(screen.getByLabelText('Password'), 'segredo123');
    await utilizador.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Escreva um email válido.')).toBeInTheDocument();
    expect(entrar).not.toHaveBeenCalled();
  });

  it('mostra o erro de quem falhou o login', async () => {
    const utilizador = userEvent.setup();
    mostrar({ entrar: vi.fn().mockRejectedValue(new Error('Email ou password errados.')) });

    await utilizador.type(screen.getByLabelText('Email'), 'dona@loja.co.mz');
    await utilizador.type(screen.getByLabelText('Password'), 'errada');
    await utilizador.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou password errados.');
  });

  it('explica a quem não tem acesso à loja', () => {
    mostrar({
      erroDeAcesso:
        'A sua conta ainda não está registada nesta loja. Pede ao dono para te dar acesso.',
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Pede ao dono');
  });
});
