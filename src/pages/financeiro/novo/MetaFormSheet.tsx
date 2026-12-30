import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import { erroDaMeta, formDaMeta, formMetaVazio, ICONES_META, montarMeta, type FormMeta } from '../../../utils/metasNovo';
import type { MetaPlano } from '../../../utils/planejarNovo';
import { CampoDataNovo } from './CampoDataNovo';

interface Props { meta: MetaPlano | null; onFechar: () => void; onSalva: () => void }

// Janela de criar uma meta nova ou editar/excluir uma existente.
export function MetaFormSheet({ meta, onFechar, onSalva }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormMeta>(() => (meta ? formDaMeta(meta) : formMetaVazio()));
  const [salvando, setSalvando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  function mudar<K extends keyof FormMeta>(campo: K, valor: FormMeta[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function executar(acao: () => Promise<unknown>, ok: string, falha: string) {
    setSalvando(true);
    try { await acao(); sucesso(ok); onSalva(); }
    catch (e) { erro((e as Error).message || falha); }
    finally { setSalvando(false); }
  }

  function salvar() {
    const msg = erroDaMeta(form);
    if (msg) { setAviso(msg); return; }
    void executar(() => (meta ? api.put(`/api/financeiro/planejamento/metas/${meta.id}`, montarMeta(form)) : api.post('/api/financeiro/planejamento/metas', montarMeta(form))),
      meta ? 'Meta atualizada.' : 'Meta criada!', 'Não foi possível salvar a meta.');
  }
  const excluir = () => executar(() => api.delete(`/api/financeiro/planejamento/metas/${meta!.id}`), 'Meta excluída.', 'Não foi possível excluir a meta.');

  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={meta ? 'Editar meta' : 'Nova meta'} style={{ maxWidth: 440 }}>
        <div className="modal-header">
          <h2 style={{ fontSize: 16, fontWeight: 600 }}>{excluindo ? 'Excluir meta' : meta ? 'Editar meta' : 'Nova meta'}</h2>
          <button type="button" className="btn-ghost" aria-label="Fechar" onClick={onFechar}><X size={16} /></button>
        </div>
        <div className="modal-body fn-form">
          {excluindo && meta ? (
            <>
              <p>Excluir a meta “{meta.nome}”? O que você guardou nela deixa de ser acompanhado. Não dá para desfazer.</p>
              <button type="button" className="btn-primary fn-excluir-confirma" disabled={salvando} onClick={() => void excluir()}>Excluir</button>
              <button type="button" className="btn-ghost" onClick={() => setExcluindo(false)}>Cancelar</button>
            </>
          ) : (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-mt-nome">Nome</label>
                <input id="fn-mt-nome" value={form.nome} onChange={e => mudar('nome', e.target.value)} placeholder="Ex.: viagem de férias" />
              </div>
              <div className="form-group">
                <span className="form-label">Ícone</span>
                <div className="fn-icones" role="radiogroup" aria-label="Ícone da meta">
                  {ICONES_META.map(i => (
                    <button key={i} type="button" role="radio" aria-checked={form.icone === i} aria-label={`Ícone ${i}`} className={`fn-icone${form.icone === i ? ' on' : ''}`} onClick={() => mudar('icone', i)}>{i}</button>
                  ))}
                </div>
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-mt-alvo">Quanto quer juntar</label>
                <CampoValorCalculadora id="fn-mt-alvo" value={form.valorAlvo} onChange={v => mudar('valorAlvo', v)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-mt-guardado">Já guardado (opcional)</label>
                <CampoValorCalculadora id="fn-mt-guardado" value={form.valorGuardado} onChange={v => mudar('valorGuardado', v)} />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="fn-mt-data">Até quando (opcional)</label>
                <CampoDataNovo id="fn-mt-data" tipo="month" value={form.dataAlvo} onChange={v => mudar('dataAlvo', v)} />
              </div>
              {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
              <button type="button" className="btn-primary" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
              {meta && <button type="button" className="btn-ghost fn-excluir" onClick={() => setExcluindo(true)}>Excluir meta</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
