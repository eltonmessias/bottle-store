import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Venda } from '../../types/dominio';
import { Recibo } from './Recibo';

function venda(parcial: Partial<Venda> = {}): Venda {
  return {
    id: 'venda-1',
    subtotal: 8000,
    desconto: 0,
    total: 8000,
    formaPagamento: 'dinheiro',
    formaPagamentoNome: 'Dinheiro',
    valorRecebido: 10000,
    troco: 2000,
    estado: 'ativa',
    lucro: 1000,
    criadoPor: null,
    criadoEm: '2026-10-16T10:30:00Z',
    itens: [
      {
        id: 'item-1',
        produtoId: 'cigarros',
        produtoNome: 'Cigarros SM',
        nivelId: 'caixa',
        nivelNome: 'Caixa',
        fatorBase: 200,
        quantidade: 1,
        precoVenda: 8000,
        precoCompra: 7000,
        totalLinha: 8000,
        lucroLinha: 1000,
      },
    ],
    ...parcial,
  };
}

describe('Recibo', () => {
  it('mostra os totais e o troco', () => {
    render(<Recibo venda={venda()} aoFechar={vi.fn()} />);

    expect(screen.getByText('Venda registada')).toBeInTheDocument();
    expect(screen.getByText('Dinheiro')).toBeInTheDocument();
    expect(screen.getByText('2 000,00 MT')).toBeInTheDocument();
  });

  it('abre mesmo sem data — era isto que deixava o ecrã escuro', () => {
    // O backend deixava `criadoEm` de fora da resposta de uma venda acabada de
    // gravar; o recibo rebentava e levava a app atrás.
    const semData = { ...venda(), criadoEm: undefined as unknown as string };

    render(<Recibo venda={semData} aoFechar={vi.fn()} />);

    expect(screen.getByText('Venda registada')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('marca a venda que ficou por enviar', () => {
    render(<Recibo venda={venda()} porEnviar aoFechar={vi.fn()} />);

    expect(screen.getByText('Venda guardada')).toBeInTheDocument();
    expect(screen.getByText(/É enviada assim que houver ligação/)).toBeInTheDocument();
  });

  it('não oferece cancelar numa venda por enviar', () => {
    render(<Recibo venda={venda()} porEnviar aoCancelarVenda={vi.fn()} aoFechar={vi.fn()} />);

    expect(screen.queryByRole('button', { name: /Cancelar esta venda/ })).not.toBeInTheDocument();
  });

  it('avisa quando a venda está cancelada', () => {
    render(<Recibo venda={venda({ estado: 'cancelada' })} aoFechar={vi.fn()} />);

    expect(screen.getByText(/O stock foi reposto/)).toBeInTheDocument();
  });
});
