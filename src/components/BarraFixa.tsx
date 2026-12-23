import type { ReactNode } from 'react';
import './BarraFixa.css';

// Faixa que fica presa no topo da tela quando a página rola (botões, busca, filtros, resumo), enquanto o conteúdo rola por baixo.
// `classe` aceita classes extras (ex.: "contas-acoes" para manter o alinhamento dos botões).
export function montarClasseBarraFixa(classe?: string): string {
  return classe ? `fin-barra-fixa ${classe}` : 'fin-barra-fixa';
}

export function BarraFixa({ classe, children }: { classe?: string; children: ReactNode }) {
  return <div className={montarClasseBarraFixa(classe)}>{children}</div>;
}
