import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErroDeRede } from '../../lib/api';
import type { Pagina, Produto, Venda } from '../../types/dominio';
import { EcraDePontoDeVenda } from './EcraDePontoDeVenda';

// A API é simulada: o que se testa aqui é o ecrã, não a rede.
const { pedir, juntarAFila, atualizarContagem } = vi.hoisted(() => ({
  pedir: vi.fn(),
  juntarAFila: vi.fn(),
  atualizarContagem: vi.fn(),
}));
vi.mock('../../lib/api', async (original) => ({
  ...(await original<typeof import('../../lib/api')>()),
  pedir,
}));
vi.mock('../../sync/outbox', () => ({ juntarAFila }));
vi.mock('../../sync/useSincronizacao', () => ({
  useSincronizacao: () => ({
    online: true,
    porEnviar: 0,
    recusadas: 0,
    aSincronizar: false,
    sincronizarAgora: vi.fn(),
    atualizarContagem,
  }),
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
  stockAtual: 1000,
  abaixoDoMinimo: false,
  niveis: [
    { id: 'caixa', nome: 'Caixa', fatorBase: 200, precoCompra: 7000, precoVenda: 8000, ordem: 2 },
    { id: 'unidade', nome: 'Unidade', fatorBase: 1, precoCompra: 35, precoVenda: 50, ordem: 1 },
  ],
};

function catalogo(produtos: Produto[]): Pagina<Produto> {
  return { conteudo: produtos, pagina: 0, tamanho: 200, total: produtos.length, totalPaginas: 1 };
}

/** Venda como o backend a devolve: 1 caixa, em dinheiro, com troco. */
const VENDA_GRAVADA: Venda = {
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
};

function mostrar(produtos: Produto[] = [CIGARROS]) {
  pedir.mockImplementation((caminho: string, opcoes?: { metodo?: string }) => {
    if (caminho === '/products') {
      return Promise.resolve(catalogo(produtos));
    }
    if (caminho === '/sales' && opcoes?.metodo === 'POST') {
      return Promise.resolve(VENDA_GRAVADA);
    }
    throw new Error(`Caminho não simulado: ${caminho}`);
  });

  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  render(
    <QueryClientProvider client={cache}>
      <EcraDePontoDeVenda />
    </QueryClientProvider>,
  );
}

/**
 * jsdom não tem largura: diz-se-lhe qual é.
 *
 * Por omissão `matchMedia` nunca corresponde, o que dá o balcão largo — é o
 * que os testes mais antigos assumem.
 */
function ecraEstreito() {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: true,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

/** Monta o ecrã com um simulador de API próprio. */
function montar() {
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={cache}>
      <EcraDePontoDeVenda />
    </QueryClientProvider>,
  );
}

/** Põe uma caixa no carrinho. */
async function juntarUmaCaixa(utilizador: ReturnType<typeof userEvent.setup>) {
  const produto = await screen.findByRole('heading', { name: 'Cigarros SM' });
  const cartao = produto.closest('li');
  await utilizador.click(within(cartao as HTMLElement).getByRole('button', { name: /Caixa/ }));
}

/** Quatro produtos: um a mais do que a barra mostrava antes de rolar. */
const QUATRO_PRODUTOS: Produto[] = ['Cigarros SM', 'Laurentina', 'Manica', 'Coca-Cola'].map(
  (nome, indice) => ({
    ...CIGARROS,
    id: `produto-${indice}`,
    nome,
  }),
);

describe('Ecrã de ponto de venda', () => {
  beforeEach(() => {
    pedir.mockReset();
    juntarAFila.mockReset();
    juntarAFila.mockResolvedValue(undefined);
    atualizarContagem.mockReset();
    atualizarContagem.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('mostra os produtos com os seus níveis e preços', async () => {
    mostrar();

    expect(await screen.findByRole('heading', { name: 'Cigarros SM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Caixa/ })).toHaveTextContent('8');
    expect(screen.getByRole('button', { name: /Unidade/ })).toHaveTextContent('50,00 MT');
  });

  it('começa com o carrinho vazio', async () => {
    mostrar();

    expect(await screen.findByText(/Carrinho vazio/)).toBeInTheDocument();
  });

  it('junta um nível ao carrinho e mostra o total', async () => {
    const utilizador = userEvent.setup();
    mostrar();

    await juntarUmaCaixa(utilizador);

    const venda = screen.getByRole('complementary', { name: 'Venda em curso' });
    expect(within(venda).getByText('Cigarros SM')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirmar venda/ })).toHaveTextContent(
      '8 000,00 MT',
    );
  });

  it('aumenta a quantidade e o total acompanha', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.click(screen.getByRole('button', { name: /Mais um Caixa/ }));

    expect(screen.getByRole('button', { name: /Confirmar venda/ })).toHaveTextContent(
      '16 000,00 MT',
    );
  });

  it('aplica o desconto ao total', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    // O campo está fechado até fazer falta: a maior parte das vendas não leva
    // desconto e o espaço faz falta às linhas do carrinho.
    await utilizador.click(screen.getByRole('button', { name: 'Aplicar desconto' }));
    await utilizador.type(screen.getByLabelText('Desconto (MT)'), '500');

    expect(screen.getByRole('button', { name: /Confirmar venda/ })).toHaveTextContent(
      '7 500,00 MT',
    );
  });

  it('em dinheiro, mostra o troco', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');

    const troco = screen.getByText('Troco').closest('div');
    expect(within(troco as HTMLElement).getByText('2 000,00 MT')).toBeInTheDocument();
  });

  it('em M-Pesa, o valor recebido desaparece', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.click(screen.getByRole('button', { name: 'M-Pesa' }));

    expect(screen.queryByLabelText('Valor recebido (MT)')).not.toBeInTheDocument();
  });

  it('não deixa confirmar sem dinheiro suficiente', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '100');

    expect(screen.getByRole('button', { name: /Confirmar venda/ })).toBeDisabled();
    expect(screen.getByText(/Faltam/)).toBeInTheDocument();
  });

  it('não deixa escolher um nível que nem cabe no stock', async () => {
    // Só há 150 unidades: uma caixa (200) não cabe.
    mostrar([{ ...CIGARROS, stockAtual: 150 }]);

    expect(await screen.findByRole('button', { name: /Caixa/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Unidade/ })).toBeEnabled();
  });

  it('não deixa escrever mais do que o stock dá, e diz quanto dá', async () => {
    const utilizador = userEvent.setup();
    // 250 unidades: a caixa (200) cabe, mas depois dela só sobram 50.
    mostrar([{ ...CIGARROS, stockAtual: 250 }]);

    await juntarUmaCaixa(utilizador);
    await utilizador.click(screen.getByRole('button', { name: /Unidade/ }));

    const quantidade = screen.getByRole('spinbutton', {
      name: /Quantidade de Unidade de Cigarros SM/,
    });
    // Selecionar e escrever por cima: limpar poria a quantidade a zero, e a
    // linha sairia do carrinho.
    await utilizador.tripleClick(quantidade);
    await utilizador.type(quantidade, '60');

    // O campo fica nos 50 que existem, e o ecrã explica porquê.
    expect(quantidade).toHaveValue(50);
    expect(await screen.findByText('Só dá para 50 unidades.')).toBeInTheDocument();
    // A venda continua a poder fechar: o carrinho nunca passou o stock.
    expect(screen.queryByText(/Stock insuficiente/)).not.toBeInTheDocument();
  });

  it('o nível sem stock fica desligado em vez de deixar vender a mais', async () => {
    const utilizador = userEvent.setup();
    // 200 unidades dão exactamente uma caixa, e mais nada.
    mostrar([{ ...CIGARROS, stockAtual: 200 }]);

    await juntarUmaCaixa(utilizador);

    // Os botões do cartão do catálogo, e não os do carrinho.
    const cartao = (await screen.findByRole('heading', { name: 'Cigarros SM' })).closest(
      'li',
    ) as HTMLElement;
    expect(within(cartao).getByRole('button', { name: /Caixa/ })).toBeDisabled();
    expect(within(cartao).getByRole('button', { name: /Unidade/ })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: `Mais um Caixa de ${CIGARROS.nome}` }),
    ).toBeDisabled();
  });

  it('regista a venda e mostra o recibo', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');
    await utilizador.click(screen.getByRole('button', { name: /Confirmar venda/ }));

    const recibo = await screen.findByRole('dialog');
    expect(within(recibo).getByText('Venda registada')).toBeInTheDocument();
    expect(within(recibo).getByText('Dinheiro')).toBeInTheDocument();
    expect(within(recibo).getByText('2 000,00 MT')).toBeInTheDocument();

    // O pedido levou o id gerado no cliente e o valor recebido.
    const [, opcoes] = pedir.mock.calls.find(([caminho]) => caminho === '/sales') as [
      string,
      { corpo: { id: string; valorRecebido: number; itens: unknown[] } },
    ];
    expect(opcoes.corpo.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(opcoes.corpo.valorRecebido).toBe(10000);
    expect(opcoes.corpo.itens).toEqual([
      { produtoId: 'cigarros', nivelId: 'caixa', quantidade: 1 },
    ]);
  });

  it('depois do recibo, o carrinho fica pronto para a venda seguinte', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);
    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');
    await utilizador.click(screen.getByRole('button', { name: /Confirmar venda/ }));

    await utilizador.click(await screen.findByRole('button', { name: 'Nova venda' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText(/Carrinho vazio/)).toBeInTheDocument();
  });

  it('sem ligação, guarda a venda na fila e dá o recibo à mesma', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    // O catálogo já carregou; a venda é que vai falhar por falta de rede.
    await juntarUmaCaixa(utilizador);
    pedir.mockRejectedValueOnce(new ErroDeRede());

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');
    await utilizador.click(screen.getByRole('button', { name: /Confirmar venda/ }));

    const recibo = await screen.findByRole('dialog');
    expect(within(recibo).getByText('Venda guardada')).toBeInTheDocument();
    expect(within(recibo).getByText(/É enviada assim que houver ligação/)).toBeInTheDocument();
    // O total e o troco saem na mesma, calculados no dispositivo.
    // (8 000,00 MT aparece na linha e no total; basta ver o total.)
    const total = within(recibo).getByText('Total').closest('div') as HTMLElement;
    expect(within(total).getByText('8 000,00 MT')).toBeInTheDocument();
    const troco = within(recibo).getByText('Troco').closest('div') as HTMLElement;
    expect(within(troco).getByText('2 000,00 MT')).toBeInTheDocument();

    // Foi para a fila com o mesmo id que o pedido levava.
    expect(juntarAFila).toHaveBeenCalledWith(
      'venda',
      expect.objectContaining({ valorRecebido: 10000 }),
    );
    expect(atualizarContagem).toHaveBeenCalled();
  });

  it('sem ligação, o carrinho fica limpo para a venda seguinte', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);
    pedir.mockRejectedValueOnce(new ErroDeRede());

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');
    await utilizador.click(screen.getByRole('button', { name: /Confirmar venda/ }));
    await utilizador.click(await screen.findByRole('button', { name: 'Nova venda' }));

    expect(screen.getByText(/Carrinho vazio/)).toBeInTheDocument();
  });

  it('mostra a forma dos cartões enquanto o catálogo não chega', async () => {
    mostrar();

    expect(screen.getByText('A carregar os produtos…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Cigarros SM' })).toBeInTheDocument();
    expect(screen.queryByText('A carregar os produtos…')).not.toBeInTheDocument();
  });

  it('deixa tentar outra vez quando o catálogo falha', async () => {
    const utilizador = userEvent.setup();
    let tentativas = 0;
    pedir.mockImplementation((caminho: string) => {
      if (caminho !== '/products') {
        throw new Error(`Caminho não simulado: ${caminho}`);
      }
      tentativas += 1;
      return tentativas === 1
        ? Promise.reject(new ErroDeRede())
        : Promise.resolve(catalogo([CIGARROS]));
    });
    montar();

    await utilizador.click(await screen.findByRole('button', { name: 'Tentar outra vez' }));

    expect(await screen.findByRole('heading', { name: 'Cigarros SM' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  describe('ao telemóvel', () => {
    it('não põe barra nenhuma com o carrinho vazio', async () => {
      ecraEstreito();
      mostrar();

      expect(await screen.findByRole('heading', { name: 'Cigarros SM' })).toBeInTheDocument();
      expect(screen.queryByText('Cobrar')).not.toBeInTheDocument();
    });

    /** A lista que rola, dentro da barra. */
    function linhasDaBarra() {
      return screen.getByRole('list', { name: 'O que o cliente leva' });
    }

    it('a barra diz o que o cliente leva, não só quanto custa', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);

      // O nome e a quantidade conferem-se em voz alta antes de se cobrar.
      expect(linhasDaBarra()).toHaveTextContent('Cigarros SM');
      expect(linhasDaBarra()).toHaveTextContent('1 caixa');

      const cobrar = screen.getByRole('button', { name: /Cobrar/ });
      expect(cobrar).toHaveTextContent('1 no carrinho');
      expect(cobrar).toHaveTextContent('8');

      // A venda está fora do ecrã até se pedir.
      expect(screen.queryByRole('button', { name: /Confirmar venda/ })).not.toBeInTheDocument();
    });

    it('conta cada linha com o nível no plural certo', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);
      await juntarUmaCaixa(utilizador);

      expect(linhasDaBarra()).toHaveTextContent('2 caixas');
      expect(screen.getByRole('button', { name: /Cobrar/ })).toHaveTextContent('2 no carrinho');
    });

    /*
     * A barra mostrava as três primeiras linhas e escondia o resto atrás de
     * "e mais 4 — toque para ver". Mas é a meio de juntar produtos que se
     * confere o que o cliente leva, e para isso era preciso abrir a folha,
     * conferir, e fechá-la outra vez para continuar a juntar.
     */
    it('mostra a venda toda, e não só as três primeiras linhas', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar(QUATRO_PRODUTOS);

      for (const produto of QUATRO_PRODUTOS) {
        const cartao = (await screen.findByRole('heading', { name: produto.nome })).closest(
          'li',
        ) as HTMLElement;
        await utilizador.click(within(cartao).getAllByRole('button')[0] as HTMLElement);
      }

      const linhas = linhasDaBarra();
      for (const produto of QUATRO_PRODUTOS) {
        expect(linhas).toHaveTextContent(produto.nome);
      }
      expect(within(linhas).getAllByRole('listitem')).toHaveLength(4);
      expect(screen.queryByText(/e mais/)).toBeNull();
    });

    /*
     * Enganar-se a juntar é o erro mais comum do balcão, e percebe-se logo a
     * seguir, a olhar para esta lista. Obrigar a abrir a venda, tirar, e
     * fechá-la outra vez para continuar a juntar é o caminho longo para ele.
     */
    it('tira-se um produto da barra, sem abrir a venda', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar(QUATRO_PRODUTOS);

      for (const produto of QUATRO_PRODUTOS.slice(0, 3)) {
        const cartao = (await screen.findByRole('heading', { name: produto.nome })).closest(
          'li',
        ) as HTMLElement;
        await utilizador.click(within(cartao).getAllByRole('button')[0] as HTMLElement);
      }

      const linhas = linhasDaBarra();
      expect(within(linhas).getAllByRole('listitem')).toHaveLength(3);

      await utilizador.click(
        within(linhas).getByRole('button', { name: 'Tirar Laurentina da venda' }),
      );

      expect(within(linhasDaBarra()).getAllByRole('listitem')).toHaveLength(2);
      expect(linhasDaBarra()).not.toHaveTextContent('Laurentina');
      // E a venda não se abriu por causa disso.
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('e tirar a última faz a barra desaparecer', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);

      await utilizador.click(
        within(linhasDaBarra()).getByRole('button', { name: 'Tirar Cigarros SM da venda' }),
      );

      expect(screen.queryByRole('button', { name: /Cobrar/ })).toBeNull();
    });

    /*
     * Arrastar para ver o resto, dentro de um botão, conta como um toque e
     * abria a folha a meio do gesto. Por isso a lista é irmã do botão, e não
     * parte dele.
     */
    it('e a lista não está dentro do botão, senão rolar abria a venda', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);

      const cobrar = screen.getByRole('button', { name: /Cobrar/ });
      expect(cobrar.contains(linhasDaBarra())).toBe(false);
    });

    it('o total e o Confirmar ficam fora da lista que rola', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);
      await utilizador.click(screen.getByRole('button', { name: /Cobrar/ }));

      const folha = screen.getByRole('dialog', { name: 'Venda' });
      const linhas = folha.querySelector('.venda__linhas');
      const confirmar = within(folha).getByRole('button', { name: /Confirmar venda/ });

      // Com o carrinho cheio é a lista que rola; o gesto que fecha a venda
      // tem de continuar onde estava.
      expect(linhas).toBeTruthy();
      expect(linhas!.contains(confirmar)).toBe(false);
      expect(folha.querySelector('.venda__fecho')!.contains(confirmar)).toBe(true);
    });

    it('abre a venda em folha a um toque da barra', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);
      await utilizador.click(screen.getByRole('button', { name: /Cobrar/ }));

      const folha = screen.getByRole('dialog', { name: 'Venda' });
      expect(within(folha).getByRole('button', { name: /Confirmar venda/ })).toBeInTheDocument();
      expect(within(folha).getByLabelText('Valor recebido (MT)')).toBeInTheDocument();
    });

    it('fecha a folha depois de a venda ficar registada', async () => {
      ecraEstreito();
      const utilizador = userEvent.setup();
      mostrar();
      await juntarUmaCaixa(utilizador);
      await utilizador.click(screen.getByRole('button', { name: /Cobrar/ }));

      const folha = screen.getByRole('dialog', { name: 'Venda' });
      await utilizador.type(within(folha).getByLabelText('Valor recebido (MT)'), '10000');
      await utilizador.click(within(folha).getByRole('button', { name: /Confirmar venda/ }));

      expect(await screen.findByText('Venda registada')).toBeInTheDocument();
      // A folha deu lugar ao recibo: a venda seguinte começa de novo.
      expect(screen.queryByRole('dialog', { name: 'Venda' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Cobrar/ })).not.toBeInTheDocument();
    });
  });

  it('diz o que falta em vez de deixar o botão apagado sem explicação', async () => {
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    const confirmar = screen.getByRole('button', { name: /Confirmar venda/ });
    expect(confirmar).toBeDisabled();
    expect(screen.getByText('Escreva o valor recebido para saber o troco.')).toBeInTheDocument();

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '5000');
    expect(screen.getByText('Faltam 3 000,00 MT.')).toBeInTheDocument();

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '0');
    expect(screen.getByRole('button', { name: /Confirmar venda/ })).toBeEnabled();
  });

  it('regista a venda mesmo onde não há crypto.randomUUID', async () => {
    // É o caso do telemóvel ao balcão: a app abre por http://192.168.x.x,
    // que não é contexto seguro. Antes, a venda morria em silêncio aqui.
    vi.stubGlobal('crypto', {
      getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto),
    });
    const utilizador = userEvent.setup();
    mostrar();
    await juntarUmaCaixa(utilizador);

    await utilizador.type(screen.getByLabelText('Valor recebido (MT)'), '10000');
    await utilizador.click(screen.getByRole('button', { name: /Confirmar venda/ }));

    expect(await screen.findByText('Venda registada')).toBeInTheDocument();
    const [, opcoes] = pedir.mock.calls.find(([caminho]) => caminho === '/sales') as [
      string,
      { corpo: { id: string } },
    ];
    expect(opcoes.corpo.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  /*
   * O tamanho por omissao sao 50, e a lista vem ordenada por nome: acima
   * disso, os produtos do fim do alfabeto desapareciam da grelha e so se
   * encontravam escrevendo o nome. Ninguem perceberia porque.
   */
  it('pede o catalogo todo, e nao os primeiros 50', async () => {
    mostrar();
    await screen.findByRole('heading', { name: 'Cigarros SM' });

    /*
     * Tem de ser TODAS as chamadas, e nao "alguma". O ecra ja pedia 200 para
     * o mapa de stock, por isso uma afirmacao de "alguma chamada leva 200"
     * passava com a grelha a pedir 50 na mesma -- foi o que aconteceu a
     * primeira versao deste teste.
     */
    const tamanhos = pedir.mock.calls
      .filter(([caminho]) => caminho === '/products')
      .map(([, opcoes]) => (opcoes as { parametros: { size: number } }).parametros.size);

    expect(tamanhos.length).toBeGreaterThan(0);
    expect(tamanhos.every((tamanho) => tamanho === 200)).toBe(true);
  });

  it('e quando nem assim cabem todos, diz quantos ficaram de fora', async () => {
    // Um corte silencioso e pior do que um corte anunciado: um produto que
    // nao aparece parece um produto que nao existe.
    pedir.mockImplementation((caminho: string) => {
      if (caminho === '/products') {
        return Promise.resolve({
          conteudo: [CIGARROS],
          pagina: 0,
          tamanho: 200,
          total: 212,
          totalPaginas: 2,
        });
      }
      throw new Error(`Caminho nao simulado: ${caminho}`);
    });

    const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={cache}>
        <EcraDePontoDeVenda />
      </QueryClientProvider>,
    );

    expect(await screen.findByText(/Há mais 211 produtos que não cabem aqui/)).toBeInTheDocument();
  });
});
