import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LimiteDeErro } from './LimiteDeErro';

/** Componente que falha a renderizar, como o recibo falhava. */
function Partido(): never {
  throw new Error('Invalid time value');
}

describe('LimiteDeErro', () => {
  beforeEach(() => {
    // O React escreve o erro na consola; aqui só faz barulho.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deixa passar o que funciona', () => {
    render(
      <LimiteDeErro>
        <p>Balcão</p>
      </LimiteDeErro>,
    );

    expect(screen.getByText('Balcão')).toBeInTheDocument();
  });

  it('mostra o erro em vez de deixar o ecrã vazio', () => {
    render(
      <LimiteDeErro>
        <Partido />
      </LimiteDeErro>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Este ecrã não conseguiu abrir');
    expect(screen.getByText('Invalid time value')).toBeInTheDocument();
  });

  it('avisa que a operação anterior pode ter sido gravada', () => {
    render(
      <LimiteDeErro>
        <Partido />
      </LimiteDeErro>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/pode ter sido gravada/);
  });

  it('deixa tentar outra vez', async () => {
    const utilizador = userEvent.setup();
    let falhar = true;

    function Instavel() {
      if (falhar) {
        throw new Error('falhou');
      }
      return <p>Já abre</p>;
    }

    render(
      <LimiteDeErro>
        <Instavel />
      </LimiteDeErro>,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    falhar = false;
    await utilizador.click(screen.getByRole('button', { name: 'Tentar outra vez' }));

    expect(screen.getByText('Já abre')).toBeInTheDocument();
  });
});
