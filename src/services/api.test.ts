// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ouvinteLoja = vi.fn();
vi.mock('../observabilidade/sentry', () => ({ definirLoja: (id: string | null) => ouvinteLoja(id) }));

import { api } from './api';

function resposta(status: number, corpo: unknown, headers: Record<string, string> = {}) {
  return new Response(corpo === undefined ? null : JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

type ErroApi = Error & { status?: number; correlationId?: string };
const falha = (p: Promise<unknown>) => p.then(() => { throw new Error('deveria ter falhado'); }, (e: ErroApi) => e);

beforeEach(() => { localStorage.clear(); ouvinteLoja.mockClear(); });
afterEach(() => vi.restoreAllMocks());

describe('api — correlation id', () => {
  it('envia X-Correlation-Id válido em toda requisição, junto com o Bearer', async () => {
    localStorage.setItem('loja:sessao', JSON.stringify({ token: 'tok' }));
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200, { ok: 1 }));

    await api.get('/api/x');

    const h = (f.mock.calls[0][1] as RequestInit).headers as Record<string, string>;
    expect(h['X-Correlation-Id']).toMatch(/^[A-Za-z0-9\-_.:]{1,64}$/);
    expect(h.Authorization).toBe('Bearer tok');
  });

  it('cada requisição usa um id diferente', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => resposta(200, {}));
    await api.get('/a'); await api.get('/b');
    const id = (i: number) => ((f.mock.calls[i][1] as RequestInit).headers as Record<string, string>)['X-Correlation-Id'];
    expect(id(0)).not.toBe(id(1));
  });

  it('erro 5xx mostra o código de suporte (o id devolvido pela API) e guarda no erro', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(500, { erro: 'Ocorreu um erro ao processar sua solicitação. Tente novamente em instantes.' }, { 'X-Correlation-Id': 'abc-123' }));

    const erro = await falha(api.get('/x'));

    expect(erro.message).toContain('Ocorreu um erro ao processar sua solicitação.');
    expect(erro.message).toContain('Código de suporte: abc-123');
    expect(erro.correlationId).toBe('abc-123');
    expect(erro.status).toBe(500);
  });

  it('se a API não devolver o header, usa o id que enviou', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(503, { erro: 'Fora do ar' }));

    const erro = await falha(api.get('/x'));
    const enviado = ((f.mock.calls[0][1] as RequestInit).headers as Record<string, string>)['X-Correlation-Id'];

    expect(erro.message).toContain(`Código de suporte: ${enviado}`);
  });

  it('erro 4xx (regra de negócio) NÃO ganha código de suporte: a mensagem fica como está', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(400, { erro: 'Estoque insuficiente' }, { 'X-Correlation-Id': 'abc' }));

    const erro = await falha(api.post('/x', {}));

    expect(erro.message).toBe('Estoque insuficiente');
    expect(erro.status).toBe(400);
  });

  it('falha de rede mantém a mensagem de sempre', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const erro = await falha(api.get('/x'));
    expect(erro.message).toBe('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
  });

  it('download de 5xx também mostra o código de suporte', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(500, { erro: 'Falhou' }, { 'X-Correlation-Id': 'dl-1' }));
    const erro = await falha(api.download('/pdf'));
    expect(erro.message).toContain('Código de suporte: dl-1');
  });
});

describe('api — loja para o Sentry', () => {
  it('repassa o X-Loja-Id das respostas', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200, {}, { 'X-Loja-Id': 'loja-9' }));
    await api.get('/x');
    expect(ouvinteLoja).toHaveBeenCalledWith('loja-9');
  });

  it('sem o header não mexe na loja', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200, {}));
    await api.get('/x');
    expect(ouvinteLoja).not.toHaveBeenCalled();
  });
});

describe('api — upload de arquivo', () => {
  it('envia o FormData como está, sem forçar Content-Type JSON (o navegador coloca o boundary)', async () => {
    localStorage.setItem('loja:sessao', JSON.stringify({ token: 'tok' }));
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200, { ok: 1 }));
    const form = new FormData();
    form.append('contaBancariaId', 'c1');
    form.append('arquivo', new File(['<OFX>'], 'extrato.ofx'));

    const r = await api.upload<{ ok: number }>('/api/financeiro/extrato/importar', form);

    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/api/financeiro/extrato/importar');
    expect(init.method).toBe('POST');
    expect(init.body).toBe(form);
    const h = init.headers as Record<string, string>;
    expect(h['Content-Type']).toBeUndefined();
    expect(h.Authorization).toBe('Bearer tok');
    expect(h['X-Correlation-Id']).toBeTruthy();
    expect(r).toEqual({ ok: 1 });
  });

  it('as chamadas JSON de sempre continuam com Content-Type JSON e o corpo em texto', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(200, {}));
    await api.post('/x', { a: 1 });
    const init = f.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"a":1}');
  });

  it('erro 400 do servidor (arquivo inválido) mostra a mensagem em português', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(400, { erro: 'A movimentação 1 do arquivo está com a data inválida.' }));
    const erro = await falha(api.upload('/x', new FormData()));
    expect(erro.message).toBe('A movimentação 1 do arquivo está com a data inválida.');
    expect(erro.status).toBe(400);
  });
});

describe('api · código do erro', () => {
  it('guarda o "codigo" que o servidor manda e usa "mensagem" como texto', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(403, { codigo: 'email_nao_confirmado', mensagem: 'Confirme seu e-mail para entrar.' }));
    await expect(api.post('/api/auth/login', {})).rejects.toMatchObject({ message: 'Confirme seu e-mail para entrar.', codigo: 'email_nao_confirmado', status: 403 });
  });
  it('sem código no corpo, não inventa um', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(resposta(400, { erro: 'Ruim.' }));
    const e = await falha(api.post('/api/x', {}));
    expect((e as { codigo?: string }).codigo).toBeUndefined();
  });
});
