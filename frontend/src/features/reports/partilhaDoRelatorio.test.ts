import { describe, expect, it, vi } from 'vitest';
import type { RelatorioCompleto } from '../../types/dominio';
import {
  partilharRelatorio,
  resumoEmTexto,
  type Aparelho,
  type ComoCorreu,
} from './partilhaDoRelatorio';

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
  produtos: Array.from({ length: 7 }, (_, indice) => ({
    produtoId: `p${indice}`,
    nome: `Produto ${indice + 1}`,
    unidadeBase: 'garrafa',
    categoriaNome: 'Cervejas',
    quantidade: 70 - indice * 10,
    vendas: 1,
    receita: 700 - indice * 100,
    custo: 300,
    lucro: 400 - indice * 100,
    niveis: [{ nome: 'Garrafa', quantidade: 70 - indice * 10 }],
  })),
  porCategoria: [{ nome: 'Cervejas', produtos: 7, quantidade: 280, receita: 2280, lucro: 880 }],
  porHora: [{ hora: 9, vendas: 3, liquido: 2180 }],
  porPessoa: [{ utilizadorId: 'u1', nome: 'Dono C', vendas: 3, liquido: 2180, desconto: 100 }],
};

const VAZIO: RelatorioCompleto = {
  ...RELATORIO,
  totais: { ...RELATORIO.totais, vendas: 0, liquido: 0, lucro: 0, desconto: 0, ticketMedio: 0 },
  canceladas: { vendas: 0, valor: 0 },
  produtos: [],
};

/** Um aparelho de mentira, para se poder fingir telemóvel e computador. */
function aparelho(parcial: Partial<Aparelho> = {}): Aparelho {
  return {
    podePartilharFicheiros: () => false,
    partilhar: vi.fn().mockResolvedValue(undefined),
    podePartilharTexto: false,
    ...parcial,
  };
}

function cancelamento(): Error {
  const erro = new Error('Share canceled');
  erro.name = 'AbortError';
  return erro;
}

describe('resumoEmTexto', () => {
  it('abre com a loja e o período', () => {
    const texto = resumoEmTexto(RELATORIO, 'Big Brother');
    expect(texto.split('\n')[0]).toBe('*Big Brother* — 01/11/26 a 30/11/26');
  });

  it('leva os números que respondem à pergunta de quem recebe', () => {
    const texto = resumoEmTexto(RELATORIO, 'Big Brother');

    // O separador de milhares e um espaco fino (U+202F), nao um espaco
    // normal -- escrever o normal aqui fazia o teste falhar por nada.
    expect(texto).toContain(`Vendido: *2 180,00 MT*`);
    expect(texto).toContain('+9%');
    expect(texto).toContain('margem de 36%');
    expect(texto).toContain('Vendas: 3, a 726,67 MT cada');
  });

  it('diz o que foi cancelado, com o stock reposto', () => {
    expect(resumoEmTexto(RELATORIO, 'Big Brother')).toContain('Canceladas: 1 (80,00 MT)');
  });

  it('e cala o desconto e os cancelamentos quando não os houve', () => {
    // Uma linha a dizer "desconto: 0,00 MT" é ruído numa mensagem que se lê
    // na lista de conversas.
    const texto = resumoEmTexto(VAZIO, 'Big Brother');
    expect(texto).not.toContain('Desconto');
    expect(texto).not.toContain('Canceladas');
  });

  it('corta a lista de produtos, mas diz quantos ficaram de fora', () => {
    // Sem o número, quem lê fica a achar que foram só cinco.
    const texto = resumoEmTexto(RELATORIO, 'Big Brother');

    expect(texto).toContain('• Produto 1 — 70 garrafas, 700,00 MT');
    expect(texto).toContain('• Produto 5');
    expect(texto).not.toContain('• Produto 6 —');
    expect(texto).toContain('e mais 2 produtos, no PDF');
  });

  it('e num período sem vendas diz isso, em vez de uma lista vazia', () => {
    expect(resumoEmTexto(VAZIO, 'Big Brother')).toContain('Não se vendeu nada neste período');
  });
});

