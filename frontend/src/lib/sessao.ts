/**
 * O token da sessão, guardado no dispositivo.
 *
 * Substitui o `lib/supabase.ts`. Aqui não há rede nenhuma de propósito: este
 * módulo é importado pelo cliente da API, e se ele próprio fizesse pedidos
 * ficávamos com uma importação a morder a própria cauda.
 *
 * Guarda-se no `localStorage` e não em memória porque ao balcão a página é
 * recarregada a toda a hora — e ninguém quer reescrever a password por isso.
 */

const CHAVE = 'bottle-store.sessao';

interface SessaoGuardada {
  token: string;
  /** Quando o token deixa de valer, em milissegundos desde a época. */
  expiraEm: number;
}

/**
 * Lê sem nunca atirar.
 *
 * O `localStorage` pode estar bloqueado (janela privada, dados do site
 * limpos), e nesse caso o acesso em si lança. Um ecrã em branco por causa
 * disto seria pior do que pedir a password outra vez.
 */
function ler(): SessaoGuardada | null {
  try {
    const guardado = window.localStorage.getItem(CHAVE);
    if (!guardado) {
      return null;
    }
    const sessao = JSON.parse(guardado) as SessaoGuardada;
    return typeof sessao.token === 'string' && typeof sessao.expiraEm === 'number'
      ? sessao
      : null;
  } catch {
    return null;
  }
}

export function guardarSessao(token: string, expiraEm: string): void {
  try {
    const sessao: SessaoGuardada = { token, expiraEm: new Date(expiraEm).getTime() };
    window.localStorage.setItem(CHAVE, JSON.stringify(sessao));
  } catch {
    // Sem onde guardar, a sessão vive só até a página fechar. É pouco, mas é
    // melhor do que recusar a entrada.
  }
}

export function apagarSessao(): void {
  try {
    window.localStorage.removeItem(CHAVE);
  } catch {
    // Nada a fazer: se não se consegue apagar, também não se tinha guardado.
  }
}

/**
 * O token, se ainda valer.
 *
 * A validade é verificada aqui, no dispositivo, antes de se gastar um pedido:
 * um token expirado só traria um 401 de volta, e a conclusão seria a mesma.
 * Isto não é segurança — quem decide é sempre o backend, que valida a
 * assinatura e a data — é só não perguntar o que já se sabe.
 */
export function tokenValido(): string | null {
  const sessao = ler();
  if (!sessao) {
    return null;
  }
  if (Number.isNaN(sessao.expiraEm) || sessao.expiraEm <= Date.now()) {
    apagarSessao();
    return null;
  }
  return sessao.token;
}

/** Há sessão guardada e dentro da validade? */
export function temSessao(): boolean {
  return tokenValido() !== null;
}
