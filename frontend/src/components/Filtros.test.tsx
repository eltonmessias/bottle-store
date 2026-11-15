import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Filtros } from './Filtros';

/**
 * O `useEcraEstreito` pergunta ao `matchMedia`, que em jsdom não existe — por
 * isso, sem este fingimento, só se testaria o ramo largo. E é o estreito que
 * esconde os campos atrás de um botão: é esse que precisa de prova.
 */
function fingirEcra(estreito: boolean) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: estreito,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

function desenhar() {
  render(
    <Filtros resumo="Hoje · Todas">
      <label>
        De
        <input type="date" defaultValue="2026-11-15" />
      </label>
    </Filtros>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('Filtros', () => {
  it('num ecrã largo mostra os campos, sem botão nenhum pelo meio', () => {
    fingirEcra(false);
    desenhar();

    expect(screen.getByLabelText('De')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filtrar/ })).not.toBeInTheDocument();
  });

  it('num telemóvel começa por uma linha que diz como está filtrado', () => {
    fingirEcra(true);
    desenhar();

    // Os campos não estão escondidos com CSS: não estão lá.
    expect(screen.queryByLabelText('De')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hoje · Todas/ })).toBeInTheDocument();
  });

  it('e os campos abrem na folha, com saída para a lista', async () => {
    const utilizador = userEvent.setup();
    fingirEcra(true);
    desenhar();

    await utilizador.click(screen.getByRole('button', { name: /Hoje · Todas/ }));

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('De')).toBeInTheDocument();

    await utilizador.click(screen.getByRole('button', { name: 'Ver a lista' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // E a linha volta, para se poder filtrar outra vez.
    expect(screen.getByRole('button', { name: /Hoje · Todas/ })).toBeInTheDocument();
  });
});
