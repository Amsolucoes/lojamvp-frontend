import { describe, expect, it } from 'vitest';
import type { ErrorEvent } from '@sentry/react';
import { MASCARA, filtrarBreadcrumb, filtrarEvento, limparTexto } from './sentryFiltro';

const evento = (o: Partial<ErrorEvent> = {}): ErrorEvent => ({ type: undefined, ...o }) as ErrorEvent;

describe('filtrarEvento — ruído', () => {
  it.each([
    [{ name: 'AbortError', message: 'The user aborted a request.' }],
    [{ name: 'TypeError', message: 'Failed to fetch' }],
    [{ name: 'TypeError', message: 'Load failed' }],
    [{ name: 'Error', message: 'ResizeObserver loop completed with undelivered notifications.' }],
    [{ name: 'Error', message: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.' }],
  ])('descarta %o', (original) => {
    const e = Object.assign(new Error(original.message), { name: original.name });
    expect(filtrarEvento(evento(), { originalException: e })).toBeNull();
  });

  it('descarta erro de resposta 4xx (validação esperada), mas mantém 5xx', () => {
    const e4 = Object.assign(new Error('Estoque insuficiente'), { status: 400 });
    const e5 = Object.assign(new Error('Erro 500'), { status: 500 });
    expect(filtrarEvento(evento(), { originalException: e4 })).toBeNull();
    expect(filtrarEvento(evento(), { originalException: e5 })).not.toBeNull();
  });

  it('descarta pelo texto do evento quando não há exceção original', () => {
    const ev = evento({ exception: { values: [{ type: 'Error', value: 'ResizeObserver loop limit exceeded' }] } });
    expect(filtrarEvento(ev, {})).toBeNull();
  });

  it('mantém erro de verdade', () => {
    const ev = evento({ exception: { values: [{ type: 'TypeError', value: "Cannot read properties of undefined (reading 'x')" }] } });
    expect(filtrarEvento(ev, { originalException: new TypeError('x') })).toBe(ev);
  });
});

describe('filtrarEvento — scrub', () => {
  it('remove headers sensíveis, cookies, corpo e query da URL', () => {
    const ev = evento({
      request: {
        url: 'https://app.loja.com/clientes?cpf=12345678900&token=abc#secao',
        headers: { Authorization: 'Bearer x', authorization: 'Bearer y', Cookie: 'a=1', 'User-Agent': 'ua' },
        cookies: { a: '1' }, data: { senha: '123' }, query_string: 'cpf=1',
      },
    });
    const r = filtrarEvento(ev, {})!;
    expect(r.request!.url).toBe('https://app.loja.com/clientes');
    expect(Object.keys(r.request!.headers!).map(k => k.toLowerCase())).toEqual(['user-agent']);
    expect(r.request!.cookies).toBeUndefined();
    expect(r.request!.data).toBeUndefined();
    expect(r.request!.query_string).toBeUndefined();
  });

  it('usuário fica só com id', () => {
    const r = filtrarEvento(evento({ user: { id: 'u1', email: 'a@b.com', username: 'Maria', ip_address: '1.2.3.4' } }), {})!;
    expect(r.user).toEqual({ id: 'u1' });
  });

  it('mascara e-mail, CPF e CNPJ nas mensagens e exceções', () => {
    const ev = evento({
      message: 'falha com dono@loja.com.br',
      exception: { values: [{ type: 'Error', value: 'cliente 123.456.789-00 e 12.345.678/0001-90 maria@x.com' }] },
    });
    const r = filtrarEvento(ev, {})!;
    expect(r.message).toBe(`falha com ${MASCARA}`);
    expect(r.exception!.values![0].value).toBe(`cliente ${MASCARA} e ${MASCARA} ${MASCARA}`);
  });

  it('mascara chaves sensíveis em extras e contextos, e filtra breadcrumbs', () => {
    const ev = evento({
      extra: { senha: '1', tokenAcesso: 'x', cpfCliente: '1', quantidade: 3 },
      contexts: { cliente: { email: 'a@b.com', nome: 'x', id: 7 } },
      breadcrumbs: [{ category: 'console', message: 'dado do cliente' }, { category: 'navigation', message: 'ok' }],
    });
    const r = filtrarEvento(ev, {})!;
    expect(r.extra).toEqual({ senha: MASCARA, tokenAcesso: MASCARA, cpfCliente: MASCARA, quantidade: 3 });
    expect((r.contexts as any).cliente).toEqual({ email: MASCARA, nome: 'x', id: 7 });
    expect(r.breadcrumbs).toHaveLength(1);
    expect(r.breadcrumbs![0].category).toBe('navigation');
  });

  it('não quebra com evento vazio', () => {
    expect(filtrarEvento(evento(), {})).not.toBeNull();
  });
});

describe('filtrarBreadcrumb', () => {
  it('descarta console (pode ter dado de cliente)', () => {
    expect(filtrarBreadcrumb({ category: 'console', message: 'x' })).toBeNull();
  });
  it('tira a query string das URLs de requisições', () => {
    const b = filtrarBreadcrumb({ category: 'fetch', data: { url: 'https://api/x?cpf=1', method: 'GET' } })!;
    expect(b.data!.url).toBe('https://api/x');
    expect(b.data!.method).toBe('GET');
  });
  it('mascara e-mail na mensagem', () => {
    expect(filtrarBreadcrumb({ category: 'navigation', message: 'a@b.com' })!.message).toBe(MASCARA);
  });
});

describe('limparTexto', () => {
  it('mantém texto comum e números curtos', () => {
    expect(limparTexto('Pedido 1234 de 12 itens')).toBe('Pedido 1234 de 12 itens');
  });
});
