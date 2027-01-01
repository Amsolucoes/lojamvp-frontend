import type { ReactNode } from 'react';
import { BankBadge } from '../../../utils/bancos';
import { classeDoIcone, marcasDoMovimento, textoDaSituacao } from '../../../utils/visualNovo';
import { SeloParcela } from './SeloParcela';
import { valorComSinal, type Movimento } from '../../../utils/movimentosNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const fmtSinal = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;

export const ICONE_PADRAO = '🏷️';

export interface ApoioVisual {
  icones: Record<string, string>;        // categoriaId → emoji
  bancoDaConta: Record<string, string>;  // contaBancariaId → id do banco
}

interface Props {
  m: Movimento;
  hoje: string;
  apoio: ApoioVisual;
  onClick: () => void;
  onDarBaixa?: () => void;   // sem isso (modo de seleção, calendário) o "Dar baixa" é só um texto
  marca?: ReactNode;
  apagada?: boolean;
  ariaPressed?: boolean;
}

// Cartão de um movimento, como no protótipo: ícone redondo da categoria (com a logo do banco por cima), situação em cor e valor.
export function ItemMovimentoNovo({ m, hoje, apoio, onClick, onDarBaixa, marca, apagada, ariaPressed }: Props) {
  const sit = textoDaSituacao(m, hoje);
  const bancoId = m.contaBancariaId ? apoio.bancoDaConta[m.contaBancariaId] : undefined;
  const icone = (m.categoriaId && apoio.icones[m.categoriaId]) || ICONE_PADRAO;
  const marcas = marcasDoMovimento(m);
  return (
    <div className={`card fn-mov fn-mov-${m.tipo}${apagada ? ' fn-mov-apagada' : ''}`}>
      <button type="button" className="fn-mov-corpo" aria-pressed={ariaPressed} onClick={onClick}>
        {marca}
        <span className="fn-icw">
          <span className={`fn-ic fn-ic-${classeDoIcone(m, hoje)}`} aria-hidden="true">{icone}</span>
          {bancoId && bancoId !== 'outro' && <span className="fn-ic-banco"><BankBadge bancoId={bancoId} tamanho={19} /></span>}
        </span>
        <div className="fn-mov-texto">
          <div className="fn-mov-tit"><strong>{m.descricao}</strong><SeloParcela parcela={m.parcela} /></div>
          <small>
            {m.categoria ?? 'Sem categoria'} · <span className={`fn-st fn-st-${sit.tom}`}>{sit.texto}</span>
            {marcas.map(x => ` · ${x}`).join('')}
          </small>
          {m.observacao && <small className="fn-obs">📝 {m.observacao}</small>}
          {m.tags && m.tags.length > 0 && <div className="fn-tgl">{m.tags.map(t => <span key={t} className="fn-tgc">#{t}</span>)}</div>}
        </div>
      </button>
      <div className="fn-mov-valor">
        <button type="button" className="fn-mov-ver" tabIndex={-1} aria-hidden="true" onClick={onClick}>
          <strong style={{ color: m.tipo === 'receita' ? 'var(--green)' : 'var(--red)' }}>{fmtSinal(valorComSinal(m))}</strong>
        </button>
        {!m.pago && (onDarBaixa
          ? <button type="button" className="fn-baixa" onClick={onDarBaixa}>Dar baixa ›</button>
          : <span className="fn-baixa">Dar baixa ›</span>)}
      </div>
    </div>
  );
}
