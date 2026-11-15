// Repor a password de alguem da loja.
//
// O dono faz isto quando o caixa se esquece da password. Como criar a conta,
// precisa da chave de servico -- mudar a password de outra pessoa nao e algo
// que a chave anonima possa fazer, e e bom que nao seja.
//
// A verificacao que importa nao e so "quem pede e dono": e tambem "a pessoa
// a quem se muda a password e desta loja". Sem a segunda, um dono mudava a
// password a um dono de outra loja -- a chave de servico nao conhece
// fronteiras entre lojas, e aqui e a funcao que as tem de impor.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const URL_SUPABASE = Deno.env.get('SUPABASE_URL')!;
const CHAVE_ANONIMA = Deno.env.get('SUPABASE_ANON_KEY')!;
const CHAVE_DE_SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const MINIMO_DA_PASSWORD = 10;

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

Deno.serve(async (pedidoHttp) => {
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

  const comoEle = createClient(URL_SUPABASE, CHAVE_ANONIMA, {
    global: { headers: { Authorization: autorizacao } },
  });

  const { data: quem, error: erroDeQuem } = await comoEle.rpc('eu');
  if (erroDeQuem || !quem) {
    return recusar('NAO_AUTENTICADO', 'Precisa de iniciar sessão.', 401);
  }
  if (quem.dono !== true) {
    return recusar('SEM_PERMISSAO', 'Só o dono repõe passwords.', 403);
  }

  let corpo: { utilizadorId?: string; password?: string };
  try {
    corpo = await pedidoHttp.json();
  } catch {
    return recusar('VALIDACAO', 'O pedido não traz dados.');
  }

  const alvo = corpo.utilizadorId ?? '';
  const password = corpo.password ?? '';

  if (!alvo) {
    return recusar('VALIDACAO', 'Falta dizer a quem.');
  }
  if (password.length < MINIMO_DA_PASSWORD) {
    return recusar('VALIDACAO',
      `A password tem de ter pelo menos ${MINIMO_DA_PASSWORD} caracteres.`);
  }

  // A pessoa tem de ser desta loja. Esta leitura e feita com o token do dono,
  // de proposito: as politicas dele so lhe mostram a equipa da loja dele, por
  // isso um id de outra loja nao aparece e a resposta e a mesma que para um id
  // que nao existe. Feita com a chave de servico, isto via tudo.
  const { data: equipa, error: erroDaEquipa } = await comoEle.rpc('listar_perfis');
  if (erroDaEquipa) {
    return recusar('SEM_PERMISSAO', 'Só o dono repõe passwords.', 403);
  }
  const eDaLoja = (equipa?.conteudo ?? []).some(
    (p: { id: string }) => p.id === alvo,
  );
  if (!eDaLoja) {
    return recusar('NAO_ENCONTRADO', 'Essa pessoa não é da sua loja.', 404);
  }

  const comoServico = createClient(URL_SUPABASE, CHAVE_DE_SERVICO, {
    auth: { persistSession: false },
  });

  const { error } = await comoServico.auth.admin.updateUserById(alvo, { password });
  if (error) {
    return recusar('ERRO_AO_REPOR',
      'Não foi possível mudar a password. Tente outra vez.');
  }

  return resposta({ ok: true });
});
