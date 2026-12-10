// Linha de paginação da lista de lançamentos (celular): "N lançamentos" e, havendo mais de uma página, Anterior / 1 / 3 / Próxima.
// Fica presa logo abaixo da barra de busca e filtros (a posição vem da variável CSS --fm-barra-h).
export function rotuloDeLancamentos(total: number): string {
  if (total === 0) return 'Nenhum lançamento';
  return `${total} lançamento${total !== 1 ? 's' : ''}`;
}

export function PaginacaoCompacta({ total, pagina, totalPaginas, onPagina }: {
  total: number;
  pagina: number;
  totalPaginas: number;
  onPagina: (pagina: number) => void;
}) {
  return (
    <div className="fm-pager-presa">
      <span className="fm-pager-total">{rotuloDeLancamentos(total)}</span>
      {totalPaginas > 1 && (
        <div className="fm-pager-botoes">
          <button className="btn-secondary" disabled={pagina <= 1} onClick={() => onPagina(Math.max(1, pagina - 1))}>Anterior</button>
          <span className="fm-pager-pagina">{pagina} / {totalPaginas}</span>
          <button className="btn-secondary" disabled={pagina >= totalPaginas} onClick={() => onPagina(Math.min(totalPaginas, pagina + 1))}>Próxima</button>
        </div>
      )}
    </div>
  );
}
