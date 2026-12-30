import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { CampoValorCalculadora } from '../../../components/CampoValorCalculadora';
import type { LinhaFatura } from '../../../utils/cartoesNovo';
import {
  compraTemSerie, erroDaEdicaoCompra, formDaCompra, montarEdicaoCompra, rotulosEscopoCompra, urlExcluirCompra, type EscopoCompra, type FormEdicaoCompra,
} from '../../../utils/comprasCartaoNovo';
import { CampoTagsNovo } from './CampoTagsNovo';
import { categoriasDoTipo } from '../../../utils/lancamentoNovo';
import { CampoDataNovo } from './CampoDataNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

interface Categoria { id: string; nome: string; tipo: string; icone: string | null }
type Passo = 'editar' | 'excluir';
interface Props { compra: LinhaFatura; onFechar: () => void; onMudou: () => void }

// Janela de uma compra da fatura: ver, editar e excluir (em compra parcelada ou fixa pergunta se vale só para esta).
export function AcoesCompraCartaoSheet({ compra, onFechar, onMudou }: Props) {
  const { sucesso, erro } = useToast();
  const [passo, setPasso] = useState<Passo>('editar');
  const [escopo, setEscopo] = useState<EscopoCompra>('unica');
  const [form, setForm] = useState<FormEdicaoCompra>(() => formDaCompra(compra));
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [trabalhando, setTrabalhando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const serie = compraTemSerie(compra);
  const rotulos = rotulosEscopoCompra(compra.modo);

  useEffect(() => {
    if (passo !== 'editar' || categorias.length > 0) return;
    let vivo = true;
    api.get<Categoria[]>('/api/financeiro/categorias').then(c => { if (vivo) setCategorias(c); }).catch(() => { /* sem lista */ });
    return () => { vivo = false; };
  }, [passo, categorias.length]);

  async function executar(acao: () => Promise<unknown>, ok: string) {
    setTrabalhando(true);
    try { await acao(); sucesso(ok); onMudou(); }
    catch (e) { erro((e as Error).message || 'Não foi possível concluir.'); }
    finally { setTrabalhando(false); }
  }

  function salvar(escopo: EscopoCompra) {
    const msg = erroDaEdicaoCompra(form);
    if (msg) { setAviso(msg); return; }
    const { url, corpo } = montarEdicaoCompra(compra.id, form, escopo);
    void executar(() => api.put(url, corpo), 'Compra atualizada.');
  }
  const excluir = (escopo: EscopoCompra) => executar(() => api.delete(urlExcluirCompra(compra.id, escopo)), 'Compra excluída.');
  function mudar<K extends keyof FormEdicaoCompra>(campo: K, valor: FormEdicaoCompra[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  const titulo = passo === 'excluir' ? 'Excluir compra' : 'Editar compra';
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={`Compra: ${compra.descricao}`} style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          {passo === 'editar' && (
            <>
              <h2 className="fn-form-titulo">{titulo}</h2>
              <p className="fn-form-sub">{compra.parcela ? `Parcela ${compra.parcela}. ` : ''}{compra.modo === 'fixa' ? 'Compra fixa todo mês. ' : ''}{fmt(compra.valor)} em {dataBr(compra.data)}.</p>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ec-desc">Descrição</label>
                <input id="fn-ec-desc" value={form.descricao} onChange={e => mudar('descricao', e.target.value)} />
              </div>
              <div className="fn-dois">
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-ec-valor">{compra.modo === 'parcelada' ? 'Valor da parcela' : 'Valor (R$)'}</label>
                  <CampoValorCalculadora id="fn-ec-valor" value={form.valor} onChange={v => mudar('valor', v)} />
                </div>
                <div className="fn-campo">
                  <label className="fn-campo-rotulo" htmlFor="fn-ec-data">Data da compra</label>
                  <CampoDataNovo id="fn-ec-data" value={form.data} onChange={v => mudar('data', v)} />
                </div>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ec-cat">Categoria</label>
                <select id="fn-ec-cat" value={form.categoriaId} onChange={e => mudar('categoriaId', e.target.value)}>
                  <option value="">Escolha…</option>
                  {categoriasDoTipo(categorias, 'pagar').map(c => <option key={c.id} value={c.id}>{c.icone ? `${c.icone} ` : ''}{c.nome}</option>)}
                </select>
              </div>
              <div className="fn-campo">
                <label className="fn-campo-rotulo" htmlFor="fn-ec-obs">Observação <span>(opcional)</span></label>
                <textarea id="fn-ec-obs" rows={2} maxLength={200} placeholder="Ex.: combinado por WhatsApp, nota fiscal 1234" value={form.observacao} onChange={e => mudar('observacao', e.target.value)} />
              </div>
              <CampoTagsNovo value={form.tags} onChange={t => mudar('tags', t)} />
              {serie && (
                <div className="fn-campo">
                  <span className="fn-campo-rotulo" id="fn-ec-escopo">Aplicar a</span>
                  <div className="fn-seg" role="group" aria-labelledby="fn-ec-escopo">
                    {(['unica', 'todas'] as EscopoCompra[]).map(e => (
                      <button key={e} type="button" aria-pressed={escopo === e} className={escopo === e ? 'on' : ''} onClick={() => setEscopo(e)}>{rotulos[e]}</button>
                    ))}
                  </div>
                </div>
              )}
              {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
              <div className="fn-acoes">
                <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
                <button type="button" className="btn-primary" disabled={trabalhando} onClick={() => salvar(escopo)}>{trabalhando ? 'Salvando…' : 'Salvar alterações'}</button>
              </div>
              <button type="button" className="fn-perigo" onClick={() => setPasso('excluir')}>Excluir compra</button>
            </>
          )}

          {passo === 'excluir' && (
            <>
              <h2 className="fn-form-titulo">{titulo}</h2>
              <p className="fn-form-sub">“{compra.descricao}” · {fmt(compra.valor)} em {dataBr(compra.data)}. A fatura é recalculada.</p>
              {serie ? (
                <>
                  <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('unica')}>{rotulos.unica}</button>
                  <button type="button" className="btn-secondary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('todas')}>{rotulos.todas}</button>
                </>
              ) : (
                <button type="button" className="btn-primary fn-excluir-confirma" disabled={trabalhando} onClick={() => void excluir('unica')}>Excluir</button>
              )}
              <button type="button" className="btn-ghost" onClick={() => setPasso('editar')}>Voltar</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
