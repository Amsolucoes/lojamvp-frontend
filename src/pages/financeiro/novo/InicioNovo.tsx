import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CreditCard, ListChecks, Target } from 'lucide-react';
import { api } from '../../../services/api';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { BankBadge } from '../../../utils/bancos';
import { dataLocalISO } from '../../../utils/data';
import { andamentoDoMes, atrasosDoMes, blocosDoMes, pendenciaPagarVarias, pendenciaPlanejamento, pendenciasDeDespesaEReceita } from '../../../utils/inicioNovo';
import { categoriasComLimite, resumoDespesas, type PlanoMes } from '../../../utils/planejarNovo';
import { MESES_NOME, saldoDoMes, type ResumoMensal } from '../../../utils/resumoMes';
import type { FiltroSituacaoMov, FiltroTipoMov } from '../../../utils/movimentosNovo';
import { ContaFormSheet } from './ContaFormSheet';
import type { AbaNova } from './NavFinanceiroNovo';

interface Conta { id: string; nome: string; saldoAtual: number; ativa: boolean; banco?: string | null }
interface Alerta { id: string; descricao: string; tipo: string; valor: number; vencimento: string; origem: string }

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const corDe = (n: number) => (n > 0 ? 'var(--green)' : n < 0 ? 'var(--red)' : 'var(--text-1)');
const TOM: Record<'verm' | 'verde' | 'neutro', string> = { verm: 'var(--red)', verde: 'var(--green)', neutro: 'var(--text-1)' };

interface Props {
  mes: number; // 0-11
  ano: number;
  versao?: number;   // sobe quando algo foi lançado: busca tudo de novo (sem apagar os números, que "contam" até o novo valor)
  onAbrirMovimentos: (tipo: FiltroTipoMov, situacao: FiltroSituacaoMov, selecionar?: boolean) => void;
  onIrParaAba?: (aba: AbaNova) => void;
}

