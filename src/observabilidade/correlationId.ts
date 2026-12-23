export const CABECALHO_CORRELATION = 'X-Correlation-Id';
export const CABECALHO_LOJA = 'X-Loja-Id';

// Id enviado em cada requisição: liga o erro que o usuário viu ao log do servidor. O backend aceita letras, números e - _ . : (até 64).
export function novoCorrelationId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
