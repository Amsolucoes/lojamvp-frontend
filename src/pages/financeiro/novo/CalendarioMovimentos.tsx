import { useEffect, useMemo, useState } from 'react';
import { diaInicialDoCalendario, movimentosDoDia, pontosDoDia, saldoDoDia, semanasDoMes } from '../../../utils/calendarioNovo';
import { diasDeAtraso, rotuloDia, situacaoDe, valorComSinal, type Movimento } from '../../../utils/movimentosNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtSinal = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

interface Props {
  ano: number;
  mes: number; // 0-11
  movimentos: Movimento[];
  hoje: string;
  onAbrir: (m: Movimento) => void;
}

// Calendário do mês: pontinhos por dia (verde entra, vermelho sai; cheio já aconteceu, vazado é previsto) e a lista do dia tocado.
export function CalendarioMovimentos({ ano, mes, movimentos, hoje, onAbrir }: Props) {
  const [dia, setDia] = useState(() => diaInicialDoCalendario(ano, mes, hoje));
  useEffect(() => { setDia(diaInicialDoCalendario(ano, mes, hoje)); }, [ano, mes, hoje]);
  const semanas = useMemo(() => semanasDoMes(ano, mes), [ano, mes]);
  const doDia = movimentosDoDia(movimentos, dia);

  return (
    <div className="fn-calendario">
      <div className="card fn-cal" role="grid" aria-label="Calendário do mês">
        <div className="fn-cal-sem" role="row">{SEMANA.map((s, i) => <span key={i} role="columnheader">{s}</span>)}</div>
        {semanas.map((semana, i) => (
          <div key={i} className="fn-cal-linha" role="row">
            {semana.map((d, j) => d === null ? <span key={j} className="fn-cal-vazio" role="gridcell" /> : (
              <button key={j} type="button" role="gridcell" aria-label={`Dia ${d.dia}`} aria-pressed={d.iso === dia}
                className={`fn-cal-dia${d.iso === hoje ? ' hoje' : ''}${d.iso === dia ? ' sel' : ''}`} onClick={() => setDia(d.iso)}>
                {d.dia}
                <span className="fn-pontos">
                  {pontosDoDia(movimentos, d.iso).map((p, k) => <i key={k} className={`fn-ponto fn-ponto-${p.tipo}${p.realizado ? ' cheio' : ''}`} />)}
                </span>
              </button>
            ))}
          </div>
        ))}
        <div className="fn-cal-legenda"><span>● aconteceu</span><span>○ previsto</span><span className="fn-verde">verde entra</span><span className="fn-verm">vermelho sai</span></div>
      </div>

      <div className="fn-dia-cab"><span>{rotuloDia(dia)}</span><span>{doDia.length > 0 ? fmtSinal(saldoDoDia(doDia)) : ''}</span></div>
      {doDia.length === 0 ? <p className="fn-vazio">Nada neste dia.</p> : doDia.map(m => {
        const s = situacaoDe(m, hoje);
        return (
          <button type="button" key={m.id} className={`card fn-mov fn-mov-${m.tipo}`} onClick={() => onAbrir(m)}>
            <div className="fn-mov-texto">
              <strong>{m.descricao}{m.parcela ? ` (${m.parcela})` : ''}</strong>
              <small>{m.categoria ?? 'Sem categoria'}</small>
            </div>
            <div className="fn-mov-valor">
              <strong style={{ color: m.tipo === 'receita' ? 'var(--green)' : 'var(--red)' }}>{fmtSinal(valorComSinal(m))}</strong>
              <span className={`fn-selo fn-selo-${s}`}>
                {s === 'pago' ? (m.tipo === 'receita' ? 'Recebido' : 'Pago') : s === 'atrasado' ? `Atrasado ${diasDeAtraso(m, hoje)}d` : s === 'hoje' ? 'Vence hoje' : 'A vencer'}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
