# Prompt para refazer a UI do Big Brother

Copie daqui para baixo. Está escrito para ser colado tal e qual, numa sessão nova, com o projeto aberto.

---

## Contexto

Trabalhas na UI do **Big Brother**, um sistema de gestão e vendas de uma bottle store em Moçambique. O código já existe: React + Vite + TypeScript, PWA com funcionamento offline, sem backend: as regras vivem em funcoes no Postgres (Supabase). Tudo em Português de Moçambique, dinheiro em Meticais (`1 234,50 MT`).

**Quem usa, e onde.** Não é um escritório. É um balcão:

- O **vendedor** está de pé, atrás do balcão, com fila à frente. Usa um telemóvel ou tablet, muitas vezes com uma mão, às vezes ao sol. Não é técnico e não vai ler instruções. Repete a mesma operação — registar uma venda — duzentas vezes por dia.
- O **dono** olha para isto duas vezes por dia: de manhã para ver o que falta, à noite para ver o que entrou. Quer números, não gráficos bonitos.
- A internet falha. A aplicação tem de continuar a vender sem rede e sincronizar depois.

**Os trabalhos, por ordem de importância.** Se um deles ficar pior, o trabalho falhou, por bonito que esteja:

1. Registar uma venda de 1 a 3 produtos e dar o troco, sem erros, em menos de 15 segundos e sem sair de um ecrã.
2. Saber, num relance, o que está a acabar.
3. Dar entrada de mercadoria que acabou de chegar.
4. Ver o dia: quanto entrou, quanto se lucrou, o que mais saiu.
5. Cancelar uma venda mal registada, sem apagar nada.

## O que já existe — e não se reinventa

- **Design system em CSS custom properties**: `src/estilos/tokens.css` (cores, espaços, tipografia, raios, sombras), `base.css`, `componentes.css`, `moldura.css`, `ecras.css`. Lê os cinco antes de escrever uma linha de CSS.
- **Catálogo vivo** em `/estilos` (`src/estilos/EcraDeEstilos.tsx`): é onde se vê cada componente isolado. Mantém-no atualizado — qualquer componente novo entra lá.
- **Componentes partilhados** em `src/components/`: `Aviso`, `CabecalhoDePagina`, `Carregando`, `Vazio`, `Modal`, `Paginacao`, `Segmentado`, `BarraDeProporcao`, `GraficoDeBarras`, `Icone`, `Logotipo`, `EstadoDaLigacao`, `LimiteDeErro`, `CampoDeUnidade`.
- **Formatação** em `src/lib/`: `moeda.ts` (`formatMT`), `datas.ts`, `niveis.ts` (stock por extenso: "1 caixa e 3 embalagens"), `unidades.ts`. Nunca formates dinheiro ou datas à mão num componente.
- **Ecrãs** (`src/app/App.tsx`): `/` ponto de venda, `/vendas`, `/produtos`, `/stock`, `/relatorios`, `/utilizadores`, `/entrar`.

## Regras do domínio que a UI não pode contrariar

- O **stock nunca é um campo editável**. Sai de um livro de movimentos. Qualquer ecrã que sugira "corrigir o stock" está a mentir: o caminho é uma entrada ou um ajuste, que fica registado.
- Cada produto tem **1 a 3 níveis de venda** (Caixa, Embalagem, Unidade…), cada um com o seu preço. O preço mostrado é o preço daquele nível inteiro.
- O stock mostra-se **repartido pelos níveis** (`formatarPorNiveis`), nunca só o número cru de unidades base.
- Uma venda cancelada continua a existir, marcada como cancelada, e não conta para o lucro.
- Vender sem rede é normal. Uma venda pendente de sincronização tem de se distinguir de uma venda confirmada, sem alarmar.

## Regras de desenho

**Cor.** Só tokens de `tokens.css`. Nenhum valor de cor literal num componente. Um só acento, usado para a ação principal de cada ecrã e para nada mais. Cinzentos fazem o trabalho; a cor é para o que exige decisão. Vermelho e âmbar só para estado real (sem stock, cancelado, offline), nunca como decoração. Contraste mínimo 4,5:1 em texto e 3:1 em limites de controlos — verifica, não assumas.

**Espaço e tipografia.** Uma escala de espaços e uma de tamanhos de letra, ambas já nos tokens. No máximo quatro tamanhos de letra por ecrã. Alinhamento à esquerda; números em colunas alinhados à direita, com tabular numbers.

