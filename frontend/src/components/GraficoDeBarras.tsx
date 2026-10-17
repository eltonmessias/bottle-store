import { useId, useState } from 'react';
import { formatMT, formatarCompacto } from '../lib/moeda';
import { useLarguraDoElemento } from '../lib/useLarguraDoElemento';

/**
 * Gráfico de barras agrupadas para duas séries na mesma unidade.
 *
 * Duas medidas em Meticais partilham o mesmo eixo — nunca se põem dois eixos
 * no mesmo gráfico, porque isso deixa comparar o que não é comparável.
 *
 * É feito à mão em SVG: uma biblioteca de gráficos pesaria mais do que a
 * aplicação toda, e seria descarregada no primeiro arranque, que é o único
 * momento em que a app precisa mesmo de internet.
 *
 * A tabela que acompanha o gráfico é a alternativa acessível: quem não
 * distingue as cores, ou usa leitor de ecrã, lê lá os mesmos números.
 */

export interface PontoDoGrafico {
  /** Rótulo curto no eixo (ex.: "16/10"). */
  etiqueta: string;
  /** Rótulo completo, para a dica. */
  descricao: string;
  primeiro: number;
  segundo: number;
}

const ALTURA = 220;
const MARGEM = { topo: 16, direita: 8, baixo: 28, esquerda: 52 };
/** Largura de recurso, antes de haver medida (e onde não há como medir). */
const LARGURA_DE_RECURSO = 560;
/** Abaixo disto o gráfico deixa de dizer alguma coisa. */
const LARGURA_MINIMA = 260;
/** Espaço que um rótulo do eixo precisa para não encostar no seguinte. */
const ESPACO_POR_ETIQUETA = 44;
const LARGURA_MAXIMA_DA_BARRA = 16;
/** Vão de 2px entre barras encostadas, para não se lerem como uma só. */
const VAO = 2;
const RAIO = 4;

/** Barra com o topo arredondado e a base encostada ao eixo. */
function caminhoDaBarra(x: number, y: number, largura: number, altura: number): string {
  if (altura <= 0) {
    return '';
  }
  const raio = Math.min(RAIO, largura / 2, altura);
  return [
    `M ${x} ${y + altura}`,
    `L ${x} ${y + raio}`,
    `Q ${x} ${y} ${x + raio} ${y}`,
    `L ${x + largura - raio} ${y}`,
    `Q ${x + largura} ${y} ${x + largura} ${y + raio}`,
    `L ${x + largura} ${y + altura}`,
    'Z',
  ].join(' ');
}

/** Topo do eixo: arredonda para cima, para as barras não encostarem. */
function topoDoEixo(maximo: number): number {
  if (maximo <= 0) {
    return 100;
  }
  const grandeza = 10 ** Math.floor(Math.log10(maximo));
  return Math.ceil(maximo / (grandeza / 2)) * (grandeza / 2);
}

