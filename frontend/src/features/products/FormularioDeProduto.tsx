import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Aviso } from '../../components/Aviso';
import { CampoDeEscolha } from '../../components/CampoDeEscolha';
import { CampoDeUnidade } from '../../components/CampoDeUnidade';
import { mensagemDoErro } from '../../lib/api';
import {
  aoA,
  NOMES_DE_NIVEL,
  niveisQueNaoBatemCerto,
  plural,
  quantos,
} from '../../lib/unidades';
import type { Produto, ProdutoParaGravar } from '../../types/dominio';
import { useCategorias } from './useCategorias';

/** Um produto vende-se de 1 a 3 maneiras: à unidade, à caixa, ao maço. */
const MAXIMO_DE_NIVEIS = 3;

const nivel = z.object({
  id: z.string().optional(),
  nome: z.string().trim().min(1, 'Diga como vende este produto.'),
  fatorBase: z.coerce
    .number({ message: 'Escreva quantas unidades leva, em número.' })
    .gt(0, 'Tem de levar mais do que zero.'),
  precoCompra: z.coerce
    .number({ message: 'O preço de compra tem de ser um número.' })
    .min(0, 'O preço de compra não pode ser negativo.'),
  precoVenda: z.coerce
    .number({ message: 'O preço de venda tem de ser um número.' })
    .min(0, 'O preço de venda não pode ser negativo.'),
});

const esquema = z
  .object({
    nome: z.string().trim().min(1, 'O nome do produto é obrigatório.'),
    categoriaId: z.string().optional(),
    unidadeBase: z.string().trim().min(1, 'A unidade base é obrigatória.'),
    stockInicial: z.coerce.number().min(0, 'O stock inicial não pode ser negativo.'),
    stockMinimo: z.coerce.number().min(0, 'O stock mínimo não pode ser negativo.'),
    niveis: z
      .array(nivel)
      .min(1, 'Um produto tem de ter entre 1 e 3 níveis de venda.')
      .max(MAXIMO_DE_NIVEIS, 'Um produto tem de ter entre 1 e 3 níveis de venda.'),
  })
  .refine(
    (valores) => {
      const nomes = valores.niveis.map((item) => item.nome.trim().toLowerCase());
      return new Set(nomes).size === nomes.length;
    },
    { message: 'Há dois níveis com o mesmo nome.', path: ['niveis', 'root'] },
  );

type Campos = z.input<typeof esquema>;

function valoresIniciais(produto?: Produto): Campos {
  if (!produto) {
    return {
      nome: '',
      categoriaId: '',
      unidadeBase: 'unidade',
      stockInicial: 0,
      stockMinimo: 0,
      niveis: [{ nome: 'Unidade', fatorBase: 1, precoCompra: 0, precoVenda: 0 }],
    };
  }
  return {
    nome: produto.nome,
    categoriaId: produto.categoriaId ?? '',
    unidadeBase: produto.unidadeBase,
    stockInicial: produto.stockInicial,
    stockMinimo: produto.stockMinimo,
    niveis: produto.niveis.map((item) => ({
      id: item.id,
      nome: item.nome,
      fatorBase: item.fatorBase,
      precoCompra: item.precoCompra,
      precoVenda: item.precoVenda,
    })),
  };
}

/**
 * Criar ou editar um produto.
 *
 * O stock inicial só se escreve ao criar: mexer nele depois moveria o stock de
 * todo o histórico. Para corrigir stock há o ajuste, que fica no ledger.
 */