// Aba Início do novo financeiro: saldo do mês, a receber/pagar, atrasos, cartões de pendências e saldo de cada conta.
export function InicioNovo({ mes, ano, versao = 0, onAbrirMovimentos, onIrParaAba }: Props) {
  const [resumo, setResumo] = useState<ResumoMensal | null>(null);
  const [carregandoResumo, setCarregandoResumo] = useState(true);
  const [contas, setContas] = useState<Conta[] | null>(null);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [usadoCartoes, setUsadoCartoes] = useState<{ total: number; qtd: number } | null>(null);
  const [plano, setPlano] = useState<PlanoMes | null>(null);
  const [erro, setErro] = useState(false);
  const [novaConta, setNovaConta] = useState(false);
  const [recarga, setRecarga] = useState(0);   // sobe depois de criar uma conta, para a lista buscar de novo

  useEffect(() => {
    let vivo = true;
    setCarregandoResumo(true);
    api.get<ResumoMensal>(`/api/financeiro/resumo-mensal?ano=${ano}&mes=${mes + 1}`)
      .then(r => { if (vivo) { setResumo(r); setErro(false); } })
      .catch(() => { if (vivo) setErro(true); })
      .finally(() => { if (vivo) setCarregandoResumo(false); });
    api.get<PlanoMes>(`/api/financeiro/planejamento?ano=${ano}&mes=${mes + 1}`).then(p => { if (vivo) setPlano(Array.isArray(p?.categorias) ? p : null); }).catch(() => { if (vivo) setPlano(null); });
    return () => { vivo = false; };
  }, [mes, ano, versao]);

  useEffect(() => {
    let vivo = true;
    api.get<Conta[]>('/api/financeiro/contas').then(c => { if (vivo) setContas(c); }).catch(() => { if (vivo) setContas(c => c ?? []); });
    api.get<Alerta[]>('/api/financeiro/alertas-vencimento?dias=7').then(a => { if (vivo) setAlertas(Array.isArray(a) ? a : []); }).catch(() => { /* sem avisos */ });
    api.get<{ usado: number }[]>('/api/financeiro/cartoes-resumo')
      .then(l => { if (vivo && Array.isArray(l)) setUsadoCartoes({ total: l.reduce((s, c) => s + (c.usado ?? 0), 0), qtd: l.length }); }).catch(() => { /* sem cartões */ });
    return () => { vivo = false; };
  }, [versao, recarga]);

  const hoje = dataLocalISO();
  const mesIndice = ano * 12 + mes, hojeIndice = Number(hoje.slice(0, 4)) * 12 + Number(hoje.slice(5, 7)) - 1;
  const passado = mesIndice < hojeIndice, atual = mesIndice === hojeIndice;
  const mesNome = MESES_NOME[mes].toLowerCase();

  const saldo = saldoDoMes(resumo);
  const blocos = blocosDoMes(resumo, passado);
  const andamento = andamentoDoMes(resumo);
  const atrasos = atrasosDoMes(resumo);
  const ativas = (contas ?? []).filter(c => c.ativa);
  const totalContas = ativas.reduce((s, c) => s + c.saldoAtual, 0);

  const [pendDespesas, pendReceitas] = pendenciasDeDespesaEReceita(resumo, passado, mesNome);
  const venceHoje = alertas.filter(a => a.tipo === 'pagar' && a.vencimento.slice(0, 10) === hoje);
  const pagarVarias = pendenciaPagarVarias(
    { total: resumo?.pagar?.totalVencido ?? 0, qtd: resumo?.pagar?.qtdVencido ?? 0 },
    { total: venceHoje.reduce((s, a) => s + a.valor, 0), qtd: venceHoje.length },
  );
  const planejado = plano ? resumoDespesas(plano) : null;
  const pendPlano = planejado && planejado.planejado > 0
    ? pendenciaPlanejamento(planejado.percentual, categoriasComLimite(plano as PlanoMes).filter(c => c.gasto > c.valor).length) : null;

  return (
    <div className="fn-inicio">
      <section className="card fn-hero fn-hero-inicio" aria-label="Resumo do mês">
        {resumo === null && carregandoResumo ? (
          <div className="fn-carregando"><div className="layout-spinner" /></div>
        ) : erro && resumo === null ? (
          <p className="fn-aviso-erro" role="alert">Não consegui carregar o resumo deste mês.</p>
        ) : (
          <>
            <div className="fn-topo-saldo">
              <div className="fn-rotulo">Saldo do mês</div>
              <div className="fn-saldo" style={{ color: corDe(saldo) }}><NumeroAnimado valor={saldo} /></div>
              <div className="fn-legenda-saldo">{passado ? 'no fim de' : 'previsto no fim de'} {mesNome}</div>
            </div>
            <div className="fn-duo">
              <button type="button" className="fn-bloco fn-bloco-receber" aria-label={`Ver contas a receber: ${blocos.receber.rotulo}`} onClick={() => onAbrirMovimentos('receitas', passado ? 'realizadas' : 'pendentes')}>
                <span className="fn-bloco-icone" aria-hidden="true"><ArrowUp size={16} /></span>
                <span className="fn-bloco-texto"><span className="fn-rotulo">{blocos.receber.rotulo}</span><strong><NumeroAnimado valor={blocos.receber.valor} /></strong></span>
              </button>
              <button type="button" className="fn-bloco fn-bloco-pagar" aria-label={`Ver contas a pagar: ${blocos.pagar.rotulo}`} onClick={() => onAbrirMovimentos('despesas', passado ? 'realizadas' : 'pendentes')}>
                <span className="fn-bloco-icone" aria-hidden="true"><ArrowDown size={16} /></span>
                <span className="fn-bloco-texto"><span className="fn-rotulo">{blocos.pagar.rotulo}</span><strong><NumeroAnimado valor={blocos.pagar.valor} /></strong></span>
              </button>
            </div>
            <div className="fn-saldo-contas">
              <span className="fn-saldo-contas-texto">Saldo nas contas hoje<small>o que está nas contas agora</small></span>
              <strong><NumeroAnimado valor={totalContas} /></strong>
            </div>
            <div className="fn-barra-mes" role="img" aria-label={`${andamento.feito}% do movimento do mês já aconteceu`}><i style={{ width: `${andamento.feito}%` }} /></div>
            <div className="fn-barra-mes-leg"><span>Já aconteceu {andamento.feito}%</span><span>Falta {andamento.falta}%</span></div>
            {atual && atrasos.qtd > 0 && (
              <button type="button" className="fn-alerta-atraso" onClick={() => onAbrirMovimentos('todas', 'atrasadas')}>
                <span>
                  <span className="fn-alerta-titulo">⚠ {atrasos.qtd} {atrasos.qtd === 1 ? 'conta atrasada' : 'contas atrasadas'}</span>
                  <span className="fn-alerta-vals">
                    {atrasos.pagar > 0 && <span>A pagar<b style={{ color: 'var(--red)' }}>{fmt(atrasos.pagar)}</b></span>}
                    {atrasos.receber > 0 && <span>A receber<b style={{ color: 'var(--green)' }}>{fmt(atrasos.receber)}</b></span>}
                  </span>
                </span>
                <span className="fn-editar-link">Ver ›</span>
              </button>
            )}
          </>
        )}
      </section>

      <div className="fn-secao-cab"><span>Pendências e alertas</span></div>
      <div className="fn-alertas" role="list" aria-label="Pendências e alertas">
        {[pendDespesas, pendReceitas].map(p => (
          <button key={p.chave} type="button" role="listitem" className="fn-acard" onClick={() => onAbrirMovimentos(p.chave === 'despesas' ? 'despesas' : 'receitas', passado ? 'realizadas' : 'pendentes')}>
            <span className="fn-ai" style={{ background: p.tom === 'verm' ? 'var(--red-bg)' : 'var(--green-bg)', color: TOM[p.tom] }} aria-hidden="true">{p.tom === 'verm' ? <ArrowDown size={18} /> : <ArrowUp size={18} />}</span>
            {p.qtd > 0 && <span className="fn-abadge" style={{ background: passado ? 'var(--text-3)' : TOM[p.tom] }}>{p.qtd}</span>}
            <span className="fn-at">{p.titulo}</span>
            <b className="fn-av" style={{ color: TOM[p.tom] }}><NumeroAnimado valor={p.valor} /></b>
            <small>{p.sub}</small>
          </button>
        ))}
        {!passado && (
          <button type="button" role="listitem" className="fn-acard" onClick={() => onAbrirMovimentos('despesas', 'pendentes', true)}>
            <span className="fn-ai" style={{ background: 'color-mix(in srgb, var(--accent) 16%, transparent)', color: 'var(--accent)' }} aria-hidden="true"><ListChecks size={18} /></span>
            {pagarVarias.qtd > 0 && <span className="fn-abadge" style={{ background: 'var(--red)' }}>{pagarVarias.qtd}</span>}
            <span className="fn-at">{pagarVarias.titulo}</span>
            <b className="fn-av"><NumeroAnimado valor={pagarVarias.valor} /></b>
            <small>{pagarVarias.sub}</small>
          </button>
        )}
        {usadoCartoes && usadoCartoes.qtd > 0 && (
          <button type="button" role="listitem" className="fn-acard" onClick={() => onIrParaAba?.('cartoes')}>
            <span className="fn-ai" style={{ background: 'var(--blue-bg)', color: 'var(--blue)' }} aria-hidden="true"><CreditCard size={18} /></span>
            <span className="fn-abadge" style={{ background: 'var(--blue)' }}>{usadoCartoes.qtd}</span>
            <span className="fn-at">Cartões</span>
            <b className="fn-av"><NumeroAnimado valor={usadoCartoes.total} /></b>
            <small>do limite usado</small>
          </button>
        )}
        {pendPlano && (
          <button type="button" role="listitem" className="fn-acard" onClick={() => onIrParaAba?.('planejar')}>
            <span className="fn-ai" style={{ background: pendPlano.tom === 'verm' ? 'var(--red-bg)' : 'var(--green-bg)', color: TOM[pendPlano.tom] }} aria-hidden="true"><Target size={18} /></span>
            <span className="fn-at">{pendPlano.titulo}</span>
            <b className="fn-av" style={{ color: TOM[pendPlano.tom] }}>{pendPlano.valor}</b>
            <small>{pendPlano.sub}</small>
          </button>
        )}
      </div>

      <section aria-label="Saldo das contas">
        <div className="fn-secao-cab">
          <span>Contas</span>
          <button type="button" className="fn-editar-link" onClick={() => onIrParaAba?.('contas')}>Ver todas ›</button>
        </div>
        {contas === null ? (
          <div className="fn-carregando"><div className="layout-spinner" /></div>
        ) : (
          <div className="card fn-clist">
            {ativas.length === 0 && <p className="fn-vazio">Nenhuma conta cadastrada ainda.</p>}
            {ativas.map(c => (
              <button key={c.id} type="button" className="fn-crow" onClick={() => onIrParaAba?.('contas')}>
                <span className="fn-crow-logo">{c.banco && c.banco !== 'outro' ? <BankBadge bancoId={c.banco} tamanho={36} /> : <span className="fn-crow-inicial" aria-hidden="true">{c.nome.charAt(0).toUpperCase()}</span>}</span>
                <span className="fn-crow-nome"><b>{c.nome}</b></span>
                <strong style={{ color: corDe(c.saldoAtual) }}><NumeroAnimado valor={c.saldoAtual} /></strong>
              </button>
            ))}
            <button type="button" className="fn-crow fn-crow-nova" onClick={() => setNovaConta(true)}>+ Nova conta</button>
          </div>
        )}
      </section>
      {novaConta && <ContaFormSheet conta={null} onFechar={() => setNovaConta(false)} onSalva={() => { setNovaConta(false); setRecarga(r => r + 1); }} />}
    </div>
  );
}
