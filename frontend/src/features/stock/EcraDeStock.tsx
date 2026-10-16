import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { Carregando } from '../../components/Carregando';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import { formatarQuantidade } from '../../lib/moeda';
import type { LinhaDeStock } from '../../types/dominio';
import { FormularioDeEntrada } from '../products/FormularioDeEntrada';
import { novoIdDeMovimento, useRegistarMovimento } from '../products/useGravarProduto';
import { useProdutos } from '../products/useProdutos';
import { HistoricoDeMovimentos } from './HistoricoDeMovimentos';
import { useStock } from './useStock';

type Janela =
  | { tipo: 'fechada' }
  | { tipo: 'movimentos'; linha: LinhaDeStock }
  | { tipo: 'entrada'; linha: LinhaDeStock };

/**
 * Stock por produto, com o alerta de mínimo.
 *
 * É o ecrã de quem vai comprar mercadoria: mostra o que está a acabar e deixa
 * dar entrada ali mesmo.
 */
export function EcraDeStock() {
  const [procura, setProcura] = useState('');
  const [soEmAlerta, setSoEmAlerta] = useState(false);
  const [janela, setJanela] = useState<Janela>({ tipo: 'fechada' });

  const { data, isPending, error } = useStock({ procura, abaixoDoMinimo: soEmAlerta });
  // O formulário de entrada precisa dos níveis, que vêm do catálogo.
  const { data: catalogo } = useProdutos({ tamanho: 200 });
  const movimento = useRegistarMovimento();

  const linhas = data?.conteudo ?? [];
  const emAlerta = linhas.filter((linha) => linha.abaixoDoMinimo).length;
  const fechar = () => setJanela({ tipo: 'fechada' });

  const produtoDaJanela =
    janela.tipo === 'entrada'
      ? catalogo?.conteudo.find((produto) => produto.id === janela.linha.produtoId)
      : undefined;

  return (
    <section className="produtos">
      <div className="produtos__cabecalho">
        <h1>Stock</h1>
        {emAlerta > 0 && (
          <span className="etiqueta etiqueta--alerta">
            {emAlerta} produto{emAlerta === 1 ? '' : 's'} em alerta
          </span>
        )}
      </div>

      <div className="produtos__filtros">
        <label className="campo">
          <span className="campo__etiqueta">Procurar</span>
          <input
            type="search"
            value={procura}
            placeholder="Nome do produto"
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </label>
        <label className="caixa-de-visto">
          <input
            type="checkbox"
            checked={soEmAlerta}
            onChange={(evento) => setSoEmAlerta(evento.target.checked)}
          />
          Só os que estão no mínimo
        </label>
      </div>

      {isPending && <Carregando texto="A carregar o stock…" />}
      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}

      {!isPending && !error && linhas.length === 0 && (
        <Aviso>
          {soEmAlerta ? 'Nenhum produto está no mínimo.' : 'Ainda não há produtos com stock.'}
        </Aviso>
      )}

      {linhas.length > 0 && (
        <table className="tabela">
          <caption className="tabela__legenda">Stock em unidades base</caption>
          <thead>
            <tr>
              <th scope="col">Produto</th>
              <th scope="col">Stock</th>
              <th scope="col">Mínimo</th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => (
              <tr key={linha.produtoId} className={linha.abaixoDoMinimo ? 'linha--alerta' : ''}>
                <th scope="row">
                  {linha.nome}
                  {!linha.ativo && <span className="etiqueta"> · desativado</span>}
                </th>
                <td>
                  {formatarQuantidade(linha.stock)} {linha.unidadeBase}
                  {linha.abaixoDoMinimo && <span className="etiqueta etiqueta--alerta"> ⚠</span>}
                </td>
                <td>{formatarQuantidade(linha.stockMinimo)}</td>
                <td className="tabela__acoes">
                  <button
                    type="button"
                    className="botao"
                    onClick={() => setJanela({ tipo: 'entrada', linha })}
                  >
                    Entrada
                  </button>
                  <button
                    type="button"
                    className="botao botao--discreto"
                    onClick={() => setJanela({ tipo: 'movimentos', linha })}
                  >
                    Movimentos
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {janela.tipo === 'movimentos' && (
        <Modal titulo={`Movimentos de ${janela.linha.nome}`} aoFechar={fechar}>
          <HistoricoDeMovimentos
            produtoId={janela.linha.produtoId}
            unidadeBase={janela.linha.unidadeBase}
          />
        </Modal>
      )}

      {janela.tipo === 'entrada' && (
        <Modal titulo="Entrada de stock" aoFechar={fechar}>
          {produtoDaJanela ? (
            <FormularioDeEntrada
              produto={produtoDaJanela}
              aGravar={movimento.isPending}
              erro={movimento.error}
              aoCancelar={fechar}
              aoGravar={(dados) =>
                movimento.mutate({ id: novoIdDeMovimento(), ...dados }, { onSuccess: fechar })
              }
            />
          ) : (
            <Carregando texto="A carregar o produto…" />
          )}
        </Modal>
      )}
    </section>
  );
}
