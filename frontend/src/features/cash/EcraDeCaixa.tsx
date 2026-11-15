import { useId, useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { AvisoDeErro } from '../../components/AvisoDeErro';
import { CabecalhoDePagina } from '../../components/CabecalhoDePagina';
import { Carregando } from '../../components/Carregando';
import { Modal } from '../../components/Modal';
import { formatarHora } from '../../lib/datas';
import { mensagemDoErro } from '../../lib/api';
import type { EstadoDaCaixa, SessaoDeCaixa } from '../../types/dominio';
import { useAbrirCaixa, useCaixa, useEsticarCaixa, useFecharCaixa } from './useCaixa';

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
export function EcraDeCaixa() {
  const campoHoras = useId();
  const [horas, setHoras] = useState(2);
  const [aConfirmarFecho, setAConfirmarFecho] = useState(false);

  const { data: sessao, isPending, error, refetch, isFetching } = useCaixa();
  const abrir = useAbrirCaixa();
  const esticar = useEsticarCaixa();
  const fechar = useFecharCaixa();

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
          <button
            type="button"
            className="botao botao--positivo botao--grande botao--largo"
            disabled={aTrabalhar}
            onClick={() => abrir.mutate(undefined)}
          >
            {abrir.isPending ? 'A abrir…' : 'Abrir a caixa'}
          </button>
        ) : (
          <>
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
        <Modal titulo="Fechar a caixa?" aoFechar={() => setAConfirmarFecho(false)}>
          <p className="formulario__nota">
            O caixa e o gerente deixam de entrar. Uma venda que algum deles tenha a meio fica
            guardada no telemóvel e é enviada quando abrires a caixa outra vez — não se perde.
          </p>
          <div className="formulario__botoes">
            <button
              type="button"
              className="botao botao--perigo"
              disabled={fechar.isPending}
              onClick={() => {
                fechar.mutate(undefined, { onSuccess: () => setAConfirmarFecho(false) });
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
    </section>
  );
}
