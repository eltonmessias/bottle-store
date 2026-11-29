import type { RelatorioCompleto } from '../../types/dominio';
import { formatarData } from '../../lib/datas';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { plural } from '../../lib/niveis';

/**
 * O relatório do período, em PDF.
 *
 * A biblioteca é carregada aqui dentro, com `import()`, e não no topo do
 * ficheiro. São cerca de 300 KB que ninguém precisa de descarregar para
 * registar uma venda — e quem está ao balcão abre a aplicação dezenas de
 * vezes por dia e tira um relatório uma vez por mês. Só entra no telemóvel
 * no primeiro toque no botão.
 */

/** Tudo em milímetros, que é a unidade do documento. */
const MARGEM = 14;
const LARGURA_A4 = 210;

const CINZA_ESCURO: [number, number, number] = [29, 41, 57];
const CINZA_MEDIO: [number, number, number] = [71, 84, 103];
const CINZA_CLARO: [number, number, number] = [152, 162, 179];
const RISCO: [number, number, number] = [228, 231, 236];

/**
 * O texto como a fonte do PDF o sabe escrever.
 *
 * O separador de milhares desta aplicacao e um espaco fino que nao quebra
 * linha (U+202F) -- certo no ecra, e inexistente no WinAnsi, que e a tabela
 * das fontes de serie do PDF. Com ele la dentro, o jsPDF nao escreve a linha
 * de todo: no primeiro PDF que fiz, TODOS os valores acima de 999 estavam em
 * branco. Um relatorio sem os numeros grandes e pior do que nenhum, porque
 * parece completo.
 *
 * A troca e por um espaco normal, que no papel se le exactamente igual.
 */
function paraPdf(texto: string): string {
  return texto.replace(/[  ]/g, ' ');
}

/** O dinheiro, escrito como o PDF o consegue escrever. */
function mt(valor: number): string {
  return paraPdf(formatMT(valor));
}

/** Uma quantidade, idem. */
function qtd(valor: number): string {
  return paraPdf(formatarQuantidade(valor));
}

function periodoEmPalavras(relatorio: RelatorioCompleto): string {
  const { de, ate } = relatorio.periodo;
  return de === ate ? formatarData(de) : `${formatarData(de)} a ${formatarData(ate)}`;
}

/** "+12%", "−8%", ou "—" quando não havia com que comparar. */
export function variacao(agora: number, antes: number): string {
  if (antes === 0) {
    return agora === 0 ? '—' : 'novo';
  }
  const por = Math.round(((agora - antes) / antes) * 100);
  return `${por > 0 ? '+' : por < 0 ? '−' : ''}${Math.abs(por)}%`;
}

/** A margem em percentagem do que se vendeu. */
export function margem(lucro: number, liquido: number): string {
  return liquido === 0 ? '—' : `${Math.round((lucro / liquido) * 100)}%`;
}

/** "1 grade e 6 unidades", como se diz na loja. */
function niveisEmPalavras(niveis: { nome: string; quantidade: number }[]): string {
  if (niveis.length === 0) {
    return '—';
  }
  return niveis
    .map((n) => `${qtd(n.quantidade)} ${plural(n.nome, n.quantidade).toLowerCase()}`)
    .join(' · ');
}

/** O nome do ficheiro: ordena-se sozinho numa pasta. */
export function nomeDoFicheiro(relatorio: RelatorioCompleto): string {
  const { de, ate } = relatorio.periodo;
  return de === ate ? `relatorio-${de}.pdf` : `relatorio-${de}_a_${ate}.pdf`;
}

/**
 * Monta o documento e devolve-o, sem o gravar.
 *
 * Separado do descarregar de proposito: e o que permite a um teste olhar
 * para o PDF -- quantas paginas tem, se os numeros la estao -- em vez de so
 * confirmar que a funcao nao rebentou.
 */
