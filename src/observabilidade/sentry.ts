import * as Sentry from '@sentry/react';
import { dsnSentry, montarOpcoesSentry, type AmbienteVite } from './sentryConfig';

// O que usamos do SDK (permite testar sem o Sentry de verdade).
export interface SdkSentry {
  init(opcoes: ReturnType<typeof montarOpcoesSentry>): void;
  setUser(usuario: { id: string } | null): void;
  setTag(chave: string, valor: string | undefined): void;
  captureException(erro: unknown, contexto?: { extra: Record<string, unknown> }): string;
}

const sdkReal: SdkSentry = {
  init: opcoes => Sentry.init({ ...opcoes, integrations: [Sentry.browserTracingIntegration()] }),
  setUser: u => Sentry.setUser(u),
  setTag: (k, v) => Sentry.setTag(k, v),
  captureException: (e, ctx) => Sentry.captureException(e, ctx),
};

let sdk: SdkSentry = sdkReal;
let ativo = false;
let lojaAtual: string | null = null;

export function sentryAtivo(): boolean {
  return ativo;
}

// Só liga se existir VITE_SENTRY_DSN. Sem ele (ou se o SDK falhar), o app segue normalmente sem Sentry.
export function iniciarSentry(env: AmbienteVite, sdkParaUsar: SdkSentry = sdkReal): boolean {
  sdk = sdkParaUsar;
  ativo = false;
  lojaAtual = null;
  const dsn = dsnSentry(env);
  if (!dsn) return false;
  try {
    sdk.init(montarOpcoesSentry(env, dsn));
    ativo = true;
  } catch {
    ativo = false;
  }
  return ativo;
}

// Usuário só por id (nunca nome nem e-mail).
export function identificarUsuario(usuarioId: string | null): void {
  if (!ativo) return;
  sdk.setUser(usuarioId ? { id: usuarioId } : null);
  sdk.setTag('usuarioId', usuarioId ?? undefined);
}

export function definirLoja(lojaId: string | null): void {
  if (!ativo || lojaId === lojaAtual) return;
  lojaAtual = lojaId;
  sdk.setTag('lojaId', lojaId ?? undefined);
}

// Reporta o erro e devolve um "código de suporte" (id do evento no Sentry, ou um código local quando o Sentry está desligado).
export function reportarErro(erro: unknown, extra?: Record<string, unknown>): string {
  if (ativo) {
    try {
      const id = sdk.captureException(erro, extra ? { extra } : undefined);
      if (id) return id;
    } catch { /* o reporte nunca pode quebrar o app */ }
  }
  return codigoLocal();
}

function codigoLocal(): string {
  const base = globalThis.crypto?.randomUUID?.().replace(/-/g, '') ?? Math.random().toString(16).slice(2).padEnd(8, '0');
  return base.slice(0, 8);
}
