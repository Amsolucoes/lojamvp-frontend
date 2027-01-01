import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { visualDoCartao, resumoDasFaturas } from '../../../utils/cartaoVisualNovo';
import { dataLocalISO } from '../../../utils/data';
import { MESES_NOME } from '../../../utils/resumoMes';
import type { CartaoNovo, FaturaNova, ResumoCartao } from '../../../utils/cartoesNovo';
import { CartaoColorido } from './CartaoColorido';
import { CartaoFormSheet } from './CartaoFormSheet';
import { FaturaCartaoNovo } from './FaturaCartaoNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

type FaturaDoMes = FaturaNova & { pagoEm?: string | null };
interface Props { mes: number; ano: number; versao?: number } // mes 0-11 (o mês do topo é o mês da fatura)

// Aba Cartões do novo financeiro: total das faturas do mês, cada cartão na sua cor e, ao tocar, a fatura.
export function CartoesNovo({ mes, ano, versao = 0 }: Props) {
  const [cartoes, setCartoes] = useState<CartaoNovo[] | null>(null);
  const [resumos, setResumos] = useState<Record<string, ResumoCartao>>({});
  const [bancoDaConta, setBancoDaConta] = useState<Record<string, string>>({});
  const [faturas, setFaturas] = useState<Record<string, FaturaDoMes | null>>({});
  const [erro, setErro] = useState(false);
  const [aberto, setAberto] = useState<CartaoNovo | null>(null);
  const [novo, setNovo] = useState(false);
  const hoje = dataLocalISO();

  const carregar = useCallback(() => {
    let vivo = true;
    api.get<CartaoNovo[]>('/api/financeiro/cartoes')
      .then(l => { if (vivo) { setCartoes(l); setErro(false); setAberto(a => (a ? l.find(c => c.id === a.id) ?? a : a)); } })
      .catch(() => { if (vivo) { setCartoes([]); setErro(true); } });
    api.get<(ResumoCartao & { id: string })[]>('/api/financeiro/cartoes-resumo')
      .then(l => { if (vivo) setResumos(Object.fromEntries(l.map(r => [r.id, r]))); })
      .catch(() => { /* sem resumo: mostra só a fatura */ });
    api.get<{ id: string; banco?: string | null }[]>('/api/financeiro/contas')
      .then(l => { if (vivo) setBancoDaConta(Object.fromEntries(l.filter(c => c.banco).map(c => [c.id, c.banco as string]))); })
      .catch(() => { /* sem conta: a cor vem só do nome do cartão */ });
    return () => { vivo = false; };
  }, []);

  useEffect(() => carregar(), [carregar, versao]);

  // A fatura do mês de cada cartão (os números antigos ficam na tela até os novos chegarem, para "contarem").
  useEffect(() => {
    if (!cartoes) return;
    let vivo = true;
    for (const c of cartoes.filter(x => x.ativo)) {
      api.get<FaturaDoMes>(`/api/financeiro/cartoes/${c.id}/fatura?ano=${ano}&mes=${mes + 1}`)
        .then(f => { if (vivo) setFaturas(m => ({ ...m, [c.id]: f })); })
        .catch(() => { if (vivo) setFaturas(m => ({ ...m, [c.id]: null })); });
    }
    return () => { vivo = false; };
  }, [cartoes, mes, ano, versao]);

  if (aberto) {
    return <FaturaCartaoNovo cartao={aberto} mes={mes} ano={ano} resumo={resumos[aberto.id]} bancoDaConta={bancoDaConta[aberto.contaBancariaId]}
      onVoltar={() => { setAberto(null); carregar(); }} onCartaoMudou={carregar} />;
  }

  const ativos = (cartoes ?? []).filter(c => c.ativo);
  const totais = resumoDasFaturas(ativos.map(c => faturas[c.id]));
  return (
    <div className="fn-cartoes">
      {cartoes === null ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : erro ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar os cartões.</p>
      ) : ativos.length === 0 ? (
        <p className="fn-vazio">Nenhum cartão cadastrado ainda.</p>
      ) : (
        <>
          <section className="card fn-faturas-mes" aria-label="Faturas do mês">
            <div className="fn-rotulo">Faturas de {MESES_NOME[mes].toLowerCase()}</div>
            <div className="fn-saldo"><NumeroAnimado valor={totais.total} /></div>
            <div className="fn-linha"><span>Ainda a pagar</span><b style={{ color: totais.falta > 0 ? 'var(--red)' : 'var(--green)' }}>{fmt(totais.falta)}</b></div>
          </section>
          {ativos.map(c => (
            <CartaoColorido key={c.id} cartao={c} visual={visualDoCartao(c.nome, bancoDaConta[c.contaBancariaId], c.cor)} fatura={faturas[c.id] ?? null}
              resumo={resumos[c.id]} mes={mes} ano={ano} hoje={hoje} onClick={() => setAberto(c)} />
          ))}
        </>
      )}
      {cartoes !== null && !erro && (
        <>
          <button type="button" className="btn-secondary fn-novo-cartao" onClick={() => setNovo(true)}><Plus size={16} /> Novo cartão</button>
          <p className="fn-fatura-info fn-nota-cartoes">A fatura aparece como previsto na conta que paga, no dia do vencimento.</p>
        </>
      )}
      {novo && <CartaoFormSheet cartao={null} onFechar={() => setNovo(false)} onSalvo={() => { setNovo(false); carregar(); }} />}
    </div>
  );
}