export function FormularioDeProduto({
  produto,
  aGravar,
  erro,
  aoGravar,
  aoCancelar,
}: {
  produto?: Produto;
  aGravar: boolean;
  erro: unknown;
  aoGravar: (produto: ProdutoParaGravar) => void;
  aoCancelar: () => void;
}) {
  const { data: categorias } = useCategorias();

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Campos>({
    resolver: zodResolver(esquema),
    defaultValues: valoresIniciais(produto),
  });

  const { fields, append, remove } = useFieldArray({ control, name: 'niveis' });

  /*
   * Aviso, não recusa: a loja é que sabe o que vende. Mas uma Caixa que
   * vale menos do que uma Unidade entrou com as contas ao contrário, e
   * isso faz o stock contar para o lado errado sem ninguém dar por ela.
   */
  const niveis = useWatch({ control, name: 'niveis' });

  /**
   * A unidade que a pessoa escolheu, para as perguntas usarem a palavra dela.
   *
   * É o que faz o formulário explicar-se: "Quantas garrafas leva" em vez de
   * "Vale (unidades base)". Enquanto não escolher nada vale "unidade", que é
   * o que o campo já mostra por omissão — assim as perguntas nunca ficam com
   * um buraco no meio da frase.
   */
  const unidadeEscolhida = (useWatch({ control, name: 'unidadeBase' }) || 'unidade').trim();
  const avisos = niveisQueNaoBatemCerto(
    (niveis ?? []).map((nivel) => ({
      nome: String(nivel?.nome ?? ''),
      fatorBase: Number(nivel?.fatorBase ?? 0),
    })),
  );

  function submeter(campos: Campos) {
    const valores = esquema.parse(campos);
    aoGravar({
      nome: valores.nome,
      categoriaId: valores.categoriaId ? valores.categoriaId : null,
      unidadeBase: valores.unidadeBase,
      stockInicial: valores.stockInicial,
      stockMinimo: valores.stockMinimo,
      niveis: valores.niveis.map((item, posicao) => ({
        ...item,
        // O maior nível aparece primeiro: a ordem desce ao longo da lista.
        ordem: valores.niveis.length - posicao,
      })),
    });
  }

  return (
    <form className="formulario" onSubmit={handleSubmit(submeter)} noValidate>
      <label className="campo">
        <span className="campo__etiqueta">Nome do produto</span>
        <input {...register('nome')} autoFocus aria-invalid={Boolean(errors.nome)} />
        {errors.nome && <span className="campo__erro">{errors.nome.message}</span>}
      </label>

      <div className="formulario__par">
        <label className="campo">
          <span className="campo__etiqueta">Categoria</span>
          <select {...register('categoriaId')}>
            <option value="">Sem categoria</option>
            {(categorias?.conteudo ?? []).map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </label>

        <Controller
          name="unidadeBase"
          control={control}
          render={({ field }) => (
            <CampoDeUnidade
              valor={field.value ?? ''}
              erro={errors.unidadeBase?.message}
              aoMudar={field.onChange}
            />
          )}
        />
      </div>

      <div className="formulario__par">
        <label className="campo">
          <span className="campo__etiqueta">
            {quantos(unidadeEscolhida)} {plural(unidadeEscolhida)} tem agora
            {produto && ' (não se muda por aqui)'}
          </span>
          <input
            {...register('stockInicial')}
            type="number"
            min={0}
            step="0.001"
            disabled={Boolean(produto)}
            aria-invalid={Boolean(errors.stockInicial)}
          />
          {errors.stockInicial && (
            <span className="campo__erro">{errors.stockInicial.message}</span>
          )}
        </label>

        <label className="campo">
          <span className="campo__etiqueta">
            Avisar quando sobrarem menos de ({plural(unidadeEscolhida)})
          </span>
          <input
            {...register('stockMinimo')}
            type="number"
            min={0}
            step="0.001"
            aria-invalid={Boolean(errors.stockMinimo)}
          />
          {errors.stockMinimo && <span className="campo__erro">{errors.stockMinimo.message}</span>}
        </label>
      </div>

      <fieldset className="formulario__seccao">
        <legend className="campo__etiqueta">Como vende este produto</legend>
        <p className="campo__dica">
          Uma linha por cada maneira de vender, até três. Exemplo: conta o stock em{' '}
          <strong>{plural(unidadeEscolhida)}</strong> e vende {aoA(unidadeEscolhida)}{' '}
          <strong>{unidadeEscolhida}</strong> (leva 1) e à <strong>Caixa</strong>{' '}
          (leva 24). Quem compra uma caixa leva 24 {plural(unidadeEscolhida)}, e o
          stock desce 24.
        </p>

        {fields.map((campo, posicao) => (
          <div key={campo.id} className="nivel-campo">
            <Controller
              name={`niveis.${posicao}.nome`}
              control={control}
              render={({ field }) => (
                <CampoDeEscolha
                  etiqueta="Vende como"
                  opcoes={NOMES_DE_NIVEL}
                  valor={field.value ?? ''}
                  erro={errors.niveis?.[posicao]?.nome?.message}
                  etiquetaLivre={`Escreva a ${posicao + 1}.ª maneira de vender`}
                  exemploLivre="ex.: Fardo"
                  aoMudar={field.onChange}
                />
              )}
            />

            <label className="campo">
              <span className="campo__etiqueta">
                {quantos(unidadeEscolhida)} {plural(unidadeEscolhida)} leva
              </span>
              <input
                {...register(`niveis.${posicao}.fatorBase`)}
                type="number"
                min={0}
                step="0.001"
                aria-invalid={Boolean(errors.niveis?.[posicao]?.fatorBase)}
              />
            </label>

            <label className="campo">
              <span className="campo__etiqueta">Preço de compra (MT)</span>
              <input
                {...register(`niveis.${posicao}.precoCompra`)}
                type="number"
                min={0}
                step="0.01"
                aria-invalid={Boolean(errors.niveis?.[posicao]?.precoCompra)}
              />
            </label>

            <label className="campo">
              <span className="campo__etiqueta">Preço de venda (MT)</span>
              <input
                {...register(`niveis.${posicao}.precoVenda`)}
                type="number"
                min={0}
                step="0.01"
                aria-invalid={Boolean(errors.niveis?.[posicao]?.precoVenda)}
              />
            </label>

            {fields.length > 1 && (
              <button
                type="button"
                className="botao botao--discreto"
                onClick={() => remove(posicao)}
              >
                Remover esta maneira
              </button>
            )}

            {errors.niveis?.[posicao] && (
              <span className="campo__erro">
                {errors.niveis[posicao]?.nome?.message ??
                  errors.niveis[posicao]?.fatorBase?.message ??
                  errors.niveis[posicao]?.precoCompra?.message ??
                  errors.niveis[posicao]?.precoVenda?.message}
              </span>
            )}
          </div>
        ))}

        {/* Um erro do conjunto dos níveis (ex.: nomes repetidos) fica em .root. */}
        {(errors.niveis?.root?.message ?? errors.niveis?.message) && (
          <span className="campo__erro">
            {errors.niveis?.root?.message ?? errors.niveis?.message}
          </span>
        )}

        {fields.length < MAXIMO_DE_NIVEIS && (
          <button
            type="button"
            className="botao"
            onClick={() => append({ nome: '', fatorBase: 1, precoCompra: 0, precoVenda: 0 })}
          >
            Juntar outra maneira
          </button>
        )}
      </fieldset>

      {avisos.length > 0 && (
        <Aviso tipo="alerta">
          {avisos.map((aviso) => (
            <span key={aviso}>{aviso}</span>
          ))}
        </Aviso>
      )}

      {erro ? <Aviso tipo="erro">{mensagemDoErro(erro)}</Aviso> : null}

      <div className="formulario__botoes">
        <button type="button" className="botao" onClick={aoCancelar} disabled={aGravar}>
          Cancelar
        </button>
        <button type="submit" className="botao botao--principal" disabled={aGravar}>
          {aGravar ? 'A guardar…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
