// Data de HOJE (ou de uma data montada em horário local) no formato AAAA-MM-DD, usando o dia do relógio de quem está usando.
// Não use `new Date().toISOString().slice(0, 10)` para isso: toISOString() é em UTC, e em Campo Grande (UTC-4) depois das 20h
// o UTC já virou para o dia seguinte, então a tela abria (e salvava) com a data de amanhã.
const doisDigitos = (n: number) => String(n).padStart(2, '0');

export function dataLocalISO(data: Date = new Date()): string {
  return `${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}-${doisDigitos(data.getDate())}`;
}