export async function construirPdf(
  relatorio: RelatorioCompleto,
  nomeDaLoja: string,
): Promise<{
  guardar: () => void;
  texto: () => string;
  paginas: () => number;
  bytes: () => Uint8Array;
}> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const { totais, anterior, canceladas } = relatorio;

  /* ------------------------------------------------------------ cabeçalho */

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...CINZA_ESCURO);
  doc.text(nomeDaLoja, MARGEM, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...CINZA_MEDIO);
  doc.text(`Relatório de ${periodoEmPalavras(relatorio)}`, MARGEM, 26);

  doc.setFontSize(8);
  doc.setTextColor(...CINZA_CLARO);
  doc.text(
    `${relatorio.periodo.dias} ${relatorio.periodo.dias === 1 ? 'dia' : 'dias'}`,
    LARGURA_A4 - MARGEM,
    20,
    { align: 'right' },
  );
  doc.text(`Tirado a ${formatarData(new Date())}`, LARGURA_A4 - MARGEM, 26, { align: 'right' });

  doc.setDrawColor(...RISCO);
  doc.setLineWidth(0.3);
  doc.line(MARGEM, 30, LARGURA_A4 - MARGEM, 30);

  /* --------------------------------------------------------- os números */

  /*
   * Quatro quadrados, não uma tabela. É a primeira coisa que se lê e tem de
   * se ler de longe, sem procurar a linha certa.
   */
  const CAIXAS: { titulo: string; valor: string; nota: string }[] = [
    {
      titulo: 'VENDIDO',
      valor: mt(totais.liquido),
      nota: `${variacao(totais.liquido, anterior.liquido)} face ao período anterior`,
    },
    {
      titulo: 'LUCRO',
      valor: mt(totais.lucro),
      nota: `margem de ${margem(totais.lucro, totais.liquido)}`,
    },
    {
      titulo: 'VENDAS',
      valor: String(totais.vendas),
      nota: `${mt(totais.ticketMedio)} por venda`,
    },
    {
      titulo: 'DESCONTO',
      valor: mt(totais.desconto),
      nota:
        canceladas.vendas > 0 ? `${canceladas.vendas} venda(s) cancelada(s)` : 'sem cancelamentos',
    },
  ];

  const largura = (LARGURA_A4 - MARGEM * 2 - 3 * 4) / 4;
  CAIXAS.forEach((caixa, indice) => {
    const x = MARGEM + indice * (largura + 4);
    doc.setFillColor(248, 249, 252);
    doc.roundedRect(x, 36, largura, 22, 1.5, 1.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...CINZA_CLARO);
    doc.text(caixa.titulo, x + 3, 42);

    doc.setFontSize(12);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text(caixa.valor, x + 3, 49);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...CINZA_MEDIO);
    doc.text(doc.splitTextToSize(caixa.nota, largura - 6)[0] ?? '', x + 3, 54);
  });

  let y = 66;

  /** Um título de secção, sempre com a mesma cara. */
  function seccao(titulo: string, legenda?: string): void {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text(titulo, MARGEM, y);
    if (legenda) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...CINZA_CLARO);
      doc.text(legenda, MARGEM, y + 4);
    }
    y += legenda ? 8 : 4;
  }

  /*
   * A mesma tabela em todo o documento. Um relatório com cinco tabelas
   * diferentes lê-se cinco vezes, porque de cada vez é preciso descobrir
   * onde está o quê.
   */
  function tabela(
    cabeca: string[],
    linhas: (string | number)[][],
    rodape?: (string | number)[],
    alinharADireita = 1,
  ): void {
    // A limpeza repete-se aqui de proposito. Os ajudantes `mt` e `qtd` ja a
    // fazem, mas basta alguem acrescentar uma coluna com um numero cru para
    // a linha inteira voltar a desaparecer do papel -- e isso nao se ve a
    // olhar para o codigo, ve-se a abrir o PDF.
    const limpo = (celulas: (string | number)[]) =>
      celulas.map((c) => (typeof c === 'string' ? paraPdf(c) : c));

    autoTable(doc, {
      startY: y,
      head: [cabeca.map(paraPdf)],
      body: linhas.map(limpo),
      foot: rodape ? [limpo(rodape)] : undefined,
      margin: { left: MARGEM, right: MARGEM },
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
        textColor: CINZA_ESCURO,
      },
      headStyles: {
        fontStyle: 'bold',
        fontSize: 7,
        textColor: CINZA_MEDIO,
        lineWidth: { bottom: 0.3 },
        lineColor: RISCO,
      },
      footStyles: {
        fontStyle: 'bold',
        fontSize: 8,
        textColor: CINZA_ESCURO,
        lineWidth: { top: 0.3 },
        lineColor: RISCO,
      },
      alternateRowStyles: { fillColor: [252, 252, 253] },
      columnStyles: Object.fromEntries(
        cabeca.map((_, indice) => [
          indice,
          indice >= alinharADireita ? { halign: 'right' as const } : {},
        ]),
      ),
      didDrawPage: (dados) => {
        // O rodapé é desenhado por página, não no fim: numa folha só, um
        // número de página no fim do conteúdo fica a meio do papel.
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...CINZA_CLARO);
        doc.text(
          `${nomeDaLoja} · ${periodoEmPalavras(relatorio)}`,
          MARGEM,
          doc.internal.pageSize.getHeight() - 8,
        );
        doc.text(
          `Página ${dados.pageNumber}`,
          LARGURA_A4 - MARGEM,
          doc.internal.pageSize.getHeight() - 8,
          { align: 'right' },
        );
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  /** Começa página nova se o que vem a seguir não cabe no que resta. */
  function cabeAinda(precisa: number): void {
    if (y + precisa > doc.internal.pageSize.getHeight() - 20) {
      doc.addPage();
      y = 20;
    }
  }

  /* ----------------------------------------------------------- produtos */

  seccao(
    'Quanto se vendeu de cada produto',
    'A receita é a soma das linhas, antes do desconto da venda.',
  );
  if (relatorio.produtos.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...CINZA_MEDIO);
    doc.text('Não se vendeu nada neste período.', MARGEM, y + 2);
    y += 12;
  } else {
    tabela(
      ['Produto', 'Como saiu', 'Quantidade', 'Vendas', 'Receita', 'Lucro'],
      relatorio.produtos.map((p) => [
        p.nome,
        niveisEmPalavras(p.niveis),
        `${qtd(p.quantidade)} ${plural(p.unidadeBase, p.quantidade)}`,
        p.vendas,
        mt(p.receita),
        mt(p.lucro),
      ]),
      [
        'Total',
        '',
        `${qtd(totais.unidades)} un. base`,
        totais.vendas,
        mt(totais.bruto),
        mt(totais.bruto - totais.custo),
      ],
      2,
    );
  }

  /* --------------------------------------------------------- categorias */

  if (relatorio.porCategoria.length > 0) {
    cabeAinda(40);
    seccao('Por categoria');
    tabela(
      ['Categoria', 'Produtos', 'Receita', 'Lucro', 'Peso'],
      relatorio.porCategoria.map((c) => [
        c.nome,
        c.produtos,
        mt(c.receita),
        mt(c.lucro),
        totais.bruto === 0 ? '—' : `${Math.round((c.receita / totais.bruto) * 100)}%`,
      ]),
    );
  }

  /* -------------------------------------------------------------- horas */

  if (relatorio.porHora.length > 0) {
    cabeAinda(40);
    seccao('A que horas se vende', 'Hora da loja, no fuso de Maputo.');
    tabela(
      ['Hora', 'Vendas', 'Vendido'],
      relatorio.porHora.map((h) => [
        `${String(h.hora).padStart(2, '0')}:00`,
        h.vendas,
        mt(h.liquido),
      ]),
    );
  }

  /* ------------------------------------------------------------ pessoas */

  if (relatorio.porPessoa.length > 0) {
    cabeAinda(40);
    seccao('Quem vendeu');
    tabela(
      ['Pessoa', 'Vendas', 'Vendido', 'Desconto dado'],
      relatorio.porPessoa.map((p) => [p.nome, p.vendas, mt(p.liquido), mt(p.desconto)]),
    );
  }

  /* --------------------------------------------------- nota de rodapé */

  cabeAinda(24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...CINZA_CLARO);
  doc.text(
    doc.splitTextToSize(
      'Este relatório conta mercadoria que saiu da loja: todas as vendas concluídas, fiado ' +
        'incluído, no dia em que saíram. Não é o mesmo que dinheiro recebido — uma venda ' +
        'fiada só entra na caixa quando o cliente paga. As vendas canceladas ficam de fora, ' +
        'e o stock delas foi reposto.',
      LARGURA_A4 - MARGEM * 2,
    ),
    MARGEM,
    y,
  );

  doc.setProperties({
    title: `Relatório de ${periodoEmPalavras(relatorio)} — ${nomeDaLoja}`,
    creator: nomeDaLoja,
  });

  return {
    guardar: () => doc.save(nomeDoFicheiro(relatorio)),
    // O texto de todas as paginas, como o jsPDF o guardou. Serve para um
    // teste poder perguntar "o total esta la?" sem abrir um leitor de PDF.
    texto: () =>
      (doc as unknown as { internal: { pages: string[][] } }).internal.pages.flat().join('\n'),
    paginas: () => doc.getNumberOfPages(),
    /** Os bytes do documento, para quem o queira gravar ou olhar. */
    bytes: () => new Uint8Array(doc.output('arraybuffer')),
  };
}

export async function descarregarRelatorioEmPdf(
  relatorio: RelatorioCompleto,
  nomeDaLoja: string,
): Promise<void> {
  (await construirPdf(relatorio, nomeDaLoja)).guardar();
}
