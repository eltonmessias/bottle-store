/** As mensagens do Supabase vêm em inglês; ao balcão têm de estar em Português. */
export function traduzirErroDeLogin(mensagem: string): string {
  const original = mensagem.toLowerCase();

  if (original.includes('invalid login credentials')) {
    return 'Email ou password errados.';
  }
  if (original.includes('email not confirmed')) {
    return 'Esta conta ainda não confirmou o email.';
  }
  if (original.includes('too many requests') || original.includes('rate limit')) {
    return 'Demasiadas tentativas. Espere um momento e tente outra vez.';
  }
  if (original.includes('failed to fetch') || original.includes('network')) {
    return 'Sem ligação. Verifique a internet e tente outra vez.';
  }
  return 'Não foi possível iniciar sessão. Tente outra vez.';
}
