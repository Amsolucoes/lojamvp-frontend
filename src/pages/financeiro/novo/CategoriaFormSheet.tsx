import { useState } from 'react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { ICONES_CATEGORIA, ICONES_PRINCIPAIS, SUBTITULO_CATEGORIA, iconeDaCategoria, payloadDaCategoria, type FormCategoria } from '../../../utils/categoria';
import type { CategoriaLista } from '../../../utils/contasNovo';

const TIPOS: ReadonlyArray<{ valor: string; rotulo: string }> = [{ valor: 'pagar', rotulo: 'Despesa' }, { valor: 'receber', rotulo: 'Receita' }, { valor: 'ambos', rotulo: 'Ambas' }];

interface Props { categoria: CategoriaLista | null; tipoInicial?: string; onFechar: () => void; onSalva: () => void }

// Janela de nova categoria (ou de editar uma): tipo, nome e ícone, no layout do protótipo.
export function CategoriaFormSheet({ categoria, tipoInicial = 'pagar', onFechar, onSalva }: Props) {
  const { sucesso, erro } = useToast();
  const [form, setForm] = useState<FormCategoria>(() => (categoria
    ? { nome: categoria.nome, tipo: categoria.tipo, icone: iconeDaCategoria(categoria.icone) }
    : { nome: '', tipo: tipoInicial, icone: ICONES_PRINCIPAIS[0] }));
  const [todos, setTodos] = useState(() => !!categoria && !ICONES_PRINCIPAIS.includes(iconeDaCategoria(categoria.icone)));
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function mudar<K extends keyof FormCategoria>(campo: K, valor: FormCategoria[K]) { setForm(f => ({ ...f, [campo]: valor })); setAviso(null); }

  async function salvar() {
    if (!form.nome.trim()) { setAviso('Dê um nome à categoria.'); return; }
    setSalvando(true);
    try {
      if (categoria) await api.put(`/api/financeiro/categorias/${categoria.id}`, payloadDaCategoria(form));
      else await api.post('/api/financeiro/categorias', payloadDaCategoria(form));
      sucesso(categoria ? 'Categoria atualizada.' : 'Categoria criada!');
      onSalva();
    } catch (e) {
      erro((e as Error).message || 'Não foi possível salvar a categoria.');
    } finally { setSalvando(false); }
  }

  const icones = todos ? ICONES_CATEGORIA : ICONES_PRINCIPAIS;
  return (
    <div className="modal-overlay fn-sheet-calc" onClick={e => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="modal" role="dialog" aria-label={categoria ? 'Editar categoria' : 'Nova categoria'} style={{ maxWidth: 440 }}>
        <div className="modal-body fn-form fn-form-p">
          <h2 className="fn-form-titulo">{categoria ? 'Editar categoria' : 'Nova categoria'}</h2>
          <p className="fn-form-sub">{SUBTITULO_CATEGORIA[form.tipo]}</p>
          <div className="fn-seg" role="group" aria-label="Tipo da categoria">
            {TIPOS.map(t => (
              <button key={t.valor} type="button" aria-pressed={form.tipo === t.valor} className={form.tipo === t.valor ? 'on' : ''} onClick={() => mudar('tipo', t.valor)}>{t.rotulo}</button>
            ))}
          </div>
          <div className="fn-campo">
            <label className="fn-campo-rotulo" htmlFor="fn-cat-nome">Nome</label>
            <input id="fn-cat-nome" value={form.nome} onChange={e => mudar('nome', e.target.value)} placeholder="Ex.: Educação, Pets, Viagem" />
          </div>
          <div className="fn-campo">
            <span className="fn-campo-rotulo" id="fn-cat-icone">Ícone</span>
            <div className="fn-icones" role="group" aria-labelledby="fn-cat-icone">
              {icones.map(i => (
                <button key={i} type="button" className={`fn-icone${form.icone === i ? ' on' : ''}`} aria-label={`Ícone ${i}`} aria-pressed={form.icone === i} onClick={() => mudar('icone', i)}>{i}</button>
              ))}
            </div>
            <button type="button" className="fn-editar-link fn-link-linha" aria-expanded={todos} onClick={() => setTodos(v => !v)}>{todos ? 'Menos ícones ▴' : 'Mais ícones ▾'}</button>
          </div>
          {aviso && <p className="fn-aviso-erro" role="alert">{aviso}</p>}
          <div className="fn-acoes">
            <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={salvando} onClick={() => void salvar()}>{salvando ? 'Salvando…' : categoria ? 'Salvar' : 'Criar categoria'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
