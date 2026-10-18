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

/** O nome do nível escolhe-se de uma lista; "Outro…" abre um campo. */
async function escolherNivel(
  utilizador: ReturnType<typeof userEvent.setup>,
  nome: string,
  posicao = 0,
) {
  const campo = screen.getAllByLabelText('Nome')[posicao] as HTMLSelectElement;
  await utilizador.selectOptions(campo, nome);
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
    await escolherNivel(utilizador, 'Garrafa');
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
    await escolherNivel(utilizador, 'Caixa');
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

    await escolherNivel(utilizador, 'Caixa', 0);
    await escolherNivel(utilizador, 'Caixa', 1);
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
    await escolherNivel(utilizador, 'Caixa');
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
    await utilizador.type(livre, 'balde');

    await escrever(utilizador, 'Nome do produto', 'Gelo');
    await escolherNivel(utilizador, 'Saco');
    await escrever(utilizador, 'Vale (unidades base)', '1');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(aoGravar).toHaveBeenCalledWith(expect.objectContaining({ unidadeBase: 'balde' }));
  });

  it('a editar, uma unidade fora da lista aparece já no campo livre', () => {
    mostrar({ ...CIGARROS, unidadeBase: 'balde' });

    expect(screen.getByLabelText('Escreva a unidade base')).toHaveValue('balde');
  });

  it('o nome do nível escolhe-se de uma lista', () => {
    mostrar();

    const nome = screen.getAllByLabelText('Nome')[0] as HTMLSelectElement;
    expect(nome.tagName).toBe('SELECT');
    // Caixa, Grade, Embalagem… e a saída para o que foge à lista.
    expect(nome.options.length).toBeGreaterThan(5);
    expect([...nome.options].at(-1)?.text).toBe('Outro…');
  });

  it('para um nível fora da lista, abre um campo para escrever', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await escrever(utilizador, 'Nome do produto', 'Vinho a granel');
    await escolherNivel(utilizador, '__outra__');
    await utilizador.type(screen.getByLabelText('Escreva o nome do nível 1'), 'Balde');
    await escrever(utilizador, 'Vale (unidades base)', '12');
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(aoGravar).toHaveBeenCalledWith(
      expect.objectContaining({
        niveis: [expect.objectContaining({ nome: 'Balde', fatorBase: 12 })],
      }),
    );
  });

  it('a editar, um nível fora da lista aparece já no campo livre', () => {
    mostrar({
      ...CIGARROS,
      niveis: [{ ...CIGARROS.niveis[0]!, nome: 'Balde' }],
    });

    expect(screen.getByLabelText('Escreva o nome do nível 1')).toHaveValue('Balde');
  });

  it('avisa quando a caixa vale menos do que a unidade, mas deixa gravar', async () => {
    const utilizador = userEvent.setup();
    const { aoGravar } = mostrar();

    await escrever(utilizador, 'Nome do produto', 'Brutal Fruit');
    await escolherNivel(utilizador, 'Caixa');
    await escrever(utilizador, 'Vale (unidades base)', '1');
    await utilizador.click(screen.getByRole('button', { name: 'Juntar nível' }));
    await escolherNivel(utilizador, 'Unidade', 1);
    const fatores = screen.getAllByLabelText('Vale (unidades base)');
    await utilizador.clear(fatores[1] as HTMLElement);
    await utilizador.type(fatores[1] as HTMLElement, '4');

    expect(await screen.findByText(/Caixa vale menos do que Unidade/)).toBeInTheDocument();

    // É um aviso, não uma recusa: a loja é que sabe o que vende.
    await utilizador.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(aoGravar).toHaveBeenCalled();
  });
});
