// Texto que o campo de data mostra no celular: sempre "30/12/2026" (ou "12/2026" no mês), e não o que o navegador resolver mostrar
// (o iPhone mostra "30 de dez. de 2026", que quebra em duas linhas e deixa o campo mais alto que os vizinhos).
export function textoDoCampoData(valor: string, tipo: 'date' | 'month' = 'date'): string {
  if (tipo === 'month') {
    const m = /^(\d{4})-(\d{2})/.exec(valor);
    return m ? `${m[2]}/${m[1]}` : 'mm/aaaa';
  }
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  return d ? `${d[3]}/${d[2]}/${d[1]}` : 'dd/mm/aaaa';
}
