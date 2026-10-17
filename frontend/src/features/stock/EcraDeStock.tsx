import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { IconeProcurar } from '../../components/Icone';
import { Vazio } from '../../components/Vazio';
import { Modal } from '../../components/Modal';
import { mensagemDoErro } from '../../lib/api';
import { formatarQuantidade } from '../../lib/moeda';
import { formatarPorNiveis, plural } from '../../lib/niveis';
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

  /** Os níveis de cada produto, para mostrar o stock em caixas e embalagens. */
  const niveisPorProduto = new Map(
    (catalogo?.conteudo ?? []).map((produto) => [produto.id, produto.niveis]),
  );

  const produtoDaJanela =
    janela.tipo === 'entrada'
      ? catalogo?.conteudo.find((produto) => produto.id === janela.linha.produtoId)
      : undefined;

  return (
    <section className="produtos">
      <CabecalhoDePagina
        titulo="Stock"
        subtitulo="Calculado a partir dos movimentos — nunca editado à mão."
        acoes={
          emAlerta > 0 ? (
            <span className="etiqueta etiqueta--alerta">
              <span className="etiqueta__ponto" />
              {emAlerta} produto{emAlerta === 1 ? '' : 's'} no mínimo
            </span>
          ) : undefined
        }
      />

      <div className="filtros">
        <div className="campo campo--com-icone">
          <label className="campo__etiqueta" htmlFor="procurar-stock">
            Procurar
          </label>
          <IconeProcurar className="campo__icone" />
          <input
            id="procurar-stock"
            type="search"
            value={procura}
            placeholder="Nome do produto"
            onChange={(evento) => setProcura(evento.target.value)}
          />
        </div>
        <label className="caixa-de-visto">
          <input
            type="checkbox"
            checked={soEmAlerta}
            onChange={(evento) => setSoEmAlerta(evento.target.checked)}
          />
          Só os que estão no mínimo
        </label>
      </div>

      {error && <Aviso tipo="erro">{mensagemDoErro(error)}</Aviso>}

      <div className="painel">
        {isPending && <Carregando texto="A carregar o stock…" />}

        {!isPending && !error && linhas.length === 0 && (
          <Vazio
            titulo={soEmAlerta ? 'Nenhum produto está no mínimo.' : 'Ainda não há stock.'}
            texto={
              soEmAlerta
                ? 'Tire o filtro para ver todos os produtos.'
                : 'Crie produtos e registe a entrada da mercadoria.'
            }
          />
        )}

        {linhas.length > 0 && (
          <div className="tabela-envolvente">
            <table className="tabela tabela--numerica tabela--adaptavel">
              <caption className="tabela__legenda">
                Stock repartido pelos níveis de venda do produto
              </caption>
              <thead>
                <tr>
                  <th scope="col">Produto</th>
                  <th scope="col">Stock</th>
                  <th scope="col">Em unidades base</th>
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
                    <td className="coluna--forte" data-etiqueta="Stock">
                      {formatarPorNiveis(linha.stock, {
                        unidadeBase: linha.unidadeBase,
                        niveis: niveisPorProduto.get(linha.produtoId) ?? [],
                      })}
                      {linha.abaixoDoMinimo && (
                        <span className="etiqueta etiqueta--alerta">no mínimo</span>
                      )}
                    </td>
                    {/* A conta em unidades base fica à vista: é dela que sai tudo. */}
                    <td className="texto-suave" data-etiqueta="Em unidades base">
                      {formatarQuantidade(linha.stock)} {plural(linha.unidadeBase, linha.stock)}
                    </td>
                    <td data-etiqueta="Mínimo">{formatarQuantidade(linha.stockMinimo)}</td>
                    <td className="tabela__acoes">
                      <button
                        type="button"
                        className="botao botao--pequeno"
                        onClick={() => setJanela({ tipo: 'entrada', linha })}
                      >
                        Entrada
                      </button>
                      <button
                        type="button"
                        className="botao botao--discreto botao--pequeno"
                        onClick={() => setJanela({ tipo: 'movimentos', linha })}
                      >
                        Movimentos
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
