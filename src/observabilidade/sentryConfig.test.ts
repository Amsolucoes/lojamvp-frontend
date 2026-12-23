import { describe, expect, it } from 'vitest';
import { ambienteSentry, dsnSentry, montarOpcoesSentry, releaseSentry, taxaTraces } from './sentryConfig';

describe('dsnSentry', () => {
  it.each([[undefined], [''], ['   '], [false as unknown as string]])('sem DSN (%s) o Sentry fica desligado', (v) => {
    expect(dsnSentry({ VITE_SENTRY_DSN: v })).toBeNull();
  });
  it('com DSN devolve o valor sem espaços', () => {
    expect(dsnSentry({ VITE_SENTRY_DSN: ' https://k@o0.ingest.sentry.io/1 ' })).toBe('https://k@o0.ingest.sentry.io/1');
  });
});

describe('ambienteSentry', () => {
  it('usa VITE_SENTRY_ENVIRONMENT primeiro', () => {
    expect(ambienteSentry({ VITE_SENTRY_ENVIRONMENT: 'staging', VITE_VERCEL_ENV: 'production', MODE: 'production' })).toBe('staging');
  });
  it('depois o ambiente da Vercel (production/preview/development)', () => {
    expect(ambienteSentry({ VITE_VERCEL_ENV: 'preview', MODE: 'production' })).toBe('preview');
  });
  it('senão o modo do Vite', () => {
    expect(ambienteSentry({ MODE: 'development' })).toBe('development');
    expect(ambienteSentry({ MODE: 'production' })).toBe('production');
    expect(ambienteSentry({})).toBe('production');
  });
});

describe('releaseSentry', () => {
  it('prefere VITE_SENTRY_RELEASE, depois o commit da Vercel', () => {
    expect(releaseSentry({ VITE_SENTRY_RELEASE: 'v1', VITE_VERCEL_GIT_COMMIT_SHA: 'abc' })).toBe('v1');
    expect(releaseSentry({ VITE_VERCEL_GIT_COMMIT_SHA: 'abc' })).toBe('abc');
    expect(releaseSentry({})).toBeUndefined();
  });
});

describe('taxaTraces', () => {
  it.each([
    [undefined, 0.05], ['', 0.05], ['abc', 0.05], ['-1', 0.05], ['1.5', 0.05],
    ['0', 0], ['0.2', 0.2], ['1', 1],
  ])('%s -> %s', (valor, esperado) => {
    expect(taxaTraces({ VITE_SENTRY_TRACES_SAMPLE_RATE: valor as string | undefined })).toBe(esperado);
  });
});

describe('montarOpcoesSentry', () => {
  it('privacidade: sem PII, sem replay, amostragem baixa e filtros ligados', () => {
    const o = montarOpcoesSentry({ VITE_VERCEL_GIT_COMMIT_SHA: 'abc', MODE: 'production' }, 'https://k@o0.ingest.sentry.io/1') as Record<string, unknown>;
    expect(o.dsn).toBe('https://k@o0.ingest.sentry.io/1');
    expect(o.environment).toBe('production');
    expect(o.release).toBe('abc');
    expect(o.sendDefaultPii).toBe(false);
    expect(o.tracesSampleRate).toBe(0.05);
    expect(typeof o.beforeSend).toBe('function');
    expect(typeof o.beforeBreadcrumb).toBe('function');
    expect(o.replaysSessionSampleRate ?? 0).toBe(0);
    expect(o.replaysOnErrorSampleRate ?? 0).toBe(0);
  });
});
