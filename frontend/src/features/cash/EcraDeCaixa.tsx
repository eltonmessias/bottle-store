import { useId, useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { Modal } from '../../components/Modal';
import { formatarDataHora, formatarHora } from '../../lib/datas';
import { mensagemDoErro } from '../../lib/api';
import { formatMT, paraNumero } from '../../lib/moeda';
import type { EstadoDaCaixa, SessaoDeCaixa } from '../../types/dominio';
import {
  useAbrirCaixa,
  useCaixa,
  useEsticarCaixa,
  useFecharCaixa,
  useHistoricoDeCaixa,
} from './useCaixa';

/** Horas que se podem acrescentar de uma vez; o backend não aceita mais de 12. */
const MAXIMO_DE_HORAS = 12;

const ETIQUETA: Record<EstadoDaCaixa, { texto: string; classe: string }> = {
  aberta: { texto: 'Aberta', classe: 'etiqueta etiqueta--positiva' },
  expirada: { texto: 'Passou a hora', classe: 'etiqueta etiqueta--alerta' },
  fechada: { texto: 'Fechada', classe: 'etiqueta' },
};

/** O que a caixa significa para quem está ao balcão, em uma frase. */
function explicar(sessao: SessaoDeCaixa): string {
  if (sessao.estado === 'aberta') {
    return `O caixa e o gerente estão a trabalhar. Fecha-se por si às ${formatarHora(
      sessao.expiraEm,
    )}.`;
  }
  if (sessao.estado === 'expirada') {
    return (
      'Passou a hora de fecho e ninguém está a vender. Dá-lhe mais horas, ' +
      'ou fecha-a e abre outra amanhã.'
    );
  }
  return (
    'Ninguém além de ti consegue entrar. O caixa e o gerente ficam de fora ' +
    'até abrires a caixa.'
  );
}

/**
 * A caixa: a janela em que a loja pode vender.
 *
 * Não é uma contagem de dinheiro — é uma autorização. Enquanto estiver aberta,
 * o caixa e o gerente entram; fora dela, não entram. O dono entra sempre, e é
 * por isso que este ecrã nunca fica inacessível.
 */
/** A diferença dita em palavras: falta, sobra, ou bate certo. */
function explicarDiferenca(diferenca: number | null): string {
  if (diferenca === null) {
    return '';
  }
  if (diferenca === 0) {
    return 'Bate certo.';
  }
  return diferenca < 0
    ? `Faltam ${formatMT(Math.abs(diferenca))}.`
    : `Sobram ${formatMT(diferenca)}.`;
}

function classeDaDiferenca(diferenca: number | null): string {
  if (diferenca === null || diferenca === 0) {
    return 'acerto acerto--certo';
  }
  // Faltar é pior do que sobrar: uma falta é dinheiro que saiu da gaveta e
  // não se sabe para onde; uma sobra é quase sempre um troco mal dado.
  return diferenca < 0 ? 'acerto acerto--falta' : 'acerto acerto--sobra';
}

function classeDaCelula(diferenca: number | null): string {
  if (diferenca === null || diferenca === 0) {
    return '';
  }
  return diferenca < 0 ? 'texto--erro' : 'texto--alerta';
}

export function EcraDeCaixa() {
  const campoHoras = useId();
  const campoFundo = useId();
  const campoContado = useId();
  const campoNota = useId();
  const [horas, setHoras] = useState(2);
  const [aConfirmarFecho, setAConfirmarFecho] = useState(false);
  const [fundo, setFundo] = useState('');
  const [contado, setContado] = useState('');
  const [notaDoFecho, setNotaDoFecho] = useState('');
  const [verHistorico, setVerHistorico] = useState(false);

  const { data: sessao, isPending, error, refetch, isFetching } = useCaixa();
  const abrir = useAbrirCaixa();
  const esticar = useEsticarCaixa();
  const fechar = useFecharCaixa();
  const historico = useHistoricoDeCaixa(verHistorico);

  const aTrabalhar = abrir.isPending || esticar.isPending || fechar.isPending;
  const falha = abrir.error ?? esticar.error ?? fechar.error;

  if (isPending) {
    return <Carregando texto="A ver a caixa…" />;
  }
  if (error || !sessao) {
    return (
      <AvisoDeErro
        erro={error ?? new Error('A caixa não respondeu. Tente outra vez.')}
        aoTentar={() => void refetch()}
        aTentar={isFetching}
      />
    );
  }

  const etiqueta = ETIQUETA[sessao.estado];
  const temCaixa = sessao.estado !== 'fechada';

  const diferenca =
    contado.trim() === '' ? null : Math.round((paraNumero(contado) - sessao.esperado) * 100) / 100;
  // Havendo diferença, a explicação é obrigatória: é exactamente aí que ela
  // vale, e daqui a um mês ninguém se lembra do que aconteceu.
  const precisaDeNota = diferenca !== null && diferenca !== 0 && notaDoFecho.trim() === '';

  return (
    <section>
      <CabecalhoDePagina titulo="Caixa" subtitulo="Quem vende, e até que horas" />

      <div className="cartao cartao--acolchoado">
        <div className="formulario__par">
          <span className={etiqueta.classe}>{etiqueta.texto}</span>
          {temCaixa && (
            <span className="etiqueta">
              Aberta às {formatarHora(sessao.abertaEm)} · fecha às{' '}
              <span className="mono-numero">{formatarHora(sessao.expiraEm)}</span>
            </span>
          )}
        </div>

        <p className="formulario__nota">{explicar(sessao)}</p>

        {falha && <Aviso tipo="erro">{mensagemDoErro(falha)}</Aviso>}

        {sessao.estado === 'fechada' ? (
          <>
            <div className="campo">
              <label className="campo__etiqueta" htmlFor={campoFundo}>
                Fundo de maneio (MT)
              </label>
              <input
                id={campoFundo}
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={fundo}
                placeholder="0"
                onChange={(evento) => setFundo(evento.target.value)}
              />
              <span className="campo__dica">
                Quanto fica na gaveta para trocos, antes de se vender. Conta para o acerto do fim do
                turno.
              </span>
            </div>

            <button
              type="button"
              className="botao botao--positivo botao--grande botao--largo"
              disabled={aTrabalhar}
              onClick={() => abrir.mutate({ fundo: paraNumero(fundo) })}
            >
              {abrir.isPending ? 'A abrir…' : 'Abrir a caixa'}
            </button>
          </>
        ) : (
          <>
            {/*
             * O acerto à vista durante o turno, e não só no fecho: assim o
             * dono pode conferir a gaveta a meio da tarde sem fechar nada.
             */}
            <dl className="totais">
              <div className="totais__linha">
                <dt>Fundo de maneio</dt>
                <dd>{formatMT(sessao.fundo)}</dd>
              </div>
              <div className="totais__linha totais__linha--destaque">
                <dt>Devia estar na gaveta</dt>
                <dd>{formatMT(sessao.esperado)}</dd>
              </div>
            </dl>
            <p className="formulario__nota">
              Só dinheiro: o M-Pesa, o e-Mola e o cartão não passam pela gaveta. O fiado só conta
              quando o cliente paga.
            </p>

            <div className="campo">
              <label className="campo__etiqueta" htmlFor={campoHoras}>
                Dar mais horas
              </label>
              <input
                id={campoHoras}
                type="number"
                min={1}
                max={MAXIMO_DE_HORAS}
                step={1}
                inputMode="numeric"
                value={horas}
                onChange={(evento) => setHoras(Number(evento.target.value))}
              />
              <span className="campo__dica">
                Conta a partir da hora de fecho; se já passou, a partir de agora.
              </span>
            </div>

            <div className="formulario__botoes">
              <button
                type="button"
                className="botao botao--principal"
                disabled={aTrabalhar || horas < 1 || horas > MAXIMO_DE_HORAS}
                onClick={() => esticar.mutate(horas)}
              >
                {esticar.isPending ? 'A esticar…' : `Mais ${horas}h`}
              </button>
              <button
                type="button"
                className="botao botao--perigo"
                disabled={aTrabalhar}
                onClick={() => setAConfirmarFecho(true)}
              >
                Fechar a caixa
              </button>
            </div>
          </>
        )}
      </div>

      {/* Fechar põe gente fora da aplicação a meio do trabalho: pergunta-se
          primeiro. É a única operação deste ecrã que afeta outra pessoa. */}
      {aConfirmarFecho && (
        <Modal titulo="Fechar a caixa" aoFechar={() => setAConfirmarFecho(false)}>
          <p className="formulario__nota">
            O caixa e o gerente deixam de entrar. Uma venda que algum deles tenha a meio fica
            guardada no telemóvel e é enviada quando abrires a caixa outra vez — não se perde.
          </p>

          <div className="campo">
            <label className="campo__etiqueta" htmlFor={campoContado}>
              Quanto está na gaveta (MT)
            </label>
            <input
              id={campoContado}
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              autoFocus
              value={contado}
              placeholder="Conte antes de fechar"
              onChange={(evento) => setContado(evento.target.value)}
            />
            <span className="campo__dica">Devia estar lá {formatMT(sessao.esperado)}.</span>
          </div>

          {/*
           * A diferença aparece ANTES de fechar. Depois do fecho já não se
           * pode fazer nada com ela a não ser escrevê-la; antes, ainda se
           * pode recontar.
           */}
          {contado.trim() !== '' && (
            <p className={classeDaDiferenca(diferenca)}>{explicarDiferenca(diferenca)}</p>
          )}

          <div className="campo">
            <label className="campo__etiqueta" htmlFor={campoNota}>
              Nota {diferenca !== null && diferenca !== 0 ? '(obrigatória)' : '(opcional)'}
            </label>
            <input
              id={campoNota}
              value={notaDoFecho}
              placeholder={
                diferenca !== null && diferenca !== 0
                  ? 'O que explica a diferença?'
                  : 'Alguma coisa a registar'
              }
              aria-invalid={precisaDeNota}
              onChange={(evento) => setNotaDoFecho(evento.target.value)}
            />
            {precisaDeNota && (
              <span className="campo__erro">
                A gaveta não bate certo. Escreva o que aconteceu — é agora que se sabe.
              </span>
            )}
          </div>

          <div className="formulario__botoes">
            <button
              type="button"
              className="botao botao--perigo"
              disabled={fechar.isPending || precisaDeNota}
              onClick={() => {
                fechar.mutate(
                  {
                    nota: notaDoFecho.trim() || undefined,
                    contado: contado.trim() === '' ? null : paraNumero(contado),
                  },
                  {
                    onSuccess: () => {
                      setAConfirmarFecho(false);
                      setContado('');
                      setNotaDoFecho('');
                    },
                  },
                );
              }}
            >
              {fechar.isPending ? 'A fechar…' : 'Fechar agora'}
            </button>
            <button
              type="button"
              className="botao botao--discreto"
              onClick={() => setAConfirmarFecho(false)}
            >
              Deixar aberta
            </button>
          </div>
        </Modal>
      )}

      {/* ------------------------------------------------------ histórico */}

      <div className="cartao cartao--acolchoado seccao">
        <button
          type="button"
          className="botao botao--discreto"
          onClick={() => setVerHistorico((antes) => !antes)}
        >
          {verHistorico ? 'Esconder os turnos passados' : 'Ver os turnos passados'}
        </button>

        {verHistorico && (
          <>
            {historico.isPending && <Carregando texto="A ler os turnos…" />}
            <AvisoDeErro erro={historico.error} aoTentar={() => void historico.refetch()} />

            {(historico.data?.length ?? 0) > 0 && (
              <div className="tabela-envolvente">
                <table className="tabela tabela--numerica tabela--adaptavel">
                  <caption className="so-leitor">Turnos de caixa e o acerto de cada um</caption>
                  <thead>
                    <tr>
                      <th scope="col">Aberta</th>
                      <th scope="col">Vendas</th>
                      <th scope="col">Devia estar</th>
                      <th scope="col">Estava</th>
                      <th scope="col">Diferença</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historico.data?.map((turno) => (
                      <tr key={turno.id}>
                        <th scope="row">{formatarDataHora(turno.abertaEm)}</th>
                        <td data-etiqueta="Vendas">{turno.vendas}</td>
                        <td data-etiqueta="Devia estar">{formatMT(turno.esperado)}</td>
                        <td data-etiqueta="Estava">
                          {turno.contado === null ? 'não contado' : formatMT(turno.contado)}
                        </td>
                        <td data-etiqueta="Diferença" className={classeDaCelula(turno.diferenca)}>
                          {turno.diferenca === null ? '—' : formatMT(turno.diferenca)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
