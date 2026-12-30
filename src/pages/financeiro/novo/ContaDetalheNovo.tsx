import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Pencil } from 'lucide-react';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { AjusteSaldoSheet } from './AjusteSaldoSheet';
import { ContaFormSheet } from './ContaFormSheet';
import { BankBadge } from '../../../utils/bancos';
import { diaMes, filtrarMovimentacoes, type ContaNova, type FiltroMovConta } from '../../../utils/contasNovo';
import {
  corDaMovimentacao, juntarPaginas, tituloDaMovimentacao, urlDeMovimentacoes, type MovimentacaoConta, type PaginaMovimentacoes,
} from '../../../utils/movimentacoesConta';

const POR_PAGINA = 100;
const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const ABAS: ReadonlyArray<{ key: FiltroMovConta; label: string }> = [
  { key: 'todas', label: 'Todas' }, { key: 'entradas', label: 'Entradas' }, { key: 'saidas', label: 'Saídas' },
];

interface Props { conta: ContaNova; mes: number; ano: number; onVoltar: () => void; onContaMudou: () => void }

// Movimentações de uma conta no mês do topo (entradas, saídas, transferências e ajustes de saldo).
export function ContaDetalheNovo({ conta, mes, ano, onVoltar, onContaMudou }: Props) {
  const { sucesso, erro } = useToast();
  const [editando, setEditando] = useState(false);
  const [ajustando, setAjustando] = useState(false);
  const [desativando, setDesativando] = useState(false);
  const [trabalhando, setTrabalhando] = useState(false);
  const [itens, setItens] = useState<MovimentacaoConta[]>([]);
  const [total, setTotal] = useState(0);
  const [totais, setTotais] = useState({ entradas: 0, saidas: 0 });
  const [pagina, setPagina] = useState(1);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [filtro, setFiltro] = useState<FiltroMovConta>('todas');

  // Mudou o mês (ou a conta): recomeça da primeira página.
  useEffect(() => { setItens([]); setTotal(0); setTotais({ entradas: 0, saidas: 0 }); setPagina(1); }, [conta.id, mes, ano]);

  useEffect(() => {
    let vivo = true;
    setCarregando(true); setFalhou(false);
    api.get<PaginaMovimentacoes>(urlDeMovimentacoes(conta.id, { mes, ano }, pagina, POR_PAGINA))
      .then(r => {
        if (!vivo) return;
        setItens(atuais => juntarPaginas(pagina === 1 ? [] : atuais, r.itens));
        setTotal(r.total);
        setTotais({ entradas: r.totalEntradas ?? 0, saidas: r.totalSaidas ?? 0 });
      })
      .catch(() => { if (vivo) setFalhou(true); })
      .finally(() => { if (vivo) setCarregando(false); });
    return () => { vivo = false; };
  }, [conta.id, mes, ano, pagina]);

  async function desativar() {
    setTrabalhando(true);
    try {
      await api.patch(`/api/financeiro/contas/${conta.id}/ativo`, {});
      sucesso('Conta desativada.');
      setDesativando(false);
      onVoltar();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível desativar a conta.');
    } finally { setTrabalhando(false); }
  }

  const lista = useMemo(() => filtrarMovimentacoes(itens, filtro), [itens, filtro]);

  return (
    <div className="fn-conta-detalhe">
      <button type="button" className="fn-voltar" onClick={onVoltar}><ChevronLeft size={16} /> Contas</button>
      <div className="fn-fatura-nome">
        <BankBadge bancoId={conta.banco} tamanho={26} />{conta.nome}
        <button type="button" className="btn-ghost fn-editar-cartao" aria-label="Editar conta" onClick={() => setEditando(true)}><Pencil size={15} /></button>
      </div>
      <section className="card fn-hero" aria-label="Saldo da conta">
        <div className="fn-rotulo">Saldo agora</div>
        <div className="fn-saldo" style={{ color: corDaMovimentacao(conta.saldoAtual) }}><NumeroAnimado valor={conta.saldoAtual} /></div>
        <button type="button" className="btn-secondary" onClick={() => setAjustando(true)}>Ajustar saldo</button>
      </section>

      <div className="fn-previsto" aria-label="Totais do mês">
        <span>Entradas <strong className="fn-verde"><NumeroAnimado valor={totais.entradas} /></strong></span>
        <span>Saídas <strong className="fn-verm"><NumeroAnimado valor={totais.saidas} /></strong></span>
      </div>

      <div className="fn-abas" role="tablist" aria-label="Tipo de movimentação">
        {ABAS.map(a => (
          <button key={a.key} type="button" role="tab" aria-selected={filtro === a.key}
            className={`fn-aba fn-aba-${a.key === 'entradas' ? 'receitas' : a.key === 'saidas' ? 'despesas' : 'todas'}${filtro === a.key ? ' on' : ''}`}
            onClick={() => setFiltro(a.key)}>{a.label}</button>
        ))}
      </div>

      {falhou ? (
        <p className="fn-aviso-erro" role="alert">Não consegui carregar as movimentações.</p>
      ) : carregando && itens.length === 0 ? (
        <div className="fn-carregando"><div className="layout-spinner" /></div>
      ) : lista.length === 0 ? (
        <p className="fn-vazio">Nenhuma movimentação {filtro === 'todas' ? 'neste mês' : 'com esse filtro'}.</p>
      ) : (
        lista.map(m => (
          <div key={m.id} className={`card fn-mov ${m.valor < 0 ? 'fn-mov-despesa' : 'fn-mov-receita'}`}>
            <div className="fn-mov-texto">
              <strong>{tituloDaMovimentacao(m)}</strong>
              <small>{diaMes(m.data)}</small>
            </div>
            <div className="fn-mov-valor">
              <strong style={{ color: corDaMovimentacao(m.valor) }}>{m.valor > 0 ? '+' : ''}{fmt(m.valor)}</strong>
            </div>
          </div>
        ))
      )}
      {!carregando && !falhou && itens.length < total && (
        <button type="button" className="btn-secondary" onClick={() => setPagina(p => p + 1)}>Ver mais ({total - itens.length})</button>
      )}
      <button type="button" className="btn-ghost fn-excluir" onClick={() => setDesativando(true)}>Desativar conta</button>

      {editando && <ContaFormSheet conta={conta} onFechar={() => setEditando(false)} onSalva={() => { setEditando(false); onContaMudou(); }} />}
      {ajustando && <AjusteSaldoSheet conta={conta} onFechar={() => setAjustando(false)} onAjustado={() => { setAjustando(false); onContaMudou(); }} />}
      {desativando && (
        <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) setDesativando(false); }}>
          <div className="modal" role="dialog" aria-label="Desativar conta" style={{ maxWidth: 380 }}>
            <div className="modal-body fn-form">
              <p>Desativar “{conta.nome}”? Ela some das listas, mas os lançamentos continuam guardados. Dá para reativar depois.</p>
              <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void desativar()}>Desativar</button>
              <button type="button" className="btn-ghost" onClick={() => setDesativando(false)}>Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
