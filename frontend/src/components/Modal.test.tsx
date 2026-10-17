import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

/**
 * Pai que volta a renderizar a cada tecla e passa um `aoFechar` novo de cada
 * vez — é o caso comum, e era o que fazia a janela roubar o foco ao campo.
 */
function PaiQueRenderiza({ aoFechar = () => {} }: { aoFechar?: () => void }) {
  const [texto, setTexto] = useState('');

  return (
    <Modal titulo="Entrada de stock" variante="centro" aoFechar={() => aoFechar()}>
      <label>
        Quantidade
        <input value={texto} onChange={(evento) => setTexto(evento.target.value)} />
      </label>
    </Modal>
  );
}

describe('Modal', () => {
  it('deixa escrever num campo sem perder o foco', async () => {
    const utilizador = userEvent.setup();
    render(<PaiQueRenderiza />);

    const campo = screen.getByLabelText('Quantidade');
    await utilizador.type(campo, '240');

    expect(campo).toHaveValue('240');
    expect(campo).toHaveFocus();
  });

  it('fecha com Escape', async () => {
    const utilizador = userEvent.setup();
    const aoFechar = vi.fn();
    render(<PaiQueRenderiza aoFechar={aoFechar} />);

    await utilizador.keyboard('{Escape}');

    expect(aoFechar).toHaveBeenCalledOnce();
  });

  it('a folha é a mesma janela, noutro sítio do ecrã', () => {
    render(
      <Modal titulo="Venda" variante="folha" aoFechar={() => {}}>
        <p>Carrinho vazio.</p>
      </Modal>,
    );

    expect(screen.getByRole('dialog', { name: 'Venda' })).toHaveClass('modal--folha');
  });
});
