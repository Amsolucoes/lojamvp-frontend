import type { ReactNode } from 'react';
import './BarraFixaMobile.css';

// Barra presa no topo SÓ no celular (botões, busca e filtros ficam à vista enquanto a lista rola por baixo).
// No computador e no tablet ela é uma caixa comum e não muda nada na tela.
export function montarClasseBarraMobile(classe?: string): string {
  return classe ? `barra-fixa-mobile ${classe}` : 'barra-fixa-mobile';
}

export function BarraFixaMobile({ classe, children }: { classe?: string; children: ReactNode }) {
  return <div className={montarClasseBarraMobile(classe)}>{children}</div>;
}
