import type { ReactNode } from 'react';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { chipDaFatura, rotuloDaBandeira } from '../../../utils/cartaoVisualNovo';
import { percentualUsado, type CartaoNovo, type FaturaNova, type ResumoCartao } from '../../../utils/cartoesNovo';
import { MESES_NOME } from '../../../utils/resumoMes';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props {
  cartao: Pick<CartaoNovo, 'nome' | 'bandeira' | 'limite' | 'diaFechamento' | 'diaVencimento'>;
  visual: { fundo: string; texto: string };
  fatura: (FaturaNova & { pagoEm?: string | null }) | null;
  resumo?: ResumoCartao;
  mes: number;   // 0-11
  ano: number;
  hoje: string;
  onClick?: () => void;
  children?: ReactNode;
}

// Cartão colorido como no protótipo: nome e bandeira, a fatura do mês, a situação dela e o limite usado e disponível.
export function CartaoColorido({ cartao, visual, fatura, resumo, mes, ano, hoje, onClick, children }: Props) {
  const chip = fatura ? chipDaFatura(fatura, cartao, ano, mes + 1, hoje) : null;
  const pct = resumo ? percentualUsado(resumo.usado, cartao.limite) : 0;
  const conteudo = (
    <>
      <div className="fn-cartao-topo">
        <span className="fn-cartao-nome">{cartao.nome}</span>
        <span className="fn-cartao-bandeira">{rotuloDaBandeira(cartao.bandeira)}</span>
      </div>
      <div className="fn-cartao-rotulo">Fatura de {MESES_NOME[mes].toLowerCase()}</div>
      <div className="fn-cartao-usado"><NumeroAnimado valor={fatura?.total ?? 0} /></div>
      {chip && <span className={`fn-cartao-chip fn-chip-${chip.tom}`}>{chip.texto}</span>}
      {resumo && (
        <>
          <div className="fn-barra-limite" role="progressbar" aria-label="Limite usado" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${pct}%` }} className={pct >= 90 ? 'fn-limite-alto' : ''} />
          </div>
          <div className="fn-cartao-rodape"><span>Usado {fmt(resumo.usado)}</span><span>Disponível {fmt(resumo.disponivel)}</span></div>
        </>
      )}
      {children}
    </>
  );
  const estilo = { background: visual.fundo, color: visual.texto };
  return onClick
    ? <button type="button" className="fn-cartao" style={estilo} aria-label={`Cartão ${cartao.nome}`} onClick={onClick}>{conteudo}</button>
    : <div className="fn-cartao fn-cartao-fixo" style={estilo}>{conteudo}</div>;
}