**Hierarquia.** Cada ecrã tem **um** assunto, dito num título, e **uma** ação primária visualmente dominante. O resto é secundário ou terciário. Se há dois botões a competir, um deles está errado.

**Toque.** Alvo mínimo 44×44 px. A ação primária fica ao alcance do polegar, em baixo, não no topo. Nada de hover como única forma de descobrir algo — é um ecrã de toque.

**Estados — obrigatórios em cada ecrã, não opcionais.** Para cada um: a carregar (sem saltos de layout: esqueleto com a forma do conteúdo), vazio na primeira vez (diz o que fazer e dá o botão para o fazer), vazio por filtro (diz que o filtro não encontrou nada e oferece limpá-lo), erro (diz o que falhou em Português simples e dá "Tentar outra vez"), sem rede, e sem permissão. Uma falha num pedaço do ecrã não apaga o ecrã.

**Dados.** Tabela larga num telemóvel vira lista de cartões, não scroll horizontal. Toda a coluna de números tem a mesma casa decimal. Nenhum total aparece sem dizer de que período é.

**Feedback.** Depois de uma venda, a confirmação é no ecrã, com o troco em grande, e não um toast que desaparece. Nada de destruir sem confirmação que nomeie o que se vai destruir.

**Formulários.** Etiqueta sempre visível, acima do campo — `placeholder` não é etiqueta. Erro junto do campo, em linguagem que diz como corrigir. Validação ao sair do campo, não a cada letra. Campo cuja razão de existir não é óbvia leva uma linha de ajuda por baixo (ver `CampoDeUnidade`).

**Acessibilidade.** Tudo o que se clica é um `button` ou um `a`. Todo o campo tem `label` ligada. Foco visível. Estado nunca comunicado só por cor. Navegável por teclado de ponta a ponta — o balcão pode ter um teclado numérico.

## Proibido

Gradientes, sombras grandes, vidro, cantos muito redondos, emoji como ícones, ícones de bibliotecas diferentes misturados, animação acima de 200 ms, carrossel, modal sobre modal, spinner que apaga o ecrã todo, `!important`, CSS inline com valores literais, texto em inglês, dinheiro formatado com `Intl.NumberFormat` de moeda, scroll horizontal numa página.

## Como quero que trabalhes

1. **Primeiro, o inventário.** Lê os ficheiros de estilo e os ecrãs atuais e apresenta-me uma tabela: cada ecrã, o seu assunto numa frase, a ação primária, os estados que já tem e os que lhe faltam, e o que está inconsistente com os outros ecrãs. **Não escrevas código nesta fase.** Espera que eu concorde.
2. **Depois, um ecrã de referência.** Faz o ponto de venda de ponta a ponta — todos os estados, telemóvel e desktop — e fica por aí. Mostra-me. É esse ecrã que define o padrão; discutimo-lo uma vez em vez de discutir sete.
3. **Só então os restantes**, um por commit, cada um alinhado com o ecrã de referência. Padrão novo que apareça entra em `componentes.css` e no catálogo `/estilos`, não fica solto no ecrã.
4. **Vê o que fizeste.** Abre a aplicação no browser, a 375 px e a 1440 px, percorre o fluxo e mostra-me o que viste. Não me digas que está bom sem o ter aberto.
5. Testes e `npm run build` a passar antes de dizeres que um ecrã está feito.

## Critério de aceitação

Antes de me entregares, percorre esta lista e responde a cada ponto com o ecrã onde o verificaste:

- [ ] Uma venda de 3 produtos com troco, num telemóvel, sem sair do ecrã e em menos de 15 segundos.
- [ ] Cada ecrã tem um título, uma ação primária e os seis estados.
- [ ] Nenhuma cor, espaço ou tamanho de letra literal fora de `tokens.css`.
- [ ] A 375 px não há scroll horizontal em nenhuma página.
- [ ] Todo o dinheiro passa por `formatMT`, toda a data por `lib/datas`, todo o stock por `lib/niveis`.
- [ ] Modo escuro verificado em todos os ecrãs.
- [ ] Fluxo completo por teclado, com foco sempre visível.
- [ ] Sem rede: vender funciona e vê-se que está pendente.
- [ ] Nada em inglês, nada de stock editável, nenhum total sem período.

## Uma nota sobre feedback

Quando eu disser que não gosto, não refaças tudo. Pergunta-me qual dos cinco trabalhos lá em cima ficou mais difícil, ou aponta-me duas alternativas do mesmo ecrã para eu escolher. "Mais profissional" não é uma instrução que se possa cumprir — ajuda-me a dar-te uma que seja.
