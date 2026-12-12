const CLAIM_ID = 'http://schemas.xmlsoap.org/ws/2005/12/identity/claims/nameidentifier';

// Lê o id do usuário de dentro do JWT (só leitura do payload, sem validar: quem valida é o servidor).
export function usuarioIdDoToken(token: string | null | undefined): string | null {
  if (!token) return null;
  const partes = token.split('.');
  if (partes.length !== 3) return null;
  try {
    const b64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, '='));
    const json = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    const payload = JSON.parse(json) as Record<string, unknown>;
    const id = payload[CLAIM_ID] ?? payload.sub;
    return typeof id === 'string' && id !== '' ? id : null;
  } catch {
    return null;
  }
}
