// Calculadora do campo de valor: o usuário digita contas (55+12,5 · 200+10%) e o campo mostra o resultado na hora.
// Tudo aqui é puro (texto → texto/número) para ficar fácil de testar. Decimal com vírgula; operadores + − × ÷.

const OPERADORES = '+−×÷';
const MAX_CASAS = 4;

const ehOperador = (c: string) => OPERADORES.includes(c);
const arredondar = (n: number) => Math.round(n * 100) / 100;
const paraTexto = (n: number) => String(Math.round(n * 10000) / 10000).replace('.', ',');
const numero = (t: string) => parseFloat(t.replace(',', '.')) || 0;

// Quebra "55+12,5×2" em [55, '+', 12.5, '×', 2].
function partes(expr: string): Array<number | string> {
  const out: Array<number | string> = [];
  let atual = '';
  for (const c of expr) {
    if ('0123456789,'.includes(c)) { atual += c; continue; }
    if (atual !== '') { out.push(numero(atual)); atual = ''; }
    out.push(c);
  }
  if (atual !== '') out.push(numero(atual));
  return out;
}

// Resultado da conta (× e ÷ antes de + e −). Operador solto no começo ou no fim é descartado. Null se não há número.
export function avaliarExpressao(expr: string): number | null {
  const p = partes(expr);
  if (p.length && typeof p[p.length - 1] === 'string') p.pop();
  if (p.length && typeof p[0] === 'string') p.shift();
  if (!p.length) return null;

  const termos: Array<number | string> = [p[0]];
  for (let i = 1; i < p.length; i += 2) {
    const op = p[i] as string, n = p[i + 1] as number;
    const ultimo = termos.length - 1;
    if (op === '×') termos[ultimo] = (termos[ultimo] as number) * n;
    else if (op === '÷') { if (n) termos[ultimo] = (termos[ultimo] as number) / n; }
    else termos.push(op, n);
  }
  let r = termos[0] as number;
  for (let i = 1; i < termos.length; i += 2) r = termos[i] === '+' ? r + (termos[i + 1] as number) : r - (termos[i + 1] as number);
  return arredondar(r);
}

// "%": em soma/subtração o último número vira essa porcentagem do que veio antes (200+10% → 200+20); nos demais, vira centésimos.
export function aplicarPorcento(expr: string): string {
  const m = /^(.*)([+−×÷])(\d*,?\d*)$/.exec(expr);
  if (m) {
    const n = numero(m[3] || '0');
    const valor = m[2] === '+' || m[2] === '−' ? (avaliarExpressao(m[1]) ?? 0) * n / 100 : n / 100;
    return m[1] + m[2] + paraTexto(valor);
  }
  if (expr === '') return expr;
  return paraTexto(numero(expr) / 100);
}

export function aplicarTecla(expr: string, tecla: string): string {
  const ultimo = expr.charAt(expr.length - 1);
  const operando = /[0-9,]*$/.exec(expr)?.[0] ?? '';
  if (tecla === 'C') return '';
  if (tecla === '⌫') return expr.slice(0, -1);
  if (tecla === '%') return aplicarPorcento(expr);
  if (ehOperador(tecla)) {
    if (!expr) return expr;
    return ehOperador(ultimo) ? expr.slice(0, -1) + tecla : expr + tecla;
  }
  if (tecla === ',') return operando.includes(',') ? expr : expr + (operando === '' ? '0,' : ',');
  if (tecla === '00') return operando !== '' && operando !== '0' ? expr + '00' : expr;
  if (/^[0-9]$/.test(tecla)) {
    if (operando === '0') return expr.slice(0, -1) + tecla;
    if (operando.includes(',') && operando.split(',')[1].length >= MAX_CASAS) return expr;
    return expr + tecla;
  }
  return expr;
}

// Valor que já estava no campo, como texto para continuar editando (55,5 → "55,5"; zero → vazio).
export function expressaoInicial(valor: number): string {
  return valor > 0 ? paraTexto(valor) : '';
}

// Valor final do campo: nunca negativo; sem número, zero.
export function resultadoDaExpressao(expr: string): number {
  const r = avaliarExpressao(expr);
  return r === null || r < 0 ? 0 : r;
}

export const TECLAS_CALCULADORA: ReadonlyArray<{ tecla: string; tipo: '' | 'op' | 'ac' | 'ok' }> = [
  { tecla: 'C', tipo: 'ac' }, { tecla: '%', tipo: 'op' }, { tecla: '⌫', tipo: 'ac' }, { tecla: '÷', tipo: 'op' },
  { tecla: '7', tipo: '' }, { tecla: '8', tipo: '' }, { tecla: '9', tipo: '' }, { tecla: '×', tipo: 'op' },
  { tecla: '4', tipo: '' }, { tecla: '5', tipo: '' }, { tecla: '6', tipo: '' }, { tecla: '−', tipo: 'op' },
  { tecla: '1', tipo: '' }, { tecla: '2', tipo: '' }, { tecla: '3', tipo: '' }, { tecla: '+', tipo: 'op' },
  { tecla: '00', tipo: '' }, { tecla: '0', tipo: '' }, { tecla: ',', tipo: '' }, { tecla: 'ok', tipo: 'ok' },
];
