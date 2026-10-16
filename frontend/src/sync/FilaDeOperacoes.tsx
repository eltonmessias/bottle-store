import { useEffect, useState } from 'react';
import { Aviso } from '../components/Aviso';
import { Carregando } from '../components/Carregando';
import type { MovimentoParaGravar, VendaParaGravar } from '../types/dominio';
import type { OperacaoPendente } from './baseLocal';
import { descartar, operacoesNaFila } from './outbox';
import { useSincronizacao } from './useSincronizacao';

const QUANDO = new Intl.DateTimeFormat('pt-PT', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Africa/Maputo',
});

/** Descrição curta do que a operação faz. */
function descrever(operacao: OperacaoPendente): string {
  if (operacao.tipo === 'venda') {
    const venda = operacao.corpo as VendaParaGravar;
    const artigos = venda.itens.length;
    return `Venda de ${artigos} artigo${artigos === 1 ? '' : 's'}`;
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
        className="botao botao--principal"
        disabled={aSincronizar || porEnviar === 0}
        onClick={() => void sincronizarAgora()}
      >
        {aSincronizar ? 'A enviar…' : `Enviar agora (${porEnviar})`}
      </button>

      <ul className="lista">
        {operacoes.map((operacao) => (
          <li
            key={operacao.id}
            className={operacao.recusada ? 'cartao operacao--recusada' : 'cartao'}
          >
            <div className="lista__cabecalho">
              <h3 className="lista__titulo">{descrever(operacao)}</h3>
              {/* O total não vem no pedido: é o backend que o calcula ao gravar. */}
              <span className="etiqueta">{operacao.tipo}</span>
            </div>

            <p className="etiqueta">
              {QUANDO.format(new Date(operacao.criadaEm))}
              {operacao.tentativas > 0 && ` · ${operacao.tentativas} tentativa(s)`}
            </p>

            {operacao.recusada ? (
              <>
                <Aviso tipo="erro">
                  O servidor recusou: {operacao.erro} Esta operação não volta a ser tentada.
                </Aviso>
                <button
                  type="button"
                  className="botao botao--discreto"
                  onClick={async () => {
                    await descartar(operacao.id);
                    await atualizarContagem();
                    await recarregar();
                  }}
                >
                  Descartar
                </button>
              </>
            ) : (
              <p className="etiqueta">À espera de ligação.</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
