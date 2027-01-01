// Confirmação de e-mail no cadastro: pequenos ajudantes usados pelas telas.

/** Segundos que o botão "Reenviar" fica desligado depois de um envio (o servidor ainda limita por hora). */
export const ESPERA_REENVIO_SEGUNDOS = 60;

/** Token que vem no link do e-mail (?token=...). Vazio ou ausente = null. */
export function tokenDaUrl(search: string): string | null {
  const t = new URLSearchParams(search).get('token')?.trim();
  return t ? t : null;
}

/** "joao@gmail.com" → "j***@gmail.com" (para mostrar na tela sem expor o endereço inteiro). */
export function emailMascarado(email: string): string {
  const i = email.indexOf('@');
  if (i < 1) return email;
  return `${email[0]}***${email.slice(i)}`;
}
