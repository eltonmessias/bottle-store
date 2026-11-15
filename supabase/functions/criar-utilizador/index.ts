// Dar acesso a alguem.
//
// Esta e a unica coisa da aplicacao que nao se consegue fazer com a chave
// anonima: criar uma conta no auth.users exige a chave de servico, que passa
// por cima de todas as politicas. No telemovel, ela acabava no aparelho de
// quem esta ao balcao -- e quem a tiver ve e muda tudo, de todas as lojas.
// Por isso esta funcao existe: a chave fica aqui, do lado de dentro.
//
// Duas verificacoes, e a ordem importa:
//
//   Primeiro confirma-se, com o token de quem pediu, que ele e dono. Isso e
//   feito pela base, chamando a funcao eu() com a chave anonima e o token
//   dele -- nao se acredita no que o corpo do pedido diz ser.
//
//   So depois se usa a chave de servico, e so para o que ela e precisa.
//
// Se a ordem fosse ao contrario, bastava chamar esta funcao com um token de
// caixa para criar um dono.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CHAVE_ANONIMA = Deno.env.get('SUPABASE_ANON_KEY')!;
const CHAVE_DE_SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const MINIMO_DA_PASSWORD = 10;

interface Pedido {
  email?: string;
  password?: string;
  nome?: string;
  papel?: 'dono' | 'gerente' | 'caixa';
}

// O browser pergunta antes de chamar.
//
// O `functions.invoke` manda `Authorization`, `apikey` e `Content-Type`, e com
// cabecalhos destes o browser faz primeiro um OPTIONS. Sem resposta a esse
// OPTIONS -- e sem os cabecalhos de origem na resposta a serio -- a chamada
// nunca chega ca dentro: o browser recusa-a sozinho, antes de sair.
//
// A origem e `*` de proposito: esta funcao nao abre nada por si. Quem a chama
// tem de trazer o token de alguem que e dono da loja, e sem esse token a
// resposta e a mesma de sempre. A app e um PWA que pode estar servido de
// varios sitios, e fixar uma origem era trocar um problema real por uma lista
// para manter a mao.
//
// A lista de cabecalhos permitidos e devolvida a partir do que o browser
// pergunta, e nao escrita a mao. Uma lista a mao fica desactualizada em
// silencio: basta a biblioteca passar a mandar mais um cabecalho e o browser
// recusa o pedido sozinho -- nao chega ca nada, nao aparece nada nos logs, e
// a app so sabe que "falhou". Devolver o que foi pedido nao abre nada: quem
// chama continua a precisar do token de um dono.
function cabecalhosDeOrigem(pedidoHttp?: Request): Record<string, string> {
  const pedidos = pedidoHttp?.headers.get('Access-Control-Request-Headers');
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': pedidos ?? 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
  };
}

const CABECALHOS_DE_ORIGEM = cabecalhosDeOrigem();

function resposta(corpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status: estado,
    headers: { ...CABECALHOS_DE_ORIGEM, 'Content-Type': 'application/json' },
  });
}

function recusar(codigo: string, mensagem: string, estado = 400): Response {
  return resposta({ codigo, mensagem }, estado);
}

const PAPEIS: Record<string, string> = {
  dono: 'owner',
  gerente: 'manager',
  caixa: 'cashier',
};

// O que rebenta tambem tem de ser legivel.
//
// Uma excecao que escape daqui sai como um 500 da plataforma, com um corpo
// que nao tem {codigo, mensagem} -- e a app, que procura a mensagem ai, fica
// com "nao foi possivel completar a operacao" e mais nada. Um erro que nao se
// consegue ler custa mais do que o erro.
Deno.serve(async (pedidoHttp) => {
  try {
    return await tratar(pedidoHttp);
  } catch (causa) {
    return recusar(
      'ERRO_INESPERADO',
      `A função falhou: ${causa instanceof Error ? causa.message : String(causa)}`,
      500,
    );
  }
});

