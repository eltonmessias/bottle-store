import { useEffect, useMemo, useRef, useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { IconeFechar } from '../../components/Icone';
import { Modal } from '../../components/Modal';
import { ErroDaApiError, ErroDeRede, mensagemDoErro } from '../../lib/api';
import { formatMT, formatarQuantidade } from '../../lib/moeda';
import { plural } from '../../lib/niveis';
import { useEcraEstreito } from '../../lib/useEcraEstreito';
import { juntarAFila } from '../../sync/outbox';
import { useSincronizacao } from '../../sync/useSincronizacao';
import type { Venda } from '../../types/dominio';
import { useProdutos } from '../products/useProdutos';
import { totalDaLinha } from './calculos';
import { Carrinho } from './Carrinho';
import { FechoDaVenda } from './PainelDePagamento';
import { ProcuraDeProdutos } from './ProcuraDeProdutos';
import { Recibo } from './Recibo';
import { chaveDaLinha, useCarrinho } from './useCarrinho';
import { novoIdDeVenda, useRegistarVenda } from './useRegistarVenda';
import { vendaLocal } from './vendaLocal';

/**
 * A barra mostra a venda toda, e rola.
 *
 * Mostrava as três primeiras linhas e escondia o resto atrás de "e mais 4 —
 * toque para ver". Mas é a meio de juntar produtos que se confere o que o
 * cliente leva, e para isso era preciso abrir a folha, conferir, e fechá-la
 * outra vez para continuar a juntar.
 *
 * A altura é limitada na folha de estilo (`.balcao__barra-linhas`): sem
 * limite, uma venda de dez linhas comia o catálogo que se está a usar para a
 * fazer.
 */

/**
 * O balcão: procurar produto, escolher nível, carrinho, desconto, pagamento,
 * troco e recibo.
 *
 * O stock mostrado vem do catálogo e serve para avisar já; quem decide se a
 * venda passa é sempre o backend.
 *
 * Num ecrã largo a venda é uma coluna sempre à vista. Num telemóvel não cabe:
 * fica uma barra fixa em baixo, com o total, que abre a venda em folha. Era
 * aqui que o balcão perdia tempo — a venda ficava debaixo da grelha de
 * produtos e era preciso percorrer o catálogo todo para cobrar.
 */
export function EcraDePontoDeVenda() {
  const [procura, setProcura] = useState('');
  const [vendaFeita, setVendaFeita] = useState<Venda | null>(null);
  // A venda ficou neste dispositivo, à espera de ligação.
  const [porEnviar, setPorEnviar] = useState(false);
  const [erroLocal, setErroLocal] = useState<unknown>(null);
  const [folhaAberta, setFolhaAberta] = useState(false);
  const { atualizarContagem } = useSincronizacao();
  const estreito = useEcraEstreito();

  // Catálogo completo (sem filtro) para saber o stock de tudo o que está no
  // carrinho, mesmo depois de a procura mudar.
  const { data: catalogo } = useProdutos({ tamanho: 200 });

  const stockPorProduto = useMemo(() => {
    const stock = new Map<string, number>();
    for (const produto of catalogo?.conteudo ?? []) {
      stock.set(produto.id, produto.stockAtual);
    }
    return stock;
  }, [catalogo]);

  const carrinho = useCarrinho(stockPorProduto);

  /*
   * Juntar um produto rola a barra até ele.
   *
   * Sem isto, a partir da quarta linha o que se acabou de juntar nascia fora
   * de vista — e o balcão ficava a juntar às cegas, que é precisamente o que
   * esta barra existe para evitar.
   */
  const listaDaBarra = useRef<HTMLUListElement>(null);
  const [listaRola, setListaRola] = useState(false);
  const quantasLinhas = carrinho.linhas.length;
  const linhasAntes = useRef(0);
  useEffect(() => {
    const lista = listaDaBarra.current;
    if (!lista) {
      linhasAntes.current = quantasLinhas;
      return;
    }
    /*
     * Só se rola quando a venda CRESCE. A tirar uma linha do meio, saltar
     * para o fim desorienta: o que se quer ver é o sítio de onde ela saiu,
     * para confirmar que saiu a certa.
     */
    if (quantasLinhas > linhasAntes.current) {
      lista.scrollTop = lista.scrollHeight;
    }
    linhasAntes.current = quantasLinhas;

    /*
     * E diz-se se ficou alguma coisa escondida, para a primeira linha
     * desvanecer e se perceber que há mais.
     *
     * Com folga: três linhas quase cabem, e sobravam três pixéis que
     * chegavam para ligar isto e esbater uma linha que está toda à vista.
     * Abaixo de um quarto de linha não há nada escondido que valha dizer,
     * nem sequer se consegue rolar.
     */
    const SOBRA_QUE_CONTA = 12;
    setListaRola(lista.scrollHeight > lista.clientHeight + SOBRA_QUE_CONTA);
  }, [quantasLinhas]);
  const registar = useRegistarVenda();

  /*
   * Tudo dentro do try, de propósito. O que ficava de fora — montar o pedido,
   * gerar o id — podia rebentar sem nada aparecer no ecrã, e ao balcão isso
   * lê-se como "carreguei e não aconteceu nada".
   */
  async function confirmar() {
    setErroLocal(null);

    try {
      const pedido = carrinho.paraPedido(novoIdDeVenda());
      const linhas = carrinho.linhas;
      const totais = {
        subtotal: carrinho.subtotal,
        total: carrinho.total,
        troco: carrinho.troco,
      };

      try {
        const venda = await registar.mutateAsync(pedido);
        setVendaFeita(venda);
        setPorEnviar(false);
      } catch (erro) {
        // Sem ligação, a venda não se perde: fica na fila com o id que já tem
        // e o cliente leva o recibo à mesma.
        if (!(erro instanceof ErroDeRede)) {
          setErroLocal(erro);
          return;
        }
        await juntarAFila('venda', pedido);
        await atualizarContagem();
        setVendaFeita(vendaLocal(pedido, linhas, totais));
        setPorEnviar(true);
      }

      carrinho.limpar();
      setProcura('');
      setFolhaAberta(false);
    } catch (erro) {
      setErroLocal(erro);
    }
  }

  const erro = erroLocal ?? (registar.error instanceof ErroDeRede ? null : registar.error);
  const stockInsuficienteNoServidor = erro instanceof ErroDaApiError && erro.eStockInsuficiente;

  /*
   * As linhas rolam; o total e o Confirmar não. Com oito linhas no carrinho
   * uma lista que empurra o botão para fora do ecrã obriga a procurá-lo com a
   * fila à espera — e é no fim que está o gesto que fecha a venda.
   */
  const venda = (
    <div className="venda">
      <div className="venda__linhas">
        <Carrinho carrinho={carrinho} />

        {erro && (
          <Aviso tipo="erro">
            {mensagemDoErro(erro)}
            {stockInsuficienteNoServidor && ' Entretanto o stock mudou — confirme as quantidades.'}
          </Aviso>
        )}
      </div>

      <div className="venda__fecho">
        <FechoDaVenda
          carrinho={carrinho}
          aConfirmar={registar.isPending}
          aoConfirmar={() => void confirmar()}
        />
      </div>
    </div>
  );

  return (
    <section className={estreito && !carrinho.vazio ? 'balcao balcao--com-barra' : 'balcao'}>
      <ProcuraDeProdutos
        procura={procura}
        aoMudarProcura={setProcura}
        aoEscolher={(produto, nivel) => carrinho.adicionar(produto, nivel)}
        espacoPara={(produto, nivel) =>
          carrinho.espacoParaNivel(produto.id, nivel.id, nivel.fatorBase)
        }
      />

      {estreito ? (
        <>
          {!carrinho.vazio && (
            <div className="balcao__barra">
              {/*
               * O que o cliente está a levar, antes de se cobrar seja o que
               * for. Um total sozinho não se confere em voz alta.
               *
               * A lista é uma região que rola, e não o próprio botão: dentro
               * de um botão, arrastar para ver o resto conta como um toque e
               * abria a folha a meio do gesto.
               */}
              <ul
                className={
                  listaRola
                    ? 'balcao__barra-linhas balcao__barra-linhas--rola'
                    : 'balcao__barra-linhas'
                }
                ref={listaDaBarra}
                tabIndex={0}
                aria-label="O que o cliente leva"
              >
                {carrinho.linhas.map((linha) => (
                  <li
                    className="balcao__barra-linha"
                    key={chaveDaLinha(linha.produtoId, linha.nivelId)}
                  >
                    <span className="balcao__barra-produto">{linha.produtoNome}</span>
                    <span className="balcao__barra-nivel">
                      {formatarQuantidade(linha.quantidade)}{' '}
                      {plural(linha.nivelNome, linha.quantidade).toLowerCase()}
                    </span>
                    <span className="balcao__barra-linha-total">
                      {formatMT(totalDaLinha(linha))}
                    </span>
                    {/*
                     * Tirar sem abrir a folha. Quem se engana a juntar
                     * percebe-o logo a seguir, a olhar para esta lista —
                     * obrigar a abrir a venda, tirar, e fechá-la outra vez
                     * para continuar a juntar é o caminho longo para o erro
                     * mais comum do balcão.
                     */}
                    <button
                      type="button"
                      className="balcao__barra-tirar"
                      aria-label={`Tirar ${linha.produtoNome} da venda`}
                      onClick={() => carrinho.remover(chaveDaLinha(linha.produtoId, linha.nivelId))}
                    >
                      <IconeFechar className="botao__icone" />
                    </button>
                  </li>
                ))}
              </ul>

              {/* O rodapé inteiro é o botão: um alvo da largura do ecrã. */}
              <button
                type="button"
                className="balcao__barra-rodape"
                onClick={() => setFolhaAberta(true)}
                aria-haspopup="dialog"
              >
                <span className="balcao__barra-artigos">{carrinho.totalDeArtigos} no carrinho</span>
                <span className="balcao__barra-total">{formatMT(carrinho.total)}</span>
                <span className="balcao__barra-acao">Cobrar</span>
              </button>
            </div>
          )}

          {folhaAberta && (
            <Modal titulo="Venda" variante="folha" aoFechar={() => setFolhaAberta(false)}>
              {venda}
            </Modal>
          )}
        </>
      ) : (
        <aside className="painel balcao__venda" aria-label="Venda em curso">
          <div className="painel__cabecalho">
            <h2 className="painel__titulo">Venda</h2>
            {carrinho.totalDeArtigos > 0 && (
              <span className="etiqueta etiqueta--primaria">
                {carrinho.totalDeArtigos} no carrinho
              </span>
            )}
          </div>

          <div className="painel__corpo">{venda}</div>
        </aside>
      )}

      {vendaFeita && (
        <Recibo venda={vendaFeita} porEnviar={porEnviar} aoFechar={() => setVendaFeita(null)} />
      )}
    </section>
  );
}
