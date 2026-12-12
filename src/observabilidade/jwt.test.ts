import { describe, expect, it } from 'vitest';
import { usuarioIdDoToken } from './jwt';

const NOME = 'http://schemas.xmlsoap.org/ws/2005/12/identity/claims/nameidentifier';
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const token = (payload: object) => `${b64({ alg: 'HS256' })}.${b64(payload)}.assinatura`;

describe('usuarioIdDoToken', () => {
  it('lê o id do usuário do JWT da API', () => {
    expect(usuarioIdDoToken(token({ [NOME]: '12788b50-70f3-4067-8b67-661d0c029c49', email: 'a@b.com' }))).toBe('12788b50-70f3-4067-8b67-661d0c029c49');
  });
  it('aceita "sub" como alternativa', () => {
    expect(usuarioIdDoToken(token({ sub: 'u9' }))).toBe('u9');
  });
  it.each([[undefined], [null], [''], ['abc'], ['a.b.c'], [token({ email: 'x' })]])('token inválido (%s) -> null', (t) => {
    expect(usuarioIdDoToken(t as string)).toBeNull();
  });
  it('aguenta caracteres acentuados no payload', () => {
    expect(usuarioIdDoToken(token({ sub: 'u1', nome: 'José' }))).toBe('u1');
  });
});
