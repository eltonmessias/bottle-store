import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Produto, ProdutoParaGravar } from '../../types/dominio';
import { FormularioDeProduto } from './FormularioDeProduto';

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
  stockAtual: 800,
  abaixoDoMinimo: false,
  niveis: [
    { id: 'caixa', nome: 'Caixa', fatorBase: 200, precoCompra: 7000, precoVenda: 8000, ordem: 2 },
    { id: 'unidade', nome: 'Unidade', fatorBase: 1, precoCompra: 35, precoVenda: 50, ordem: 1 },
  ],
};

function mostrar(produto?: Produto) {
  const aoGravar = vi.fn();
  pedir.mockResolvedValue({ conteudo: [], pagina: 0, tamanho: 100, total: 0, totalPaginas: 0 });

  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <FormularioDeProduto
        produto={produto}
        aGravar={false}
        erro={null}
        aoGravar={aoGravar}
        aoCancelar={vi.fn()}
      />
    </QueryClientProvider>,
  );
  return { aoGravar };
}

async function escrever(
  utilizador: ReturnType<typeof userEvent.setup>,
  etiqueta: string | RegExp,
  texto: string,
) {
  // Com vários níveis há campos com a mesma etiqueta; usa-se o primeiro.
  const campo = screen.getAllByLabelText(etiqueta)[0] as HTMLElement;
  await utilizador.clear(campo);
  await utilizador.type(campo, texto);
}

describe('FormularioDeProduto', () => {
  beforeEach(() => {
    pedir.mockReset();
  });

  it('começa com um nível, o mínimo permitido', () => {
    mostrar();

    expect(screen.getAllByLabelText('Nome')).toHaveLength(1);
  });

  it('cria um produto com um nível', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await escrever(utilizador, 'Nome do produto', 'Vinho Tinto');
    await escrever(utilizador, 'Nome', 'Garrafa');
    await escrever(utilizador, 'Vale (unidades base)', '1');
    await escrever(utilizador, 'Compra (MT)', '600');
    await escrever(utilizador, 'Venda (MT)', '850');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(aoGravar).toHaveBeenCalledWith(
      expect.objectContaining({
        nome: 'Vinho Tinto',
        unidadeBase: 'unidade',
        niveis: [expect.objectContaining({ nome: 'Garrafa', fatorBase: 1, precoVenda: 850 })],
      }),
    );
  });

  it('não deixa passar dos 3 níveis', async () => {
    const utilizador = userEvent.setup();
    mostrar();

    await utilizador.click(screen.getByRole('button', { name: 'Juntar nível' }));
    await utilizador.click(screen.getByRole('button', { name: 'Juntar nível' }));

    expect(screen.getAllByLabelText('Nome')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Juntar nível' })).not.toBeInTheDocument();
  });

  it('exige o nome do produto', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('O nome do produto é obrigatório.')).toBeInTheDocument();
    expect(aoGravar).not.toHaveBeenCalled();
  });

  it('recusa um fator base zero', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await escrever(utilizador, 'Nome do produto', 'Teste');
    await escrever(utilizador, 'Nome', 'Caixa');
    await escrever(utilizador, 'Vale (unidades base)', '0');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(
      await screen.findByText('O fator base tem de ser maior do que zero.'),
    ).toBeInTheDocument();
    expect(aoGravar).not.toHaveBeenCalled();
  });

  it('recusa dois níveis com o mesmo nome', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await escrever(utilizador, 'Nome do produto', 'Teste');
    await utilizador.click(screen.getByRole('button', { name: 'Juntar nível' }));

    const nomes = screen.getAllByLabelText('Nome');
    // O primeiro nível já vem preenchido: limpar antes de escrever.
    await utilizador.clear(nomes[0] as HTMLElement);
    await utilizador.type(nomes[0] as HTMLElement, 'Caixa');
    await utilizador.type(nomes[1] as HTMLElement, 'caixa');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(await screen.findByText('Há dois níveis com o mesmo nome.')).toBeInTheDocument();
    expect(aoGravar).not.toHaveBeenCalled();
  });

  it('a editar, traz os níveis do produto e mantém os ids', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar(CIGARROS);

    expect(screen.getAllByLabelText('Nome')).toHaveLength(2);
    await escrever(utilizador, 'Venda (MT)', '9000');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    const [produto] = aoGravar.mock.calls[0] as [ProdutoParaGravar];
    expect(produto.niveis[0]).toMatchObject({ id: 'caixa', nome: 'Caixa', precoVenda: 9000 });
    expect(produto.niveis[1]).toMatchObject({ id: 'unidade', nome: 'Unidade' });
  });

  it('a editar, o stock inicial não se mexe', () => {
    mostrar(CIGARROS);

    expect(screen.getByLabelText(/Stock inicial/)).toBeDisabled();
  });

  it('a unidade base escolhe-se numa lista, não se escreve', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    const unidade = screen.getByLabelText('Unidade base');
    expect(unidade.tagName).toBe('SELECT');

    await escrever(utilizador, 'Nome do produto', 'Castle Lite');
    await utilizador.selectOptions(unidade, 'embalagem');
    await escrever(utilizador, 'Nome', 'Caixa');
    await escrever(utilizador, 'Vale (unidades base)', '4');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(aoGravar).toHaveBeenCalledWith(
      expect.objectContaining({ nome: 'Castle Lite', unidadeBase: 'embalagem' }),
    );
  });

  it('para o que está fora da lista, abre um campo para escrever', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await utilizador.selectOptions(screen.getByLabelText('Unidade base'), '__outra__');

    const livre = screen.getByLabelText('Escreva a unidade base');
    await utilizador.type(livre, 'barril');

    await escrever(utilizador, 'Nome do produto', 'Cerveja de pressão');
    await escrever(utilizador, 'Nome', 'Barril');
    await escrever(utilizador, 'Vale (unidades base)', '1');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(aoGravar).toHaveBeenCalledWith(expect.objectContaining({ unidadeBase: 'barril' }));
  });

  it('a editar, uma unidade fora da lista aparece já no campo livre', () => {
    mostrar({ ...CIGARROS, unidadeBase: 'barril' });

    expect(screen.getByLabelText('Escreva a unidade base')).toHaveValue('barril');
  });

  it('os nomes dos níveis vêm com sugestões', () => {
    mostrar();

    expect(screen.getAllByLabelText('Nome')[0]).toHaveAttribute('list', 'nomes-de-nivel');
    expect(document.querySelectorAll('#nomes-de-nivel option').length).toBeGreaterThan(5);
  });
});
