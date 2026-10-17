import { useMemo, useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { Modal } from '../../components/Modal';
import { ErroDaApiError, ErroDeRede, mensagemDoErro } from '../../lib/api';
import { formatMT } from '../../lib/moeda';
import { useEcraEstreito } from '../../lib/useEcraEstreito';
import { juntarAFila } from '../../sync/outbox';
import { useSincronizacao } from '../../sync/useSincronizacao';
import type { Venda } from '../../types/dominio';
import { useProdutos } from '../products/useProdutos';
import { Carrinho } from './Carrinho';
import { PainelDePagamento } from './PainelDePagamento';
import { ProcuraDeProdutos } from './ProcuraDeProdutos';
import { Recibo } from './Recibo';
import { useCarrinho } from './useCarrinho';
import { novoIdDeVenda, useRegistarVenda } from './useRegistarVenda';
import { vendaLocal } from './vendaLocal';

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
  const registar = useRegistarVenda();

  async function confirmar() {
    const pedido = carrinho.paraPedido(novoIdDeVenda());
    const linhas = carrinho.linhas;
    const totais = {
      subtotal: carrinho.subtotal,
      total: carrinho.total,
      troco: carrinho.troco,
    };
    setErroLocal(null);

    try {
      const venda = await registar.mutateAsync(pedido);
      setVendaFeita(venda);
      setPorEnviar(false);
    } catch (erro) {
      // Sem ligação, a venda não se perde: fica na fila com o id que já tem e
      // o cliente leva o recibo à mesma.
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
  }

  const erro = erroLocal ?? (registar.error instanceof ErroDeRede ? null : registar.error);
  const stockInsuficienteNoServidor = erro instanceof ErroDaApiError && erro.eStockInsuficiente;

  const venda = (
    <>
      <Carrinho carrinho={carrinho} />

      {erro && (
        <Aviso tipo="erro">
          {mensagemDoErro(erro)}
          {stockInsuficienteNoServidor && ' Entretanto o stock mudou — confirme as quantidades.'}
        </Aviso>
      )}

      <PainelDePagamento
        carrinho={carrinho}
        aConfirmar={registar.isPending}
        aoConfirmar={() => void confirmar()}
      />
    </>
  );

  return (
    <section className={estreito && !carrinho.vazio ? 'balcao balcao--com-barra' : 'balcao'}>
      <ProcuraDeProdutos
        procura={procura}
        aoMudarProcura={setProcura}
        aoEscolher={(produto, nivel) => carrinho.adicionar(produto, nivel)}
      />

      {estreito ? (
        <>
          {!carrinho.vazio && (
            <button
              type="button"
              className="balcao__barra"
              onClick={() => setFolhaAberta(true)}
              aria-haspopup="dialog"
            >
              <span className="balcao__barra-resumo">
                <span className="balcao__barra-artigos">
                  {carrinho.totalDeArtigos} artigo{carrinho.totalDeArtigos === 1 ? '' : 's'}
                </span>
                <span className="balcao__barra-total">{formatMT(carrinho.total)}</span>
              </span>
              <span className="balcao__barra-acao">Cobrar</span>
            </button>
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
                {carrinho.totalDeArtigos} artigo{carrinho.totalDeArtigos === 1 ? '' : 's'}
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
