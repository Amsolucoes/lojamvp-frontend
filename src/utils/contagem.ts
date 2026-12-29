// Contagem animada dos números (o saldo "sobe" ou "desce" até o novo valor). Curva ease-out cúbica: rápido no começo, suave no fim.
export function valorNoPasso(de: number, para: number, progresso: number): number {
  const p = Math.min(1, Math.max(0, progresso));
  const suave = 1 - Math.pow(1 - p, 3);
  return de + (para - de) * suave;
}
