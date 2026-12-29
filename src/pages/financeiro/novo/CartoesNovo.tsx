import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BandeiraBadge } from '../../../utils/bandeiras';
import { corDoBanco, corDoTexto, fundoDoCartao } from '../../../utils/visualNovo';
import { percentualUsado, type CartaoNovo, type ResumoCartao } from '../../../utils/cartoesNovo';
import { CartaoFormSheet } from './CartaoFormSheet';
import { FaturaCartaoNovo } from './FaturaCartaoNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface Props { mes: number; ano: number } // mes 0-11 (o mês do topo é o mês da fatura)

// Aba Cartões do novo financeiro: cartões com limite usado e, ao tocar, a fatura do mês.
export function CartoesNovo({ mes, ano }: Props) {
  const [cartoes, setCartoes] = useState<CartaoNovo[] | null>(null);
  const [resumos, setResumos] = useState<Record<string, ResumoCartao>>({});
  const [bancoDaConta, setBancoDaConta] = useState<Record<string, string>>({});
  const [erro, setErro] = useState(false);
  const [aberto, setAberto] = useState<CartaoNovo | null>(null);
  const [novo, setNovo] = useState(false);

  const carregar = useCallback(() => {
    let vivo = true;
    api.get<CartaoNovo[]>('/api/financeiro/cartoes')
      .then(l => { if (vivo) { setCartoes(l); setErro(false); setAberto(a => (a ? l.find(c => c.id === a.id) ?? a : a)); } })
      .catch(() => { if (vivo) { setCartoes([]); setErro(true); } });
    api.get<(ResumoCartao & { id: string })[]>('/api/financeiro/cartoes-resumo')
      .then(l => { if (vivo) setResumos(Object.fromEntries(l.map(r => [r.id, r]))); })
      .catch(() => { /* sem resumo: mostra só o nome */ });
    api.get<{ id: string; banco?: string | null }[]>('/api/financeiro/contas')
      .then(l => { if (vivo) setBancoDaConta(Object.fromEntries(l.filter(c => c.banco).map(c => [c.id, c.banco as string]))); })
      .catch(() => { /* sem conta: o cartão fica com a cor padrão */ });
    return () => { vivo = false; };
  }, []);

  useEffect(() => carregar(), [carregar]);

  if (aberto) {
    return <FaturaCartaoNovo cartao={aberto} mes={mes} ano={ano} onVoltar={() => { setAberto(null); carregar(); }} onCartaoMudou={carregar} />;
  }

  const ativos = (cartoes ?? []).filter(c => c.ativo);
  return (
    <div className="fn-cartoes">
      {cartoes === null ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar os cartões.</p>
      ) : ativos.length === 0 ? (
        <p className="fn-vazio">Nenhum cartão cadastrado ainda.</p>
      ) : null}
      {cartoes !== null && !erro && ativos.length > 0 && (
        ativos.map(c => {
          const r = resumos[c.id];
          const pct = percentualUsado(r?.usado ?? 0, c.limite);
          const cor = corDoBanco(bancoDaConta[c.contaBancariaId]);
          return (
            <button key={c.id} type="button" className="fn-cartao" onClick={() => setAberto(c)}
              style={{ background: fundoDoCartao(cor), color: corDoTexto(cor) }}>
              <div className="fn-cartao-topo">
                <span className="fn-cartao-nome"><BandeiraBadge bandeira={c.bandeira} tamanho={26} />{c.nome}</span>
                <ChevronRight size={18} />
              </div>
              {r ? (
                <>
                  <div className="fn-cartao-usado"><NumeroAnimado valor={r.usado} /></div>
                  <div className="fn-barra-limite" role="progressbar" aria-label="Limite usado" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <span style={{ width: `${pct}%` }} className={pct >= 90 ? 'fn-limite-alto' : ''} />
                  </div>
                  <div className="fn-cartao-rodape">
                    <span>Disponível {fmt(r.disponivel)}</span>
                    <span>Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}</span>
                  </div>
                </>
              ) : (
                <div className="fn-cartao-rodape"><span>Fecha dia {c.diaFechamento} · vence dia {c.diaVencimento}</span></div>
              )}
            </button>
          );
        })
      )}
      {cartoes !== null && !erro && (
        <button type="button" className="btn-secondary fn-novo-cartao" onClick={() => setNovo(true)}><Plus size={16} /> Novo cartão</button>
      )}
      {novo && <CartaoFormSheet cartao={null} onFechar={() => setNovo(false)} onSalvo={() => { setNovo(false); carregar(); }} />}
    </div>
  );
}