export function GraficoDeBarras({
  pontos,
  nomePrimeiro,
  nomeSegundo,
  titulo,
}: {
  pontos: PontoDoGrafico[];
  nomePrimeiro: string;
  nomeSegundo: string;
  /** Usado na descrição para leitores de ecrã. */
  titulo: string;
}) {
  const [emFoco, setEmFoco] = useState<number | null>(null);
  const id = useId();
  const { alvo, largura: espacoDisponivel } = useLarguraDoElemento<HTMLDivElement>();

  if (pontos.length === 0) {
    return null;
  }

  /*
   * O gráfico ocupa o espaço que tem, nunca mais do que isso. Com trinta dias
   * num telemóvel as barras ficam finas, mas a forma lê-se — e é melhor do que
   * obrigar a arrastar de lado para ver o fim do mês.
   */
  const largura = Math.max(LARGURA_MINIMA, espacoDisponivel || LARGURA_DE_RECURSO);
  const alturaUtil = ALTURA - MARGEM.topo - MARGEM.baixo;
  const larguraUtil = largura - MARGEM.esquerda - MARGEM.direita;

  const maximo = topoDoEixo(
    Math.max(...pontos.flatMap((ponto) => [ponto.primeiro, ponto.segundo]), 0),
  );
  const larguraDoGrupo = larguraUtil / pontos.length;
  const larguraDaBarra = Math.max(1.5, Math.min(LARGURA_MAXIMA_DA_BARRA, larguraDoGrupo / 2 - VAO));

  const linhas = [0, 0.25, 0.5, 0.75, 1].map((fracao) => ({
    valor: maximo * fracao,
    y: MARGEM.topo + alturaUtil * (1 - fracao),
  }));

  /** Só se escrevem os rótulos que cabem; os outros ficam na tabela ao lado. */
  const etiquetasQueCabem = Math.max(2, Math.floor(larguraUtil / ESPACO_POR_ETIQUETA));
  const saltoDeEtiquetas = Math.ceil(pontos.length / etiquetasQueCabem);

  function alturaDe(valor: number): number {
    return Math.max(0, (valor / maximo) * alturaUtil);
  }

  const foco = emFoco === null ? null : pontos[emFoco];

  return (
    <figure className="grafico">
      <figcaption className="grafico__legenda">
        <span className="grafico__serie">
          <span className="grafico__marca grafico__marca--primeira" />
          {nomePrimeiro}
        </span>
        <span className="grafico__serie">
          <span className="grafico__marca grafico__marca--segunda" />
          {nomeSegundo}
        </span>
      </figcaption>

      <div className="grafico__area" ref={alvo}>
        <svg
          viewBox={`0 0 ${largura} ${ALTURA}`}
          className="grafico__svg"
          role="img"
          aria-labelledby={id}
          onMouseLeave={() => setEmFoco(null)}
        >
          <title id={id}>
            {titulo}. {nomePrimeiro} e {nomeSegundo} por dia; os valores estão na tabela abaixo.
          </title>

          {/* Grelha recuada: orienta sem competir com os dados. */}
          {linhas.map((linha) => (
            <g key={linha.y}>
              <line
                x1={MARGEM.esquerda}
                x2={largura - MARGEM.direita}
                y1={linha.y}
                y2={linha.y}
                className="grafico__grelha"
              />
              <text
                x={MARGEM.esquerda - 8}
                y={linha.y + 4}
                className="grafico__eixo-texto"
                textAnchor="end"
              >
                {formatarCompacto(linha.valor)}
              </text>
            </g>
          ))}

          {pontos.map((ponto, posicao) => {
            const inicio = MARGEM.esquerda + larguraDoGrupo * posicao;
            const centro = inicio + larguraDoGrupo / 2;
            const xPrimeiro = centro - larguraDaBarra - VAO / 2;
            const xSegundo = centro + VAO / 2;
            const hPrimeiro = alturaDe(ponto.primeiro);
            const hSegundo = alturaDe(ponto.segundo);
            const base = MARGEM.topo + alturaUtil;

            return (
              <g
                key={ponto.etiqueta + posicao}
                onMouseEnter={() => setEmFoco(posicao)}
                className={
                  emFoco === posicao ? 'grafico__grupo grafico__grupo--foco' : 'grafico__grupo'
                }
              >
                {/* Alvo do rato maior do que as barras. */}
                <rect
                  x={inicio}
                  y={MARGEM.topo}
                  width={larguraDoGrupo}
                  height={alturaUtil}
                  className="grafico__alvo"
                />
                <path
                  d={caminhoDaBarra(xPrimeiro, base - hPrimeiro, larguraDaBarra, hPrimeiro)}
                  className="grafico__barra grafico__barra--primeira"
                />
                <path
                  d={caminhoDaBarra(xSegundo, base - hSegundo, larguraDaBarra, hSegundo)}
                  className="grafico__barra grafico__barra--segunda"
                />
                {/*
                  Rótulos diretos no último grupo: a identidade das séries não
                  pode depender só da cor — quem não as distingue lê o nome.
                */}
                {posicao === pontos.length - 1 && (
                  <>
                    <text
                      x={xPrimeiro + larguraDaBarra / 2}
                      y={Math.max(12, base - hPrimeiro - 6)}
                      className="grafico__rotulo"
                      textAnchor="middle"
                    >
                      {nomePrimeiro}
                    </text>
                    <text
                      x={xSegundo + larguraDaBarra / 2}
                      y={Math.max(12, base - hSegundo - 6)}
                      className="grafico__rotulo"
                      textAnchor="middle"
                    >
                      {nomeSegundo}
                    </text>
                  </>
                )}

                {posicao % saltoDeEtiquetas === 0 && (
                  <text
                    x={centro}
                    y={ALTURA - 8}
                    className="grafico__eixo-texto"
                    textAnchor="middle"
                  >
                    {ponto.etiqueta}
                  </text>
                )}
              </g>
            );
          })}

          <line
            x1={MARGEM.esquerda}
            x2={largura - MARGEM.direita}
            y1={MARGEM.topo + alturaUtil}
            y2={MARGEM.topo + alturaUtil}
            className="grafico__base"
          />
        </svg>
      </div>

      {foco && (
        <div className="grafico__dica" role="status">
          <strong>{foco.descricao}</strong>
          <span>
            <span className="grafico__marca grafico__marca--primeira" />
            {nomePrimeiro}: {formatMT(foco.primeiro)}
          </span>
          <span>
            <span className="grafico__marca grafico__marca--segunda" />
            {nomeSegundo}: {formatMT(foco.segundo)}
          </span>
        </div>
      )}
    </figure>
  );
}