async function tratar(pedidoHttp: Request): Promise<Response> {
  if (pedidoHttp.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cabecalhosDeOrigem(pedidoHttp) });
  }
  if (pedidoHttp.method !== 'POST') {
    return recusar('METODO_INVALIDO', 'Use POST.', 405);
  }

  const autorizacao = pedidoHttp.headers.get('Authorization');
  if (!autorizacao) {
    return recusar('NAO_AUTENTICADO', 'Precisa de iniciar sessão.', 401);
  }

  // Quem pediu, visto pela base e com as politicas dele a valer.
  const comoEle = createClient(URL_SUPABASE, CHAVE_ANONIMA, {
    global: { headers: { Authorization: autorizacao } },
  });

  const { data: quem, error: erroDeQuem } = await comoEle.rpc('eu');
  if (erroDeQuem) {
    return recusar('NAO_AUTENTICADO', 'Precisa de iniciar sessão.', 401);
  }
  if (!quem || quem.dono !== true) {
    return recusar('SEM_PERMISSAO', 'Só o dono dá acesso a alguém.', 403);
  }
  if (!quem.loja?.id) {
    return recusar('SEM_LOJA', 'A sua conta não está ligada a nenhuma loja.', 403);
  }

  let corpo: Pedido;
  try {
    corpo = await pedidoHttp.json();
  } catch {
    return recusar('VALIDACAO', 'O pedido não traz dados.');
  }

  const email = corpo.email?.trim().toLowerCase() ?? '';
  const password = corpo.password ?? '';
  const nome = corpo.nome?.trim() ?? '';
  const papel = PAPEIS[corpo.papel ?? 'caixa'];

  if (!email.includes('@')) {
    return recusar('VALIDACAO', 'O email não parece válido.');
  }
  if (password.length < MINIMO_DA_PASSWORD) {
    return recusar('VALIDACAO',
      `A password tem de ter pelo menos ${MINIMO_DA_PASSWORD} caracteres.`);
  }
  if (!nome) {
    return recusar('VALIDACAO', 'O nome a mostrar é obrigatório.');
  }
  if (!papel) {
    return recusar('VALIDACAO', `Papel desconhecido: ${corpo.papel}.`);
  }

  const comoServico = createClient(URL_SUPABASE, CHAVE_DE_SERVICO, {
    auth: { persistSession: false },
  });

  // email_confirm: a conta nasce confirmada. O dono deu a password em mao a
  // quem vai usar; mandar o caixa confirmar um email que talvez nao tenha era
  // tranca-lo de fora.
  const { data: criado, error: erroDeCriar } = await comoServico.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (erroDeCriar) {
    const jaExiste = erroDeCriar.message.toLowerCase().includes('already');
    return recusar(
      jaExiste ? 'EMAIL_EM_USO' : 'ERRO_AO_CRIAR',
      jaExiste
        ? 'Já existe uma conta com este email.'
        // Quem chega aqui e o dono da loja, e ja foi confirmado como tal.
        // Esconder-lhe a razao so lhe tira a hipotese de a resolver.
        : `Não foi possível criar a conta: ${erroDeCriar.message}`,
      jaExiste ? 409 : 400,
    );
  }

  // Sem erro e sem utilizador nao acontece; mas para o TypeScript o `criado`
  // continua a poder ser nulo, e ler `criado.user` sem isto e um erro de
  // tipos. O editor do painel verifica os tipos antes de publicar, por isso um
  // erro destes nao da um aviso -- impede a funcao de ir.
  if (!criado?.user) {
    return recusar('ERRO_AO_CRIAR', 'A conta não chegou a ser criada. Tente outra vez.');
  }

  const { data: linha, error: erroDaLinha } = await comoServico
    .from('users')
    .insert({
      id: criado.user.id,
      tenant_id: quem.loja?.id,
      name: nome,
      role: papel,
      email,
      active: true,
    })
    .select('id, name, role, active, email, created_at')
    .single();

  if (erroDaLinha || !linha) {
    // A conta ficou no Auth sem linha na loja: inutil, e a ocupar o email.
    // Desfaz-se, senao o dono tenta outra vez e leva EMAIL_EM_USO por uma
    // conta que ninguem consegue usar.
    await comoServico.auth.admin.deleteUser(criado.user.id);
    return recusar(
      'ERRO_AO_CRIAR',
      `A conta foi criada mas não ficou ligada à loja: ${erroDaLinha?.message ?? 'sem linha'}`,
    );
  }

  return resposta({
    id: linha.id,
    nome: linha.name,
    papel: corpo.papel ?? 'caixa',
    dono: papel === 'owner',
    ativo: linha.active,
    email: linha.email,
    criadoEm: linha.created_at,
  }, 201);
}
