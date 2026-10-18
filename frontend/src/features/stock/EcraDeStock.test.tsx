import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LinhaDeStock, MovimentoDeStock, Pagina, Produto } from '../../types/dominio';
import { EcraDeStock } from './EcraDeStock';

const { pedir } = vi.hoisted(() => ({ pedir: vi.fn() }));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));

const CIGARROS: Produto = {
  id: 'cigarros',
  nome: 'Cigarros SM',
  categoriaId: null,
  categoriaNome: null,
  unidadeBase: 'unidade',
  stockInicial: 1000,
  stockMinimo: 100,
  ativo: true,
  stockAtual: 80,
  abaixoDoMinimo: true,
  niveis: [
    { id: 'caixa', nome: 'Caixa', fatorBase: 200, precoCompra: 7000, precoVenda: 8000, ordem: 2 },
  ],
};

const LINHAS: LinhaDeStock[] = [
  {
    produtoId: 'cigarros',
    nome: 'Cigarros SM',
    unidadeBase: 'unidade',
    stock: 80,
    stockMinimo: 100,
    abaixoDoMinimo: true,
    ativo: true,
  },
  {
    produtoId: 'cerveja',
    nome: 'Cerveja 2M',
    unidadeBase: 'unidade',
    stock: 500,
    stockMinimo: 48,
    abaixoDoMinimo: false,
    ativo: true,
  },
];

const MOVIMENTOS: MovimentoDeStock[] = [
  {
    id: 'mov-1',
    produtoId: 'cigarros',
    tipo: 'entrada',
    qtdBase: 200,
    vendaId: null,
    nota: 'compra na distribuidora',
    criadoEm: '2026-10-16T08:00:00Z',
    stockAtual: null,
  },
  {
    id: 'mov-2',
    produtoId: 'cigarros',
    tipo: 'venda',
    qtdBase: -120,
    vendaId: 'venda-1',
    nota: null,
    criadoEm: '2026-10-16T10:00:00Z',
    stockAtual: null,
  },
];

function pagina<T>(conteudo: T[]): Pagina<T> {
  return { conteudo, pagina: 0, tamanho: 100, total: conteudo.length, totalPaginas: 1 };
}

function mostrar(linhas: LinhaDeStock[] = LINHAS) {
  pedir.mockImplementation(
    (caminho: string, opcoes?: { parametros?: { abaixoDoMinimo?: boolean } }) => {
      if (caminho === '/stock') {
        const apenasAlerta = opcoes?.parametros?.abaixoDoMinimo;
        return Promise.resolve(
          pagina(apenasAlerta ? linhas.filter((linha) => linha.abaixoDoMinimo) : linhas),
        );
      }
      if (caminho === '/products') {
        return Promise.resolve(pagina([CIGARROS]));
      }
      if (caminho.startsWith('/stock/movements/')) {
        return Promise.resolve(pagina(MOVIMENTOS));
      }
      throw new Error(`Caminho não simulado: ${caminho}`);
    },
  );

  montar();
}

/** Monta o ecrã sem tocar no simulador da API. */
function montar() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <EcraDeStock />
    </QueryClientProvider>,
  );
}

describe('Ecrã de stock', () => {
  beforeEach(() => {
    // Com corpo: `() => pedir.mockReset()` devolveria o mock, e o Vitest
    // trataria esse valor como função de limpeza, chamando-o sem argumentos.
    pedir.mockReset();
  });

  it('mostra o stock repartido pelos níveis, e também em unidades base', async () => {
    mostrar();

    const linha = (await screen.findByText('Cigarros SM')).closest('tr') as HTMLElement;

    // 80 unidades, com caixa de 200: ainda não dá uma caixa. As duas colunas
    // dizem o mesmo neste caso, porque o nível mais pequeno é a unidade base.
    expect(linha.querySelector('[data-etiqueta="Stock"]')).toHaveTextContent('80 unidades');
    expect(linha.querySelector('[data-etiqueta="Em unidades base"]')).toHaveTextContent(
      '80 unidades',
    );
    expect(linha.querySelector('[data-etiqueta="Mínimo"]')).toHaveTextContent('100');
  });

  it('reparte em caixas quando já dá', async () => {
    mostrar([{ ...LINHAS[0]!, stock: 480, abaixoDoMinimo: false }]);

    const linha = (await screen.findByText('Cigarros SM')).closest('tr') as HTMLElement;
    // 480 com caixa de 200: duas caixas e sobram 80 unidades.
    expect(within(linha).getByText(/2 caixas e 80 unidades/)).toBeInTheDocument();
  });

  it('conta os produtos em alerta', async () => {
    mostrar();

    expect(await screen.findByText(/1 produto no mínimo/)).toBeInTheDocument();
  });

  it('o filtro de mínimo deixa só os que estão em alerta', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await screen.findByText('Cerveja 2M');

    await utilizador.click(screen.getByLabelText('Só os que estão no mínimo'));

    await waitFor(() => expect(screen.queryByText('Cerveja 2M')).not.toBeInTheDocument());
    expect(screen.getByText('Cigarros SM')).toBeInTheDocument();
  });

  it('mostra o ledger do produto, com entradas e saídas', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Cigarros SM')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Movimentos' }));

    const janela = await screen.findByRole('dialog');
    expect(within(janela).getByText('Entrada')).toBeInTheDocument();
    expect(within(janela).getByText('+200')).toBeInTheDocument();
    expect(within(janela).getByText('Venda')).toBeInTheDocument();
    expect(within(janela).getByText('−120')).toBeInTheDocument();
    expect(within(janela).getByText('compra na distribuidora')).toBeInTheDocument();
  });

  it('dá entrada de stock a partir daqui, com a conversão à vista', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    const linha = (await screen.findByText('Cigarros SM')).closest('tr') as HTMLElement;

    await utilizador.click(within(linha).getByRole('button', { name: 'Entrada' }));
    const janela = await screen.findByRole('dialog');
    await utilizador.type(within(janela).getByLabelText(/Quantidade/), '2');

    // 2 caixas de 200 = 400 unidades; 80 + 400 = 480, ou seja 2 caixas e 80.
    expect(within(janela).getByText(/400 unidade/)).toBeInTheDocument();
    expect(within(janela).getByText(/2 caixas e 80 unidades/)).toBeInTheDocument();

    await utilizador.click(within(janela).getByRole('button', { name: 'Registar' }));

    await waitFor(() =>
      expect(pedir).toHaveBeenCalledWith(
        '/stock/movements',
        expect.objectContaining({
          metodo: 'POST',
          corpo: expect.objectContaining({ tipo: 'entrada', quantidade: 2, nivelId: 'caixa' }),
        }),
      ),
    );
  });

  it('um erro pode tentar-se outra vez, sem recarregar a página', async () => {
    const utilizador = userEvent.setup();
    // A primeira ida ao servidor falha; a seguinte traz o stock.
    let tentativas = 0;
    pedir.mockImplementation((caminho: string) => {
      if (caminho !== '/stock') {
        return Promise.resolve(pagina([]));
      }
      tentativas += 1;
      return tentativas === 1
        ? Promise.reject(new Error('A rede falhou'))
        : Promise.resolve(pagina(LINHAS));
    });
    montar();

    await utilizador.click(await screen.findByRole('button', { name: 'Tentar outra vez' }));

    expect(await screen.findByText('Cigarros SM')).toBeInTheDocument();
  });
});
