import { useState } from 'react';
import { Aviso } from '../../components/Aviso';
import { mensagemDoErro } from '../../lib/api';
import { formatarQuantidade, paraNumero } from '../../lib/moeda';
import { formatarPorNiveis } from '../../lib/niveis';
import type { MovimentoParaGravar, Produto } from '../../types/dominio';

/**
 * Entrada de mercadoria ou ajuste de stock.
 *
 * Escolhe-se o nível em que a mercadoria chega (compra-se à caixa) e o ecrã
 * mostra, antes de gravar, quantas unidades base isso dá.
 */
export function FormularioDeEntrada({
  produto,
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  produto: Produto;
  aGravar: boolean;
  erro: unknown;
  aoGravar: (movimento: Omit<MovimentoParaGravar, 'id'>) => void;
  aoCancelar: () => void;
}) {
  const [tipo, setTipo] = useState<'entrada' | 'ajuste'>('entrada');
  const [nivelId, setNivelId] = useState<string>(produto.niveis[0]?.id ?? '');
  const [quantidade, setQuantidade] = useState('');
  const [nota, setNota] = useState('');

  const nivel = produto.niveis.find((candidato) => candidato.id === nivelId);
  const fator = nivel?.fatorBase ?? 1;
  const emUnidadesBase = paraNumero(quantidade) * fator;
  const stockDepois = produto.stockAtual + emUnidadesBase;

  const ajusteAbaixoDeZero = stockDepois < 0;
  const quantidadeInvalida =
    paraNumero(quantidade) === 0 || (tipo === 'entrada' && paraNumero(quantidade) < 0);

  function submeter(evento: React.FormEvent) {
    evento.preventDefault();
    if (quantidadeInvalida || ajusteAbaixoDeZero) {
      return;
    }
    aoGravar({
      produtoId: produto.id,
      tipo,
      nivelId: nivelId || null,
      quantidade: paraNumero(quantidade),
      nota: nota.trim() || null,
    });
  }

  return (
    <form className="formulario" onSubmit={submeter} noValidate>
      <p className="formulario__nota">
        {produto.nome} · stock atual {formatarQuantidade(produto.stockAtual)} {produto.unidadeBase}
      </p>

      <fieldset className="formas">
        <legend className="campo__etiqueta">Tipo</legend>
        <div className="formas__botoes">
          <button
            type="button"
            className={tipo === 'entrada' ? 'botao botao--principal' : 'botao'}
            aria-pressed={tipo === 'entrada'}
            onClick={() => setTipo('entrada')}
          >
            Entrada
          </button>
          <button
            type="button"
            className={tipo === 'ajuste' ? 'botao botao--principal' : 'botao'}
            aria-pressed={tipo === 'ajuste'}
            onClick={() => setTipo('ajuste')}
          >
            Ajuste
          </button>
        </div>
      </fieldset>

      <label className="campo">
        <span className="campo__etiqueta">Entrou como</span>
        <select value={nivelId} onChange={(evento) => setNivelId(evento.target.value)}>
          {produto.niveis.map((candidato) => (
            <option key={candidato.id} value={candidato.id}>
              {candidato.nome} (= {formatarQuantidade(candidato.fatorBase)} {produto.unidadeBase})
            </option>
          ))}
          <option value="">Unidades base</option>
        </select>
      </label>

      <label className="campo">
        <span className="campo__etiqueta">
          Quantidade {tipo === 'ajuste' && '(negativa para retirar)'}
        </span>
        <input
          type="number"
          step="0.001"
          inputMode="decimal"
          value={quantidade}
          placeholder="0"
          autoFocus
          onChange={(evento) => setQuantidade(evento.target.value)}
          aria-invalid={quantidadeInvalida || ajusteAbaixoDeZero}
        />
      </label>

      {quantidade !== '' && !quantidadeInvalida && (
        <p className="formulario__nota">
          {emUnidadesBase >= 0 ? 'Entram' : 'Saem'}{' '}
          <strong>
            {formatarQuantidade(Math.abs(emUnidadesBase))} {produto.unidadeBase}
          </strong>
          . O stock fica em <strong>{formatarPorNiveis(stockDepois, produto)}</strong>.
        </p>
      )}

      {ajusteAbaixoDeZero && (
        <Aviso tipo="erro">O stock não pode ficar negativo. Reduza a quantidade.</Aviso>
      )}

      <label className="campo">
        <span className="campo__etiqueta">Nota (opcional)</span>
        <input
          value={nota}
          maxLength={200}
          placeholder="compra na distribuidora"
          onChange={(evento) => setNota(evento.target.value)}
        />
      </label>

      {erro ? <Aviso tipo="erro">{mensagemDoErro(erro)}</Aviso> : null}

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button
          type="submit"
          className="botao botao--principal"
          disabled={aGravar || quantidadeInvalida || ajusteAbaixoDeZero}
        >
          {aGravar ? 'A registar…' : 'Registar'}
        </button>
      </div>
    </form>
  );
}
