import { useEffect, useState } from 'react';
import { Aviso } from '../components/Aviso';
import { Carregando } from '../components/Carregando';
import { formatarDataHora } from '../lib/datas';
import type { MovimentoParaGravar, VendaParaGravar } from '../types/dominio';
import type { OperacaoPendente } from './baseLocal';
import { descartar, operacoesNaFila, voltarATentar } from './outbox';
import { useSincronizacao } from './useSincronizacao';

/** Descrição curta do que a operação faz. */
function descrever(operacao: OperacaoPendente): string {
  if (operacao.tipo === 'venda') {
    const venda = operacao.corpo as VendaParaGravar;
    const produtos = venda.itens.length;
    return `Venda com ${produtos} produto${produtos === 1 ? '' : 's'}`;
  }
  const movimento = operacao.corpo as MovimentoParaGravar;
  return `${movimento.tipo === 'entrada' ? 'Entrada' : 'Ajuste'} de stock`;
}

/**
 * O que está à espera de ser enviado.
 *
 * Mostrar isto importa: uma venda que ficou no dispositivo não é uma venda
 * registada, e quem está ao balcão tem de poder ver a diferença.
 */
/** A cara de cada linha: recusada, à espera da caixa, ou só à espera de rede. */
function classeDaLinha(operacao: OperacaoPendente): string {
  if (operacao.recusada) {
    return 'fila__item fila__item--recusada';
  }
  if (operacao.aEsperaDaCaixa) {
    return 'fila__item fila__item--a-espera';
  }
  return 'fila__item';
}

export function FilaDeOperacoes() {
  const [operacoes, setOperacoes] = useState<OperacaoPendente[] | null>(null);
  const { porEnviar, recusadas, aSincronizar, sincronizarAgora, atualizarContagem } =
    useSincronizacao();

  async function recarregar() {
    setOperacoes(await operacoesNaFila());
  }

  useEffect(() => {
    // Ler a fila é sincronizar com um sistema externo (IndexedDB) — é para
    // isso que o efeito serve.
    // oxlint-disable-next-line set-state-in-effect
    void recarregar();
    // Recarrega sempre que a contagem muda (envio ou nova operação).
  }, [porEnviar, recusadas]);

  if (operacoes === null) {
    return <Carregando texto="A ler a fila…" />;
  }

  if (operacoes.length === 0) {
    return <Aviso tipo="sucesso">Está tudo enviado. Não há nada à espera.</Aviso>;
  }

  return (
    <div className="formulario">
      <button
        type="button"
        className="botao botao--principal botao--largo"
        disabled={aSincronizar || porEnviar === 0}
        onClick={() => void sincronizarAgora()}
      >
        {aSincronizar ? 'A enviar…' : `Enviar agora (${porEnviar})`}
      </button>

      <ul className="fila">
        {operacoes.map((operacao) => (
          <li key={operacao.id} className={classeDaLinha(operacao)}>
            <div className="fila__topo">
              <h3 className="fila__titulo">{descrever(operacao)}</h3>
              {/* O total não vem no pedido: é o backend que o calcula ao gravar. */}
              <span className="etiqueta">{operacao.tipo}</span>
            </div>

            <p className="etiqueta">
              {formatarDataHora(operacao.criadaEm)}
              {operacao.tentativas > 0 && ` · ${operacao.tentativas} tentativa(s)`}
            </p>

            {operacao.recusada ? (
              <>
                <Aviso tipo="erro">
                  O servidor recusou: {operacao.erro} Enquanto não resolver, não volta a ser
                  tentada.
                </Aviso>

                {/*
                 * Deitar fora era a única saída, e a mercadoria já tinha saído
                 * da loja. Recusada por falta de stock — porque outra pessoa
                 * vendeu o mesmo entretanto — resolve-se dando entrada do que
                 * faltava e carregando aqui.
                 */}
                <div className="fila__acoes">
                  <button
                    type="button"
                    className="botao botao--pequeno"
                    onClick={async () => {
                      await voltarATentar(operacao.id);
                      await atualizarContagem();
                      await recarregar();
                      await sincronizarAgora();
                    }}
                  >
                    Tentar outra vez
                  </button>
                  <button
                    type="button"
                    className="botao botao--perigo botao--pequeno"
                    onClick={async () => {
                      // Apagar uma venda não devia ser um toque: o que se
                      // perde aqui é mercadoria que já saiu.
                      if (
                        !window.confirm(
                          `Deitar fora esta operação? ${descrever(operacao)} deixa de existir, ` +
                            'e não há como a recuperar.',
                        )
                      ) {
                        return;
                      }
                      await descartar(operacao.id);
                      await atualizarContagem();
                      await recarregar();
                    }}
                  >
                    Descartar
                  </button>
                </div>
              </>
            ) : operacao.aEsperaDaCaixa ? (
              /*
               * Não é recusa: a venda é boa e entra assim que o dono abrir a
               * caixa. Dizê-la como erro mandava o caixa deitar fora uma
               * venda que só precisava de esperar.
               */
              <Aviso>A caixa está fechada. Sobe assim que o dono a abrir.</Aviso>
            ) : (
              <p className="etiqueta">À espera de ligação.</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
