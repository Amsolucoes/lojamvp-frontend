import { filtrarBreadcrumb, filtrarEvento } from './sentryFiltro';

// Variáveis do Vite (import.meta.env) que importam aqui. Tudo opcional: sem VITE_SENTRY_DSN o Sentry fica desligado.
export type AmbienteVite = Record<string, string | boolean | undefined>;

const TAXA_PADRAO = 0.05;

function texto(v: string | boolean | undefined): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

export function dsnSentry(env: AmbienteVite): string | null {
  return texto(env.VITE_SENTRY_DSN) ?? null;
}

// production / preview / development: VITE_SENTRY_ENVIRONMENT > ambiente da Vercel > modo do Vite
export function ambienteSentry(env: AmbienteVite): string {
  return texto(env.VITE_SENTRY_ENVIRONMENT) ?? texto(env.VITE_VERCEL_ENV) ?? texto(env.MODE) ?? 'production';
}

// Commit publicado: VITE_SENTRY_RELEASE > VITE_VERCEL_GIT_COMMIT_SHA (a Vercel expõe sozinha)
export function releaseSentry(env: AmbienteVite): string | undefined {
  return texto(env.VITE_SENTRY_RELEASE) ?? texto(env.VITE_VERCEL_GIT_COMMIT_SHA);
}

export function taxaTraces(env: AmbienteVite): number {
  const bruto = texto(env.VITE_SENTRY_TRACES_SAMPLE_RATE);
  const n = bruto === undefined ? NaN : Number(bruto);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : TAXA_PADRAO;
}

// Opções do Sentry.init. Sem PII, sem replay (nenhuma integração de replay é adicionada), amostragem baixa, filtros de privacidade.
export function montarOpcoesSentry(env: AmbienteVite, dsn: string) {
  return {
    dsn,
    environment: ambienteSentry(env),
    release: releaseSentry(env),
    sendDefaultPii: false,
    tracesSampleRate: taxaTraces(env),
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 0,
    beforeSend: filtrarEvento,
    beforeBreadcrumb: filtrarBreadcrumb,
  };
}
