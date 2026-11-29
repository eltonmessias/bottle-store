import { describe, expect, it } from 'vitest';
import type { RelatorioCompleto } from '../../types/dominio';
import { construirPdf, margem, nomeDoFicheiro, variacao } from './pdfDoRelatorio';

/*
 * Estes testes constroem o PDF a sério — a biblioteca corre, as tabelas são
 * desenhadas — e depois perguntam-lhe o que lá ficou. Um teste que só
 * confirme que a função não rebentou deixa passar um relatório em branco, que
 * é exactamente a avaria que ninguém nota até ao fim do mês.
 */

const RELATORIO: RelatorioCompleto = {
  periodo: { de: '2026-11-01', ate: '2026-11-30', dias: 30 },
  totais: {
    vendas: 3,
    unidades: 30,
    linhas: 4,
    bruto: 2280,
    desconto: 100,
    liquido: 2180,
    custo: 1400,
    lucro: 780,
    ticketMedio: 726.67,
  },
  anterior: { de: '2026-10-02', ate: '2026-10-31', vendas: 2, liquido: 2000, lucro: 700 },
  canceladas: { vendas: 1, valor: 80 },
  produtos: [
    {
      produtoId: 'p1',
      nome: 'Laurentina Preta',
      unidadeBase: 'garrafa',
      categoriaNome: 'Cervejas',
      quantidade: 30,
      vendas: 3,
      receita: 2280,
      custo: 1400,
      lucro: 880,
      niveis: [
        { nome: 'Grade', quantidade: 1 },
        { nome: 'Unidade', quantidade: 6 },
      ],
    },
  ],
  porCategoria: [{ nome: 'Cervejas', produtos: 1, quantidade: 30, receita: 2280, lucro: 880 }],
  porHora: [
    { hora: 9, vendas: 2, liquido: 1940 },
    { hora: 19, vendas: 1, liquido: 240 },
  ],
  porPessoa: [
    { utilizadorId: 'u1', nome: 'Dono C', vendas: 2, liquido: 1940, desconto: 100 },
    { utilizadorId: 'u2', nome: 'Caixa C', vendas: 1, liquido: 240, desconto: 0 },
  ],
};

const VAZIO: RelatorioCompleto = {
  ...RELATORIO,
  totais: {
    vendas: 0,
    unidades: 0,
    linhas: 0,
    bruto: 0,
    desconto: 0,
    liquido: 0,
    custo: 0,
    lucro: 0,
    ticketMedio: 0,
  },
  anterior: { ...RELATORIO.anterior, vendas: 0, liquido: 0, lucro: 0 },
  canceladas: { vendas: 0, valor: 0 },
  produtos: [],
  porCategoria: [],
  porHora: [],
  porPessoa: [],
};

describe('variacao', () => {
  it('diz quanto subiu ou desceu', () => {
    expect(variacao(110, 100)).toBe('+10%');
    expect(variacao(90, 100)).toBe('−10%');
    expect(variacao(100, 100)).toBe('0%');
  });

  it('e não divide por zero quando não havia com que comparar', () => {
    // Um mês sem vendas antes não é "menos infinito por cento": é a loja a
    // começar. Dizer "novo" é a verdade; um número aqui era inventado.
    expect(variacao(500, 0)).toBe('novo');
    expect(variacao(0, 0)).toBe('—');
  });
});

describe('margem', () => {
  it('é a parte do que se vendeu que fica na loja', () => {
    expect(margem(780, 2180)).toBe('36%');
  });

  it('e num período sem vendas não é 0%, é desconhecida', () => {
    expect(margem(0, 0)).toBe('—');
  });
});

describe('nomeDoFicheiro', () => {
  it('leva as datas, para se ordenar sozinho numa pasta', () => {
    expect(nomeDoFicheiro(RELATORIO)).toBe('relatorio-2026-11-01_a_2026-11-30.pdf');
  });

  it('e um dia só não se escreve duas vezes', () => {
    const umDia = { ...RELATORIO, periodo: { de: '2026-11-15', ate: '2026-11-15', dias: 1 } };
    expect(nomeDoFicheiro(umDia)).toBe('relatorio-2026-11-15.pdf');
  });
});

describe('o PDF', () => {
  it('sai um ficheiro PDF a sério, com páginas', async () => {
    const pdf = await construirPdf(RELATORIO, 'Big Brother');

    expect(pdf.paginas()).toBeGreaterThanOrEqual(1);
    // Os primeiros bytes de um PDF dizem o que ele é. Sem isto, um
    // documento vazio ou corrompido passava à mesma.
    const inicio = String.fromCharCode(...pdf.bytes().slice(0, 5));
    expect(inicio).toBe('%PDF-');
  });

  it('leva o nome da loja e o período no cabeçalho', async () => {
    const pdf = await construirPdf(RELATORIO, 'Big Brother');
    const texto = pdf.texto();

    expect(texto).toContain('Big Brother');
    expect(texto).toContain('01/11/26');
    expect(texto).toContain('30/11/26');
  });

  it('leva as secções todas, cada uma com o seu título', async () => {
    const texto = (await construirPdf(RELATORIO, 'Big Brother')).texto();

    for (const titulo of [
      'Quanto se vendeu de cada produto',
      'Por categoria',
      'A que horas se vende',
      'Quem vendeu',
    ]) {
      expect(texto).toContain(titulo);
    }
  });

  it('leva cada produto com a quantidade e o valor', async () => {
    const texto = (await construirPdf(RELATORIO, 'Big Brother')).texto();

    expect(texto).toContain('Laurentina Preta');
    expect(texto).toContain('30 garrafas');
    // "1 grade e 6 unidades" e o que se reconhece da prateleira.
    expect(texto).toContain('1 grade');
    expect(texto).toContain('6 unidades');
  });

  it('e fecha com o total, que é a pergunta que o trouxe', async () => {
    const texto = (await construirPdf(RELATORIO, 'Big Brother')).texto();

    expect(texto).toContain('Total');
    expect(texto).toContain('2 280,00 MT');
  });

  /*
   * O separador de milhares desta aplicação é um espaço fino que não quebra
   * linha (U+202F). A fonte de série do PDF não o tem, e com ele lá dentro o
   * jsPDF não escreve a linha de todo: no primeiro PDF que saiu daqui, todos
   * os valores acima de 999 estavam em branco. O relatório parecia completo
   * e não tinha um único número grande.
   */
  it('escreve os valores acima de mil, que é onde a fonte desistia', async () => {
    const texto = (await construirPdf(RELATORIO, 'Big Brother')).texto();

    expect(texto).toContain('2 180,00 MT');
    expect(texto).toContain('1 940,00 MT');
  });

  it('diz quanto subiu face ao período anterior', async () => {
    // 2 180 contra 2 000 são mais 9%.
    expect((await construirPdf(RELATORIO, 'Big Brother')).texto()).toContain('+9%');
  });

  it('e explica que conta mercadoria que saiu, e não dinheiro recebido', async () => {
    // Sem esta nota, o relatório contradiz o do movimento sem dizer porquê, e
    // quem olha para os dois fica a achar que um deles está errado.
    const texto = (await construirPdf(RELATORIO, 'Big Brother')).texto();
    expect(texto).toContain('mercadoria que saiu');
  });

  it('um período sem vendas sai na mesma, e diz que não houve', async () => {
    // Em vez de uma folha com tabelas vazias, ou de a função rebentar a
    // dividir por zero.
    const pdf = await construirPdf(VAZIO, 'Big Brother');

    expect(pdf.paginas()).toBe(1);
    expect(pdf.texto()).toContain('Não se vendeu nada neste período');
  });
});
