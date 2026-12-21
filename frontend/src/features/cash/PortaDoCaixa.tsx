import type { ReactNode } from 'react';
import { Carregando } from '../../components/Carregando';
import { Logotipo } from '../../components/Logotipo';
import { formatarHora } from '../../lib/datas';
import { useSincronizacao } from '../../sync/useSincronizacao';
import { useSessao } from '../auth/useSessao';
import { caixaEstaAberta } from './estadoDaCaixa';
import { useCaixa } from './useCaixa';

/**
 * Com a caixa fechada, quem só tem o balcão não entra.
 *
 * O backend já recusava a venda — mas só ao confirmar, depois de o carrinho
 * estar montado e a quantidade dita em voz alta ao cliente. Ao balcão isso é
 * tarde: desfaz-se à frente da fila. A porta fecha-se à entrada.
 *
 * Só se aplica a quem tem o papel de caixa. O gerente tem produtos, stock,
 * clientes e fiado para tratar com a caixa fechada, e o dono é quem a abre —
 * barrá-los era trancar a chave do lado de dentro.
 */
export function PortaDoCaixa({ children }: { children: ReactNode }) {
  const { perfil } = useSessao();

  if (perfil?.papel !== 'caixa') {
    return <>{children}</>;
  }
  return <SoComCaixaAberta>{children}</SoComCaixaAberta>;
}

function SoComCaixaAberta({ children }: { children: ReactNode }) {
  const { sair } = useSessao();
  const { porEnviar } = useSincronizacao();
  const { data, isPending, isFetching, fetchStatus, refetch } = useCaixa();
  const aberta = caixaEstaAberta(data);

  /*
   * Espera-se enquanto a pergunta está mesmo a caminho, e só da primeira vez
   * — depois há sempre uma resposta guardada e o ecrã não pisca a cada
   * minuto.
   *
   * O `fetchStatus` tem de entrar na conta. Sem ligação o react-query põe a
   * consulta em pausa e ela fica "pendente" para sempre: o caixa abria a app
   * numa loja sem rede e ficava a olhar para "a ver se a caixa está aberta",
   * sem nunca passar daí. Em pausa não se espera — segue-se, como em
   * qualquer outra resposta que não se sabe.
   */
  if (isPending && fetchStatus === 'fetching') {
    return <Carregando texto="A ver se a caixa está aberta…" />;
  }

  /*
   * `null` é "não se sabe": sem rede, a pergunta não chega a sair. Aí deixa-se
   * passar, de propósito. Esta aplicação vende sem internet e guarda a venda
   * para enviar depois; trancar o balcão por causa da ligação seria fechar a
   * loja sempre que a rede falha, que é a hora em que ela faz mais falta.
   */
  if (aberta !== false) {
    return <>{children}</>;
  }

  const expirou = data?.estado === 'expirada';

  return (
    <main className="conteudo porta">
      <div className="cartao cartao--acolchoado porta__cartao">
        <Logotipo tamanho="grande" />

        <h1>A caixa está fechada</h1>

        <p className="porta__texto">
          {expirou && data?.expiraEm
            ? `A caixa fechou-se sozinha às ${formatarHora(data.expiraEm)}. Peça ao dono para a abrir outra vez.`
            : 'Peça ao dono para a abrir. Enquanto estiver fechada não se registam vendas.'}
        </p>

        {/*
         * A fila continua a tentar enquanto esta porta está fechada — o
         * provider da sincronização está acima dela. Sem esta linha, as
         * vendas ficavam a bater num 403 de minuto a minuto e o caixa não
         * tinha por onde saber: a porta barra-o antes do ecrã "Por enviar".
         */}
        {porEnviar > 0 && (
          <p className="porta__espera">
            {porEnviar === 1
              ? 'Tem 1 venda por enviar. Sobe assim que a caixa abrir.'
              : `Tem ${porEnviar} vendas por enviar. Sobem assim que a caixa abrir.`}
          </p>
        )}

        <p className="porta__nota">
          Assim que ela abrir, isto desaparece sozinho — não é preciso sair e voltar a entrar.
        </p>

        <div className="porta__botoes">
          <button
            type="button"
            className="botao botao--principal"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            {isFetching ? 'A ver…' : 'Ver outra vez'}
          </button>
          <button type="button" className="botao" onClick={() => void sair()}>
            Sair
          </button>
        </div>
      </div>
    </main>
  );
}
