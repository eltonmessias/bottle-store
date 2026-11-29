import type { RelatorioCompleto } from '../../types/dominio';
import { formatarData } from '../../lib/datas';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { plural } from '../../lib/niveis';
import { construirPdf, margem, nomeDoFicheiro, variacao } from './pdfDoRelatorio';

/**
 * Mandar o relatório a alguém — o WhatsApp, quase sempre.
 *
 * Não há botão do WhatsApp aqui dentro, e é de propósito. Quem sabe que
 * aplicações o telemóvel tem é o telemóvel: a folha de partilha do sistema
 * mostra o WhatsApp, o email, o Drive e o que mais lá estiver, e continua a
 * mostrar o que o dono instalar amanhã. Um botão só do WhatsApp seria menos,
 * e deixava de fora quem manda o relatório ao contabilista por email.
 */

/** Quantos produtos cabem no resumo antes de ele deixar de se ler num telemóvel. */
const PRODUTOS_NO_RESUMO = 5;

function periodoEmPalavras(relatorio: RelatorioCompleto): string {
  const { de, ate } = relatorio.periodo;
  return de === ate ? formatarData(de) : `${formatarData(de)} a ${formatarData(ate)}`;
}

/**
 * O relatório em poucas linhas, para ir no corpo da mensagem.
 *
 * Vai sempre, mesmo quando o PDF vai anexado: quem recebe lê a mensagem na
 * lista de conversas sem abrir anexo nenhum, e muitas vezes é tudo o que
 * precisa de saber.
 */
export function resumoEmTexto(relatorio: RelatorioCompleto, nomeDaLoja: string): string {
  const { totais, anterior, canceladas } = relatorio;

  const linhas = [
    `*${nomeDaLoja}* — ${periodoEmPalavras(relatorio)}`,
    '',
    `Vendido: *${formatMT(totais.liquido)}* (${variacao(totais.liquido, anterior.liquido)} face ao período anterior)`,
    `Lucro: ${formatMT(totais.lucro)} — margem de ${margem(totais.lucro, totais.liquido)}`,
    `Vendas: ${totais.vendas}, a ${formatMT(totais.ticketMedio)} cada`,
  ];

  if (totais.desconto > 0) {
    linhas.push(`Desconto dado: ${formatMT(totais.desconto)}`);
  }
  if (canceladas.vendas > 0) {
    linhas.push(
      `Canceladas: ${canceladas.vendas} (${formatMT(canceladas.valor)}), com o stock reposto`,
    );
  }

  if (relatorio.produtos.length > 0) {
    linhas.push('', 'O que mais saiu:');
    for (const produto of relatorio.produtos.slice(0, PRODUTOS_NO_RESUMO)) {
      linhas.push(
        `• ${produto.nome} — ${formatarQuantidade(produto.quantidade)} ` +
          `${plural(produto.unidadeBase, produto.quantidade)}, ${formatMT(produto.receita)}`,
      );
    }
    const resto = relatorio.produtos.length - PRODUTOS_NO_RESUMO;
    if (resto > 0) {
      // O número importa: sem ele, quem lê fica a achar que foram só cinco.
      linhas.push(`• e mais ${resto} ${resto === 1 ? 'produto' : 'produtos'}, no PDF`);
    }
  } else {
    linhas.push('', 'Não se vendeu nada neste período.');
  }

  return linhas.join('\n');
}

/** Como a partilha acabou, para o ecrã saber o que dizer. */
export type ComoCorreu =
  | { tipo: 'partilhado'; comPdf: boolean }
  | { tipo: 'cancelado' }
  | { tipo: 'copiado' }
  | { tipo: 'semSaida' };

/**
 * O que o aparelho sabe fazer. Isolado num tipo para os testes poderem
 * fingir um telemóvel, um computador e um browser antigo sem mexer no
 * `navigator` de verdade.
 */
export interface Aparelho {
  podePartilharFicheiros: (ficheiros: File[]) => boolean;
  partilhar: (dados: ShareData) => Promise<void>;
  podePartilharTexto: boolean;
  copiar?: (texto: string) => Promise<void>;
}

export function aparelhoDeste(navegador: Navigator = navigator): Aparelho {
  return {
    podePartilharFicheiros: (ficheiros) =>
      typeof navegador.canShare === 'function' && navegador.canShare({ files: ficheiros }),
    partilhar: (dados) => navegador.share(dados),
    podePartilharTexto: typeof navegador.share === 'function',
    copiar: navegador.clipboard ? (texto) => navegador.clipboard.writeText(texto) : undefined,
  };
}

/**
 * Manda o relatório pela folha de partilha do sistema.
 *
 * Três caminhos, por esta ordem:
 *
 *   1. O PDF em anexo, com o resumo no corpo. É o que acontece no telemóvel,
 *      e é o que serve: o contabilista recebe o documento.
 *   2. Só o resumo, quando o aparelho partilha mas não aceita ficheiros.
 *   3. Copiar para a área de transferência, no computador, onde não há folha
 *      de partilha nenhuma. Colar no WhatsApp Web fica a um Ctrl+V.
 *
 * Cancelar não é falhar. Quem abre a folha e fecha-a fê-lo de propósito, e um
 * aviso vermelho a seguir é a aplicação a ralhar com quem mudou de ideias.
 */
export async function partilharRelatorio(
  relatorio: RelatorioCompleto,
  nomeDaLoja: string,
  aparelho: Aparelho = aparelhoDeste(),
): Promise<ComoCorreu> {
  const texto = resumoEmTexto(relatorio, nomeDaLoja);
  const titulo = `Relatório de ${periodoEmPalavras(relatorio)}`;

  const pdf = await construirPdf(relatorio, nomeDaLoja);
  const ficheiro = new File([pdf.bytes() as BlobPart], nomeDoFicheiro(relatorio), {
    type: 'application/pdf',
  });

  if (aparelho.podePartilharFicheiros([ficheiro])) {
    try {
      await aparelho.partilhar({ files: [ficheiro], title: titulo, text: texto });
      return { tipo: 'partilhado', comPdf: true };
    } catch (erro) {
      if (foiCancelado(erro)) {
        return { tipo: 'cancelado' };
      }
      // Alguns aparelhos dizem que aceitam ficheiros e depois recusam este.
      // Em vez de desistir, manda-se o resumo, que é melhor do que nada.
    }
  }

  if (aparelho.podePartilharTexto) {
    try {
      await aparelho.partilhar({ title: titulo, text: texto });
      return { tipo: 'partilhado', comPdf: false };
    } catch (erro) {
      if (foiCancelado(erro)) {
        return { tipo: 'cancelado' };
      }
    }
  }

  if (aparelho.copiar) {
    await aparelho.copiar(texto);
    return { tipo: 'copiado' };
  }

  return { tipo: 'semSaida' };
}

/** O utilizador fechou a folha de partilha. Não é avaria nenhuma. */
function foiCancelado(erro: unknown): boolean {
  return erro instanceof Error && erro.name === 'AbortError';
}
