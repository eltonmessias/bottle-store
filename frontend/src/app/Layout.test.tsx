import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Papel } from '../types/dominio';
import { Layout } from './Layout';

const { perfil } = vi.hoisted(() => ({ perfil: vi.fn() }));
vi.mock('../features/auth/useSessao', () => ({
  useSessao: () => ({ perfil: perfil(), sair: vi.fn() }),
}));
vi.mock('../components/EstadoDaLigacao', () => ({ EstadoDaLigacao: () => null }));

function mostrar(papel: Papel) {
  perfil.mockReturnValue({ id: 'u1', nome: 'Dona Maria', papel, ativo: true });
  render(
    <MemoryRouter>
      <Layout />
    </MemoryRouter>,
  );
}

/** A barra de baixo é a única navegação que existe no telemóvel. */
function barraDeBaixo() {
  return screen.getByRole('navigation', { name: 'Navegação' });
}

describe('Moldura', () => {
  it('nenhum ecrã do papel fica inalcançável no telemóvel', async () => {
    const utilizador = userEvent.setup();
    mostrar('dono');

    // O dono tem oito ecrãs e na barra cabem quatro: o resto está em "Mais".
    await utilizador.click(within(barraDeBaixo()).getByRole('button', { name: 'Mais' }));
    const folha = await screen.findByRole('dialog', { name: 'Ir para' });

    const alcancaveis = [
      ...within(barraDeBaixo()).getAllByRole('link'),
      ...within(folha).getAllByRole('link'),
    ].map((ligacao) => ligacao.getAttribute('href'));

    expect(alcancaveis).toEqual(
      expect.arrayContaining([
        '/',
        '/vendas',
        '/produtos',
        '/stock',
        '/clientes',
        '/fiado',
        '/relatorios',
        '/utilizadores',
      ]),
    );
  });

  it('o caixa só tem o balcão, e não lhe aparece o "Mais" vazio', () => {
    mostrar('caixa');

    const ligacoes = within(barraDeBaixo())
      .getAllByRole('link')
      .map((ligacao) => ligacao.getAttribute('href'));

    expect(ligacoes).toEqual(['/']);
    expect(within(barraDeBaixo()).queryByRole('button', { name: 'Mais' })).not.toBeInTheDocument();
  });

  it('o gerente não vê relatórios nem utilizadores em lado nenhum', async () => {
    const utilizador = userEvent.setup();
    mostrar('gerente');

    await utilizador.click(within(barraDeBaixo()).getByRole('button', { name: 'Mais' }));
    const folha = await screen.findByRole('dialog', { name: 'Ir para' });

    const alcancaveis = [
      ...within(barraDeBaixo()).getAllByRole('link'),
      ...within(folha).getAllByRole('link'),
    ].map((ligacao) => ligacao.getAttribute('href'));

    expect(alcancaveis).toContain('/fiado');
    expect(alcancaveis).not.toContain('/relatorios');
    expect(alcancaveis).not.toContain('/utilizadores');
  });
});
