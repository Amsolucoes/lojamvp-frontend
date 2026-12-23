import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { definirLoja, iniciarSentry, identificarUsuario, reportarErro, sentryAtivo, type SdkSentry } from './sentry';

type SdkFalso = { [K in keyof SdkSentry]: Mock<SdkSentry[K]> };

function sdkFalso(): SdkFalso {
  return { init: vi.fn(), setUser: vi.fn(), setTag: vi.fn(), captureException: vi.fn(() => 'evento-1') };
}

beforeEach(() => { iniciarSentry({}, sdkFalso()); });   // zera o estado: sem DSN fica desligado

describe('iniciarSentry', () => {
  it('sem VITE_SENTRY_DSN nada é inicializado', () => {
    const sdk = sdkFalso();
    expect(iniciarSentry({ MODE: 'production' }, sdk)).toBe(false);
    expect(sdk.init).not.toHaveBeenCalled();
    expect(sentryAtivo()).toBe(false);
  });

  it('com DSN inicializa uma vez com as opções seguras', () => {
    const sdk = sdkFalso();
    expect(iniciarSentry({ VITE_SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1', MODE: 'production' }, sdk)).toBe(true);
    expect(sdk.init).toHaveBeenCalledTimes(1);
    expect(sdk.init.mock.calls[0][0]).toMatchObject({ dsn: 'https://k@o0.ingest.sentry.io/1', sendDefaultPii: false });
    expect(sentryAtivo()).toBe(true);
  });

  it('se o SDK falhar ao iniciar, o app segue sem Sentry (não quebra)', () => {
    const sdk = sdkFalso();
    sdk.init.mockImplementation(() => { throw new Error('boom'); });
    expect(iniciarSentry({ VITE_SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1' }, sdk)).toBe(false);
    expect(sentryAtivo()).toBe(false);
  });
});

describe('uso com Sentry desligado', () => {
  it('identificar, marcar loja e reportar viram no-op e reportar devolve um código local', () => {
    const sdk = sdkFalso();
    iniciarSentry({}, sdk);
    identificarUsuario('u1');
    definirLoja('l1');
    const codigo = reportarErro(new Error('x'));
    expect(sdk.setUser).not.toHaveBeenCalled();
    expect(sdk.setTag).not.toHaveBeenCalled();
    expect(sdk.captureException).not.toHaveBeenCalled();
    expect(codigo).toMatch(/^[a-z0-9]{8}$/);
  });
});

describe('uso com Sentry ligado', () => {
  const ligar = () => { const sdk = sdkFalso(); iniciarSentry({ VITE_SENTRY_DSN: 'https://k@o0.ingest.sentry.io/1' }, sdk); return sdk; };

  it('marca o usuário só pelo id e a loja como tag', () => {
    const sdk = ligar();
    identificarUsuario('u1');
    definirLoja('l1');
    expect(sdk.setUser).toHaveBeenCalledWith({ id: 'u1' });
    expect(sdk.setTag).toHaveBeenCalledWith('usuarioId', 'u1');
    expect(sdk.setTag).toHaveBeenCalledWith('lojaId', 'l1');
  });

  it('logout limpa usuário e tags', () => {
    const sdk = ligar();
    identificarUsuario('u1');
    definirLoja('l1');
    identificarUsuario(null);
    definirLoja(null);
    expect(sdk.setUser).toHaveBeenCalledWith(null);
    expect(sdk.setTag).toHaveBeenCalledWith('usuarioId', undefined);
    expect(sdk.setTag).toHaveBeenCalledWith('lojaId', undefined);
  });

  it('repetir a mesma loja não chama o SDK de novo', () => {
    const sdk = ligar();
    definirLoja('l1'); definirLoja('l1');
    expect(sdk.setTag).toHaveBeenCalledTimes(1);
  });

  it('reportar envia a exceção e devolve o id do evento', () => {
    const sdk = ligar();
    const erro = new Error('x');
    expect(reportarErro(erro, { componentStack: 'pilha' })).toBe('evento-1');
    expect(sdk.captureException).toHaveBeenCalledWith(erro, { extra: { componentStack: 'pilha' } });
  });

  it('se o Sentry lançar ao reportar, não propaga', () => {
    const sdk = ligar();
    sdk.captureException.mockImplementation(() => { throw new Error('rede'); });
    expect(() => reportarErro(new Error('x'))).not.toThrow();
  });
});
