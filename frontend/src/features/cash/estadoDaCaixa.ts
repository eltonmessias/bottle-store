import type { SessaoDeCaixa } from '../../types/dominio';

/**
 * A caixa está aberta?
 *
 * `null` quer dizer que não se sabe — ainda não chegou resposta, ou não há
 * ligação. A diferença entre "fechada" e "não se sabe" é a que importa: numa
 * loja sem rede, tratar o desconhecido como fechado trancava o balcão por
 * causa da internet, e esta aplicação foi feita para vender sem ela.
 *
 * A hora conta tanto como o estado. O servidor só considera aberta uma caixa
 * com `expires_at > now()`, e este lado tem de dizer o mesmo: a resposta
 * guardada diz "aberta" e continua a dizê-lo depois da hora de fecho, por
 * isso quem olhasse só para o estado deixava vender uma caixa já expirada.
 */
export function caixaEstaAberta(
  sessao: SessaoDeCaixa | undefined | null,
  agora: number = Date.now(),
): boolean | null {
  if (!sessao) {
    return null;
  }
  if (sessao.estado !== 'aberta') {
    return false;
  }
  if (sessao.expiraEm) {
    const fecha = new Date(sessao.expiraEm).getTime();
    if (Number.isFinite(fecha) && fecha <= agora) {
      return false;
    }
  }
  return true;
}
