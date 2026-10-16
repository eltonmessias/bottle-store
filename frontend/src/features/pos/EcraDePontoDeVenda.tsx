import { useMemo, useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { ErroDaApiError, mensagemDoErro } from '../../lib/api';
import type { Venda } from '../../types/dominio';
import { useProdutos } from '../products/useProdutos';
import { Carrinho } from './Carrinho';
import { PainelDePagamento } from './PainelDePagamento';
import { ProcuraDeProdutos } from './ProcuraDeProdutos';
import { Recibo } from './Recibo';
import { useCarrinho } from './useCarrinho';
import { novoIdDeVenda, useRegistarVenda } from './useRegistarVenda';

/**
 * O balcão: procurar produto, escolher nível, carrinho, desconto, pagamento,
 * troco e recibo.
 *
 * O stock mostrado vem do catálogo e serve para avisar já; quem decide se a
 * venda passa é sempre o backend.
 */
export function EcraDePontoDeVenda() {
  const [procura, setProcura] = useState('');
  const [vendaFeita, setVendaFeita] = useState<Venda | null>(null);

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

  function confirmar() {
    registar.mutate(carrinho.paraPedido(novoIdDeVenda()), {
      onSuccess: (venda) => {
        setVendaFeita(venda);
        carrinho.limpar();
        setProcura('');
      },
    });
  }

  const erro = registar.error;
  const stockInsuficienteNoServidor = erro instanceof ErroDaApiError && erro.eStockInsuficiente;

  return (
    <section className="balcao">
      <div className="balcao__coluna">
        <h1>Balcão</h1>
        <ProcuraDeProdutos
          procura={procura}
          aoMudarProcura={setProcura}
          aoEscolher={(produto, nivel) => carrinho.adicionar(produto, nivel)}
        />
      </div>

      <aside className="balcao__coluna balcao__venda" aria-label="Venda em curso">
        <h2>
          Venda
          {carrinho.totalDeArtigos > 0 && (
            <span className="etiqueta"> · {carrinho.totalDeArtigos} artigos</span>
          )}
        </h2>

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
          aoConfirmar={confirmar}
        />
      </aside>

      {vendaFeita && <Recibo venda={vendaFeita} aoFechar={() => setVendaFeita(null)} />}
    </section>
  );
}
