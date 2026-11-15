# Pôr a app online na Vercel

A aplicação é só ficheiros: HTML, JavaScript e folhas de estilo. Não há servidor nenhum
para manter de pé — quem guarda os dados e impõe as regras é o Supabase, e já está
montado. Pôr isto online é entregar a pasta construída a quem a sirva, e a Vercel faz isso
de graça e com HTTPS, que é condição para a app se poder instalar no telemóvel.

O `frontend/vercel.json` já traz tudo o que a Vercel precisa de saber. Ficam-te três
coisas: ligar o repositório, dizer onde está a app, e preencher duas variáveis.

---

## 1. Ligar o repositório

Em [vercel.com](https://vercel.com), entra com a conta do GitHub e escolhe **Add New →
Project**. Aparece a lista dos teus repositórios; escolhe este.

---

## 2. Dizer onde está a app

No ecrã de configuração, antes de carregares em *Deploy*:

**Root Directory** → carrega em *Edit* e escolhe a pasta **`frontend`**.

É o único campo que tens mesmo de mudar. O repositório tem a app dentro de `frontend/` e,
sem isto, a Vercel procura-a na raiz e não encontra nada. O comando de construção, a pasta
de saída e o encaminhamento das rotas saem do `vercel.json`.

---

## 3. As duas variáveis

Ainda nesse ecrã, abre **Environment Variables** e põe estas duas, com os mesmos valores
que tens em `frontend/.env.local`:

| Nome | Onde está |
|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → API |
| `VITE_SUPABASE_ANON_KEY` | a chave *publishable* (ou *anon*), na mesma página |

Deixa-as marcadas para **Production, Preview e Development**.

**Estas duas são públicas.** Vão dentro do pacote que o telemóvel descarrega, e é assim que
tem de ser: não dão acesso a nada por si. Quem decide o que cada pessoa vê e faz são as
políticas do Supabase e as funções, que olham para quem está autenticado.

**A chave secreta não vem para aqui.** Ela passa por cima de todas as políticas. Vive nos
segredos das Edge Functions, que o Supabase preenche sozinho.

> As variáveis entram no pacote **na altura em que ele é construído**, não quando alguém
> abre a página. Mudar uma delas obriga a publicar outra vez — em *Deployments*, no `···`
> da última, **Redeploy**. Se te esqueceres delas, a app abre com *"A aplicação não
> arrancou"* e diz-te isto mesmo.

Carrega em **Deploy**. Ao fim de um minuto tens um endereço `....vercel.app`.

---

## 4. Dizer ao Supabase qual é a morada

No painel do Supabase: **Authentication → URL Configuration**.

Põe o endereço da Vercel em **Site URL**, e acrescenta-o também em **Redirect URLs**. É
daqui que saem as ligações que o Supabase mete nos emails que envia; sem isto apontam para
`localhost`, que só existe na tua máquina.

---

## 5. Experimentar

Abre o endereço no telemóvel e entra. Confere três coisas, que são as que costumam partir:

1. **Um endereço fundo.** Escreve `.../vendas` directamente na barra. Tem de abrir a
   aplicação, não um erro 404 — é para isso que serve a regra de reencaminhamento do
   `vercel.json`, porque as rotas são decididas no telemóvel e não no servidor.
2. **Instalar.** No menu do browser, *Adicionar ao ecrã principal*. A app abre sem barra de
   endereço e funciona sem rede, com as vendas a ficarem em fila.
3. **Uma venda offline.** Põe o telemóvel em modo de voo, regista uma venda, volta a ligar.
   Ela sobe sozinha.

---

## O que muda a partir daqui

Cada vez que enviares código para o `main`, a Vercel constrói e publica sozinha. Um ramo ou
um pull request ganha um endereço próprio para experimentar, que usa o mesmo Supabase — o
que quer dizer que uma venda feita nesse endereço é uma venda a sério, na loja a sério.

E qualquer pessoa com o endereço chega à página de entrada. É suposto: sem email e password
de alguém com acesso à loja, não passa daí.
