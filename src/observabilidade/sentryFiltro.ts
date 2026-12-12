import type { Breadcrumb, ErrorEvent, EventHint } from '@sentry/react';

export const MASCARA = '[Filtrado]';

const CHAVE_SENSIVEL = /senha|password|passwd|token|secret|segredo|cpf|cnpj|e-?mail|authorization|cookie|api-?key|chave|telefone|celular|cart[aã]o/i;
const HEADER_SENSIVEL = /authorization|cookie|api-?key|token|secret/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g;
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g;

// Ruído que não ajuda ninguém: usuário sem internet, requisição cancelada, aviso inofensivo do navegador.
const RUIDO = /failed to fetch|load failed|networkerror|network request failed|n[ãa]o foi poss[ií]vel conectar|resizeobserver loop|the user aborted a request|aborterror/i;

export function limparTexto(t: string): string {
  return t.replace(EMAIL, MASCARA).replace(CNPJ, MASCARA).replace(CPF, MASCARA);
}

function semQuery(url: string): string {
  return url.split('#')[0].split('?')[0];
}

function mascararChaves(valor: unknown, profundidade = 0): unknown {
  if (valor === null || typeof valor !== 'object' || profundidade > 3) return valor;
  if (Array.isArray(valor)) return valor.map(v => mascararChaves(v, profundidade + 1));
  return Object.fromEntries(Object.entries(valor as Record<string, unknown>).map(([k, v]) =>
    [k, CHAVE_SENSIVEL.test(k) ? MASCARA : mascararChaves(v, profundidade + 1)]));
}

function statusDe(original: unknown): number | undefined {
  const s = (original as { status?: unknown } | null | undefined)?.status;
  return typeof s === 'number' ? s : undefined;
}

function ehRuido(evento: ErrorEvent, original: unknown): boolean {
  const status = statusDe(original);
  if (status !== undefined && status >= 400 && status < 500) return true;   // validação/regra de negócio esperada
  const o = original as { name?: string; message?: string } | null | undefined;
  if (o && typeof o === 'object' && RUIDO.test(`${o.name ?? ''} ${o.message ?? ''}`)) return true;
  return (evento.exception?.values ?? []).some(v => RUIDO.test(`${v.type ?? ''} ${v.value ?? ''}`));
}

export function filtrarBreadcrumb(b: Breadcrumb): Breadcrumb | null {
  if (b.category === 'console') return null;   // console.log pode trazer dado de cliente
  const r: Breadcrumb = { ...b };
  if (r.message) r.message = limparTexto(r.message);
  if (r.data && typeof r.data.url === 'string') r.data = { ...r.data, url: semQuery(r.data.url) };
  return r;
}

// beforeSend: descarta ruído e tira qualquer dado sensível antes de sair do navegador.
export function filtrarEvento(evento: ErrorEvent, hint: EventHint): ErrorEvent | null {
  if (ehRuido(evento, hint?.originalException)) return null;

  if (evento.request) {
    const req = { ...evento.request };
    if (req.url) req.url = semQuery(req.url);
    if (req.headers) req.headers = Object.fromEntries(Object.entries(req.headers).filter(([k]) => !HEADER_SENSIVEL.test(k)));
    delete req.cookies;
    delete req.data;
    delete req.query_string;
    evento.request = req;
  }

  if (evento.user) evento.user = evento.user.id !== undefined ? { id: evento.user.id } : {};   // só o id: nada de nome, e-mail ou IP

  if (evento.message) evento.message = limparTexto(evento.message);
  evento.exception?.values?.forEach(v => { if (v.value) v.value = limparTexto(v.value); });

  if (evento.extra) evento.extra = mascararChaves(evento.extra) as typeof evento.extra;
  if (evento.contexts) evento.contexts = mascararChaves(evento.contexts) as typeof evento.contexts;
  if (evento.breadcrumbs) evento.breadcrumbs = evento.breadcrumbs.map(filtrarBreadcrumb).filter((b): b is Breadcrumb => b !== null);

  return evento;
}
