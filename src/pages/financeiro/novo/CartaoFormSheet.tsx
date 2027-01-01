import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { BANDEIRAS } from '../../../utils/bandeiras';
import { CORES_DO_CARTAO, visualDoCartao } from '../../../utils/cartaoVisualNovo';
import type { CartaoNovo } from '../../../utils/cartoesNovo';
import { erroDoCartao, formCartaoVazio, formDoCartao, montarCartao, type FormCartao } from '../../../utils/comprasCartaoNovo';

interface Conta { id: string; nome: string; ativa: boolean; banco?: string | null }
interface Props { cartao: CartaoNovo | null; onFechar: () => void; onSalvo: () => void }

// Janela de cadastrar um cartão novo ou editar os dados de um existente.
export function CartaoFormSheet({ cartao, onFechar, onSalvo }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormCartao>(() => (cartao ? formDoCartao(cartao) : formCartaoVazio('')));
  const [contas, setContas] = useState<Conta[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    api.get<Conta[]>('/api/financeiro/contas').then(c => {
      if (!vivo) return;
      const ativas = c.filter(x => x.ativa);
      setContas(ativas);
      setForm(f => (f.contaBancariaId || !ativas[0] ? f : { ...f, contaBancariaId: ativas[0].id }));
    }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, []);

  const visual = visualDoCartao(form.nome, contas.find(c => c.id === form.contaBancariaId)?.banco, form.cor);
  function mudar<K extends keyof FormCartao>(campo: K, valor: FormCartao[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    const msg = erroDoCartao(form);
    if (msg) { setAviso(msg); return; }
    setSalvando(true);
    try {
      if (cartao) await api.put(`/api/financeiro/cartoes/${cartao.id}`, montarCartao(form));
      else await api.post('/api/financeiro/cartoes', montarCartao(form));
      sucesso(cartao ? 'Cartão atualizado.' : 'Cartão criado!');
      onSalvo();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível salvar o cartão.');
    } finally { setSalvando(false); }
  }

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={cartao ? 'Editar cartão' : 'Novo cartão'} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{cartao ? 'Editar cartão' : 'Novo cartão'}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-nome">Nome</label>
            <input id="fn-ct-nome" value={form.nome} onChange={e => mudar('nome', e.target.value)} placeholder="Ex.: Nubank" />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-band">Bandeira</label>
            <select id="fn-ct-band" value={form.bandeira} onChange={e => mudar('bandeira', e.target.value)}>
              <option value="">Não informar</option>
              {BANDEIRAS.map(b => <option key={b.id} value={b.id}>{b.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-limite">Limite</label>
            <CampoValorCalculadora id="fn-ct-limite" value={form.limite} onChange={v => mudar('limite', v)} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-fecha">Dia em que a fatura fecha</label>
            <input id="fn-ct-fecha" type="number" min={1} max={31} value={form.diaFechamento || ''} onChange={e => mudar('diaFechamento', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-vence">Dia em que a fatura vence</label>
            <input id="fn-ct-vence" type="number" min={1} max={31} value={form.diaVencimento || ''} onChange={e => mudar('diaVencimento', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-conta">Conta que paga a fatura</label>
            <select id="fn-ct-conta" value={form.contaBancariaId} onChange={e => mudar('contaBancariaId', e.target.value)}>
              <option value="">Escolha…</option>
              {contas.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="fn-ct-juros">Juros do rotativo (% ao mês)</label>
            <input id="fn-ct-juros" type="number" min={0} step="0.01" value={form.taxaJurosMensal || ''} onChange={e => mudar('taxaJurosMensal', Number(e.target.value))} />
          </div>
          <div className="form-group">
            <span className="form-label" id="fn-ct-cor">Cor do cartão</span>
            <div className="fn-cor-previa" aria-label="Prévia do cartão" style={{ background: visual.fundo, color: visual.texto }}>{form.nome.trim() || 'Seu cartão'}</div>
            <div className="fn-cores" role="group" aria-labelledby="fn-ct-cor">
              <button type="button" className={`fn-cor-auto${form.cor === '' ? ' on' : ''}`} aria-pressed={form.cor === ''} onClick={() => mudar('cor', '')}>Automática</button>
              {CORES_DO_CARTAO.map(c => (
                <button key={c.hex} type="button" className={`fn-cor${form.cor === c.hex ? ' on' : ''}`} style={{ background: c.hex }} aria-label={c.nome} aria-pressed={form.cor === c.hex} onClick={() => mudar('cor', c.hex)} />
              ))}
              <label className="fn-cor-outra">Outra<input type="color" aria-label="Outra cor" value={form.cor || '#444444'} onChange={e => mudar('cor', e.target.value)} /></label>
            </div>
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  );
}
