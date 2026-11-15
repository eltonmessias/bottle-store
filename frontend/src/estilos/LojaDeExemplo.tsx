import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ContextoDeSessao, type Sessao } from '../features/auth/contexto';
import { supabase } from '../lib/supabase';
import { lojaDeExemplo } from './dadosDeExemplo';

/**
 * A aplicação inteira com uma loja inventada, sem sessão e sem servidor.
 *
 * O corte é no `fetch`, e não nas chaves da cache. Foi uma escolha: assim
 * passa-se pela camada que traduz os caminhos em funções do Supabase, pelos
 * hooks e pela cache tal como na loja a sério, e qualquer ecrã novo funciona
 * aqui sem se lhe mexer. Cortar na cache obrigava a saber de cor a chave de
 * cada consulta, e uma chave que mudasse deixava o exemplo a mentir em
 * silêncio.
 *
 * Só em desenvolvimento — a rota não entra na build de produção.
 */

function emJson(corpo: unknown, estado = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * As Edge Functions, fingidas.
 *
 * Dar acesso a alguém é a única coisa da aplicação que não passa pela base —
 * precisa da chave de serviço, e por isso vive numa função do lado do
 * servidor. Aqui responde-se no lugar dela, e o novo perfil entra mesmo na
 * lista: um exemplo em que o botão não faz nada ensina a ignorá-lo.
 */
async function naFuncaoDeExemplo(nome: string, opcoes: RequestInit | undefined): Promise<Response> {
  const corpo = JSON.parse(String(opcoes?.body ?? '{}')) as {
    email?: string;
    nome?: string;
    papel?: 'dono' | 'gerente' | 'caixa';
  };

  if (nome === 'repor-password') {
    return emJson({ ok: true });
  }
  if (nome !== 'criar-utilizador') {
    return emJson({ codigo: 'SEM_EXEMPLO', mensagem: `Não há exemplo para ${nome}.` }, 400);
  }

  const perfis = lojaDeExemplo().RESPOSTAS.listar_perfis as {
    conteudo: unknown[];
    total: number;
  };
  const novo = {
    id: `u${perfis.conteudo.length + 1}`,
    nome: corpo.nome ?? 'Sem nome',
    papel: corpo.papel ?? 'caixa',
    dono: corpo.papel === 'dono',
    ativo: true,
    criadoEm: new Date().toISOString(),
  };
  perfis.conteudo.push(novo);
  perfis.total += 1;
  return emJson(novo, 201);
}

/** O que o Supabase devolveria, se a loja fosse esta. */
async function responder(url: string, opcoes: RequestInit | undefined): Promise<Response | null> {
  const chamada = url.match(/\/rest\/v1\/rpc\/([a-z_]+)/i);
  if (chamada?.[1]) {
    const nome = chamada[1];
    let resposta = lojaDeExemplo().RESPOSTAS[nome];
    if (
      nome === 'sessao_de_caixa' &&
      new URLSearchParams(window.location.search).get('caixa') === 'fechada'
    ) {
      resposta = {
        id: null,
        estado: 'fechada',
        abertaPor: null,
        abertaEm: null,
        expiraEm: null,
        fechadaPor: 'Dona da loja',
        fechadaEm: new Date().toISOString(),
        nota: null,
      };
    }
    if (resposta === undefined) {
      // Uma função sem resposta inventada é um erro visível, e não uma lista
      // vazia que se confunde com "a loja ainda não tem nada".
      return emJson(
        {
          code: 'P0001',
          hint: 'SEM_EXEMPLO',
          message: `A loja de exemplo não sabe responder a ${nome}.`,
        },
        400,
      );
    }
    return emJson(resposta);
  }

  const funcao = url.match(/\/functions\/v1\/([a-z-]+)/i);
  if (funcao?.[1]) {
    return naFuncaoDeExemplo(funcao[1], opcoes);
  }

  // O login não é daqui: a sessão vem do contexto, logo abaixo.
  if (/\/auth\/v1\//.test(url)) {
    return emJson({});
  }
  return null;
}

/**
 * Uma sessão que o `pedir` aceite.
 *
 * Todos os pedidos param antes de sair se não houver sessão — é de propósito,
 * para não se esperar por um 401 que já se sabe. Aqui não há entrada nenhuma,
 * por isso responde-se à pergunta em vez de inventar um token no armazenamento
 * do browser, que o cliente ainda tentaria renovar.
 */
function responderQueHaSessao(): void {
  const auth = supabase.auth as unknown as {
    getSession: () => Promise<{ data: { session: unknown }; error: null }>;
  };
  auth.getSession = async () => ({
    data: { session: { access_token: 'exemplo', user: { id: lojaDeExemplo().EU.id } } },
    error: null,
  });
}

let ligado = false;

/**
 * Põe-se à frente do `fetch` uma vez só.
 *
 * Tudo o que não seja do Supabase segue para o `fetch` verdadeiro — os
 * módulos do Vite, por exemplo, que passam por aqui.
 */
function ligarAoFetch(): void {
  if (ligado) {
    return;
  }
  ligado = true;
  responderQueHaSessao();

  const verdadeiro = window.fetch.bind(window);
  window.fetch = async (entrada, opcoes) => {
    const url =
      typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const inventada = await responder(url, opcoes);
    return inventada ?? verdadeiro(entrada, opcoes);
  };
}

/**
 * O exemplo responde ao endereço.
 *
 * `?papel=caixa&caixa=fechada` mostra o que vê quem só tem o balcão quando a
 * caixa está fechada. Sem isto, um estado que é regra na loja — a caixa
 * fecha todos os dias — não havia maneira de o ver sem mudar código.
 */
function sessaoDeExemplo(): Sessao {
  const papel = new URLSearchParams(window.location.search).get('papel');
  const perfil = lojaDeExemplo().EU;

  return {
    aCarregar: false,
    autenticado: true,
    perfil:
      papel === 'caixa' || papel === 'gerente'
        ? { ...perfil, papel, dono: false, nome: papel === 'caixa' ? 'Jorge' : 'Elsa' }
        : perfil,
    erroDeAcesso: null,
    entrar: async () => {},
    sair: async () => {},
  };
}

export function LojaDeExemplo({ children }: { children: ReactNode }) {
  const [montado] = useState(() => {
    ligarAoFetch();
    return {
      cache: new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 30_000 } },
      }),
      sessao: sessaoDeExemplo(),
    };
  });

  return (
    <QueryClientProvider client={montado.cache}>
      <ContextoDeSessao.Provider value={montado.sessao}>{children}</ContextoDeSessao.Provider>
    </QueryClientProvider>
  );
}