describe('partilharRelatorio', () => {
  it('no telemóvel manda o PDF em anexo, com o resumo no corpo', async () => {
    const partilhar = vi.fn().mockResolvedValue(undefined);
    const como = await partilharRelatorio(
      RELATORIO,
      'Big Brother',
      aparelho({ podePartilharFicheiros: () => true, podePartilharTexto: true, partilhar }),
    );

    expect(como).toEqual<ComoCorreu>({ tipo: 'partilhado', comPdf: true });

    const dados = partilhar.mock.calls[0]?.[0] as ShareData;
    expect(dados.files?.[0]?.name).toBe('relatorio-2026-11-01_a_2026-11-30.pdf');
    expect(dados.files?.[0]?.type).toBe('application/pdf');
    // O corpo vai na mesma: quem recebe lê-o sem abrir o anexo.
    expect(dados.text).toContain('Vendido');
  });

  it('num aparelho que não anexa ficheiros, manda o resumo', async () => {
    const partilhar = vi.fn().mockResolvedValue(undefined);
    const como = await partilharRelatorio(
      RELATORIO,
      'Big Brother',
      aparelho({ podePartilharTexto: true, partilhar }),
    );

    expect(como).toEqual<ComoCorreu>({ tipo: 'partilhado', comPdf: false });
    const dados = partilhar.mock.calls[0]?.[0] as ShareData | undefined;
    expect(dados?.files).toBeUndefined();
    expect(dados?.text).toContain('Vendido');
  });

  /*
   * Alguns aparelhos dizem que aceitam ficheiros e depois recusam este.
   * Desistir aí deixaria o dono sem nada; mandar o resumo é pior do que o
   * PDF e muito melhor do que um erro.
   */
  it('se o anexo for recusado a meio, manda o resumo na mesma', async () => {
    const partilhar = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValueOnce(undefined);

    const como = await partilharRelatorio(
      RELATORIO,
      'Big Brother',
      aparelho({ podePartilharFicheiros: () => true, podePartilharTexto: true, partilhar }),
    );

    expect(como).toEqual<ComoCorreu>({ tipo: 'partilhado', comPdf: false });
    expect(partilhar).toHaveBeenCalledTimes(2);
  });

  /*
   * Quem abre a folha de partilha e a fecha fe-lo de propósito. Insistir com
   * o resumo a seguir seria mandar a mensagem que a pessoa acabou de decidir
   * não mandar.
   */
  it('cancelar não é falhar, e não tenta mais nada', async () => {
    const partilhar = vi.fn().mockRejectedValue(cancelamento());
    const como = await partilharRelatorio(
      RELATORIO,
      'Big Brother',
      aparelho({ podePartilharFicheiros: () => true, podePartilharTexto: true, partilhar }),
    );

    expect(como).toEqual<ComoCorreu>({ tipo: 'cancelado' });
    expect(partilhar).toHaveBeenCalledTimes(1);
  });

  it('no computador, onde não há folha de partilha, copia o resumo', async () => {
    const copiar = vi.fn().mockResolvedValue(undefined);
    const como = await partilharRelatorio(RELATORIO, 'Big Brother', aparelho({ copiar }));

    expect(como).toEqual<ComoCorreu>({ tipo: 'copiado' });
    expect(copiar.mock.calls[0]?.[0]).toContain('*Big Brother*');
  });

  it('e num browser que não sabe fazer nem uma coisa nem outra, di-lo', async () => {
    // Em vez de parecer que funcionou.
    expect(await partilharRelatorio(RELATORIO, 'Big Brother', aparelho())).toEqual<ComoCorreu>({
      tipo: 'semSaida',
    });
  });
});
