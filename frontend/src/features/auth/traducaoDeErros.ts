/**
 * A mensagem a mostrar quando a entrada falha.
 *
 * Antes isto traduzia o inglês do Supabase. Agora o backend já responde em
 * Português, com uma mensagem pronta a mostrar — por isso o trabalho desta
 * função passou a ser outro: tratar do que o backend não chega a dizer, que é
 * a falta de ligação.
 */
export function traduzirErroDeLogin(mensagem: string): string {
  const original = mensagem.toLowerCase();

  if (
    original.includes('sem ligação') ||
    original.includes('failed to fetch') ||
    original.includes('network')
  ) {
    return 'Sem ligação ao servidor. Verifique a rede e tente outra vez.';
  }
  // O backend manda a mensagem certa (email ou password errados, demasiadas
  // tentativas, acesso retirado, loja suspensa): mostra-se tal como vem.
  return mensagem;
}
