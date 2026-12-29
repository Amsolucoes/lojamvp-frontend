import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { api } from '../../../services/api';
import { dataLocalISO } from '../../../utils/data';
import { AcoesMovimentoSheet } from './AcoesMovimentoSheet';
import {
  agruparPorDia, deLinhaPagar, deLinhaReceber, diasDeAtraso, filtrarMovimentos, ROTULO_SITUACAO, rotuloDia, situacaoDe,
  totaisMovimentos, valorComSinal, type FiltroSituacaoMov, type FiltroTipoMov, type Movimento,
} from '../../../utils/movimentosNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtSinal = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;

const ABAS: ReadonlyArray<{ key: FiltroTipoMov; label: string }> = [
  { key: 'todas', label: 'Todas' }, { key: 'despesas', label: 'Despesas' }, { key: 'receitas', label: 'Receitas' },
];

interface Props {
  mes: number; // 0-11
  ano: number;
  tipoInicial?: FiltroTipoMov;
  situacaoInicial?: FiltroSituacaoMov;
  onTipo?: (tipo: FiltroTipoMov) => void;   // avisa a tela de fora qual aba está aberta
}

// Aba Movimentos do novo financeiro: contas a pagar e a receber do mês numa lista só, por dia.
export function MovimentosNovo({ mes, ano, tipoInicial = 'todas', situacaoInicial = 'tudo', onTipo }: Props) {
  const [movimentos, setMovimentos] = useState<Movimento[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tipo, setTipo] = useState<FiltroTipoMov>(tipoInicial);
  const [situacao, setSituacao] = useState<FiltroSituacaoMov>(situacaoInicial);
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [busca, setBusca] = useState('');
  const [aberto, setAberto] = useState<Movimento | null>(null);
  const [versao, setVersao] = useState(0);   // sobe depois de dar baixa/editar/excluir, para buscar de novo

  useEffect(() => { setTipo(tipoInicial); setSituacao(situacaoInicial); }, [tipoInicial, situacaoInicial]);

  useEffect(() => {
    let vivo = true;
    setCarregando(true); setErro(false);
    const de = new Date(ano, mes, 1).toISOString();
    const ate = new Date(ano, mes + 1, 0).toISOString();
    Promise.all([
      api.get<Parameters<typeof deLinhaPagar>[0][]>(`/api/financeiro/pagar-unificado?ano=${ano}&mes=${mes + 1}&modo=agrupado`),
      api.get<Parameters<typeof deLinhaReceber>[0][]>(`/api/financeiro/receber-unificado?de=${de}&ate=${ate}`),
    ])
      .then(([pagar, receber]) => { if (vivo) setMovimentos([...pagar.map(deLinhaPagar), ...receber.map(deLinhaReceber)]); })
      .catch(() => { if (vivo) setErro(true); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [mes, ano, versao]);

  const hoje = dataLocalISO();
  const lista = useMemo(() => filtrarMovimentos(movimentos, { tipo, situacao, busca }, hoje), [movimentos, tipo, situacao, busca, hoje]);
  const grupos = useMemo(() => agruparPorDia(lista), [lista]);
  const totais = totaisMovimentos(lista);
  const doMes = totaisMovimentos(movimentos);

  return (
    <div className="fn-movs">
      <div className="fn-previsto" aria-label="Previsto do mês">
        <span>Entradas <strong className="fn-verde">{fmt(doMes.entradas)}</strong></span>
        <span>Saídas <strong className="fn-verm">{fmt(doMes.saidas)}</strong></span>
      </div>

      <div className="fn-barra">
        <div className="fn-abas" role="tablist" aria-label="Tipo de movimento">
          {ABAS.map(a => (
            <button key={a.key} type="button" role="tab" aria-selected={tipo === a.key}
              className={`fn-aba fn-aba-${a.key}${tipo === a.key ? ' on' : ''}`} onClick={() => { setTipo(a.key); onTipo?.(a.key); }}>{a.label}</button>
          ))}
        </div>
        <div className="fn-filtros">
          <div className="fn-pilula-box">
            <button type="button" className="fn-pilula" aria-haspopup="listbox" aria-expanded={menuAberto} onClick={() => setMenuAberto(v => !v)}>
              {ROTULO_SITUACAO[situacao]} <ChevronDown size={14} />
            </button>
            {menuAberto && (
              <ul className="fn-menu" role="listbox" aria-label="Situação">
                {(Object.keys(ROTULO_SITUACAO) as FiltroSituacaoMov[]).map(s => (
                  <li key={s} role="option" aria-selected={s === situacao}>
                    <button type="button" onClick={() => { setSituacao(s); setMenuAberto(false); }}>
                      {ROTULO_SITUACAO[s]} {s === situacao && <Check size={14} />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button type="button" className={`fn-topo-botao${buscaAberta || busca ? ' on' : ''}`} aria-label="Buscar" aria-pressed={buscaAberta}
            onClick={() => setBuscaAberta(v => !v)}><Search size={16} /></button>
        </div>
        {(buscaAberta || busca) && (
          <input type="search" className="fn-busca" placeholder="Buscar por descrição, categoria ou observação" aria-label="Buscar nos movimentos"
            value={busca} onChange={e => setBusca(e.target.value)} />
        )}
        <div className="fn-resumo-lista">
          <span>{lista.length} {lista.length === 1 ? 'movimento' : 'movimentos'}</span>
          <span>Entradas <b className="fn-verde">{fmt(totais.entradas)}</b> · Saídas <b className="fn-verm">{fmt(totais.saidas)}</b></span>
        </div>
      </div>

      {carregando ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar os movimentos deste mês.</p>
      ) : grupos.length === 0 ? (
        <p className="fn-vazio">Nenhum movimento {busca || situacao !== 'tudo' || tipo !== 'todas' ? 'com esses filtros' : 'neste mês'}.</p>
      ) : (
        grupos.map(g => (
          <section key={g.data} className="fn-dia" aria-label={rotuloDia(g.data)}>
            <div className="fn-dia-cab"><span>{rotuloDia(g.data)}</span><span>{fmtSinal(g.saldo)}</span></div>
            {g.itens.map(m => {
              const s = situacaoDe(m, hoje);
              return (
                <button type="button" key={m.id} className={`card fn-mov fn-mov-${m.tipo}`} onClick={() => setAberto(m)}>
                  <div className="fn-mov-texto">
                    <strong>{m.descricao}{m.parcela ? ` (${m.parcela})` : ''}</strong>
                    <small>{m.categoria ?? 'Sem categoria'}</small>
                    {m.observacao && <small className="fn-obs">{m.observacao}</small>}
                  </div>
                  <div className="fn-mov-valor">
                    <strong style={{ color: m.tipo === 'receita' ? 'var(--green)' : 'var(--red)' }}>{fmtSinal(valorComSinal(m))}</strong>
                    <span className={`fn-selo fn-selo-${s}`}>
                      {s === 'pago' ? (m.tipo === 'receita' ? 'Recebido' : 'Pago')
                        : s === 'atrasado' ? `Atrasado ${diasDeAtraso(m, hoje)}d`
                        : s === 'hoje' ? 'Vence hoje' : 'A vencer'}
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        ))
      )}
      {aberto && <AcoesMovimentoSheet movimento={aberto} onFechar={() => setAberto(null)} onMudou={() => { setAberto(null); setVersao(v => v + 1); }} />}
    </div>
  );
}
