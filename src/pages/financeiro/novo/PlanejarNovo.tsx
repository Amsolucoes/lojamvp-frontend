import { useCallback, useEffect, useState } from 'react';
import { Pencil, PiggyBank, Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import {
  categoriasComLimite, categoriasSemLimite, itensParaSalvar, mesAnoDaMeta, percentual, progressoMeta, receitasComMeta, receitasSemMeta,
  resumoDespesas, resumoReceitas, type PlanoMes, type TipoPlano,
} from '../../../utils/planejarNovo';
import { MESES_NOME } from '../../../utils/resumoMes';
import { MetaFormSheet } from './MetaFormSheet';
import { AportarMetaSheet, EditarLimiteSheet } from './SheetsPlanejarNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
type Aba = 'despesas' | 'receitas' | 'metas';
const ABAS: ReadonlyArray<{ key: Aba; label: string }> = [{ key: 'despesas', label: 'Despesas' }, { key: 'receitas', label: 'Receitas' }, { key: 'metas', label: 'Metas' }];

interface Editando { tipo: TipoPlano; categoriaId: string; nome: string; icone: string; valor: number }
interface Props { mes: number; ano: number } // mes 0-11

function Barra({ pct, alerta }: { pct: number; alerta?: boolean }) {
  return (
    <div className="fn-barra-limite" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.min(100, pct)}%` }} className={alerta ? 'fn-limite-alto' : ''} />
    </div>
  );
}

// Aba Planejar do novo financeiro: limites das despesas, metas de receita e metas de guardar dinheiro.
export function PlanejarNovo({ mes, ano }: Props) {
  const { sucesso, erro } = useToast();
  const [plano, setPlano] = useState<PlanoMes | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [aba, setAba] = useState<Aba>('despesas');
  const [editando, setEditando] = useState<Editando | null>(null);
  const [aportando, setAportando] = useState<PlanoMes['metas'][number] | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [metaForm, setMetaForm] = useState<{ meta: PlanoMes['metas'][number] | null } | null>(null);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try { setPlano(await api.get<PlanoMes>(`/api/financeiro/planejamento?ano=${ano}&mes=${mes + 1}`)); }
    catch { setPlano(null); setFalhou(true); }
  }, [ano, mes]);

  useEffect(() => { setPlano(null); void carregar(); }, [carregar]);

  async function salvarLimite(ativo: boolean, valor: number) {
    if (!plano || !editando) return;
    setSalvando(true);
    try {
      await api.put('/api/financeiro/planejamento/categorias', { itens: itensParaSalvar(plano, { tipo: editando.tipo, categoriaId: editando.categoriaId, ativo, valor }) });
      sucesso('Planejamento salvo.');
      setEditando(null);
      await carregar();
    } catch (e) { erro((e as Error).message || 'Não foi possível salvar.'); }
    finally { setSalvando(false); }
  }

  async function guardar(valorComSinal: number) {
    if (!aportando) return;
    setSalvando(true);
    try {
      await api.post(`/api/financeiro/planejamento/metas/${aportando.id}/aportar`, { valor: valorComSinal });
      sucesso(valorComSinal > 0 ? 'Valor guardado!' : 'Valor retirado.');
      setAportando(null);
      await carregar();
    } catch (e) { erro((e as Error).message || 'Não foi possível guardar.'); }
    finally { setSalvando(false); }
  }

  if (falhou) return <p className="fn-aviso-erro" role="alert">Não consegui carregar o planejamento deste mês.</p>;
  if (!plano) return <div className="fn-carregando"><div className="layout-spinner" /></div>;

  const desp = resumoDespesas(plano);
  const rec = resumoReceitas(plano);
  const mesNome = MESES_NOME[mes].toLowerCase();

  return (
    <div className="fn-planejar">
      <div className="fn-abas" role="tablist" aria-label="O que planejar">
        {ABAS.map(a => (
          <button key={a.key} type="button" role="tab" aria-selected={aba === a.key}
            className={`fn-aba fn-aba-${a.key === 'receitas' ? 'receitas' : a.key === 'despesas' ? 'despesas' : 'todas'}${aba === a.key ? ' on' : ''}`}
            onClick={() => setAba(a.key)}>{a.label}</button>
        ))}
      </div>

      {aba === 'despesas' && (
        <>
          <section className="card fn-hero" aria-label="Despesas planejadas">
            <div className="fn-rotulo">Despesas planejadas · {mesNome}</div>
            {desp.planejado <= 0 ? (
              <p className="fn-fatura-info">Defina um limite para cada categoria e acompanhe aqui o quanto já gastou.</p>
            ) : (
              <>
                <div className="fn-saldo"><NumeroAnimado valor={desp.gasto} /></div>
                <div className="fn-fatura-info">de {fmt(desp.planejado)} planejados</div>
                <Barra pct={desp.percentual} alerta={desp.resta < 0} />
                <strong style={{ color: desp.resta < 0 ? 'var(--red)' : 'var(--green)' }}>
                  {desp.resta < 0 ? `Passou ${fmt(-desp.resta)}` : `Restam ${fmt(desp.resta)}`}
                </strong>
              </>
            )}
          </section>
          {categoriasComLimite(plano).map(c => {
            const pct = percentual(c.gasto, c.valor);
            return (
              <button key={c.categoriaId} type="button" className="card fn-plano-linha"
                onClick={() => setEditando({ tipo: 'pagar', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: c.valor })}>
                <div className="fn-plano-topo"><span>{c.icone} {c.nome}</span><strong>{pct}%</strong></div>
                <Barra pct={pct} alerta={pct >= 100} />
                <div className="fn-cartao-rodape"><span>Gasto {fmt(c.gasto)}</span><span>Limite {fmt(c.valor)}</span></div>
              </button>
            );
          })}
          {categoriasSemLimite(plano).length > 0 && <div className="fn-secao">Sem limite</div>}
          {categoriasSemLimite(plano).map(c => (
            <button key={c.categoriaId} type="button" className="card fn-plano-linha fn-plano-sem"
              onClick={() => setEditando({ tipo: 'pagar', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: 0 })}>
              <div className="fn-plano-topo"><span>{c.icone} {c.nome}</span><small>Gasto {fmt(c.gasto)} · definir limite</small></div>
            </button>
          ))}
          {plano.categorias.length === 0 && <p className="fn-vazio">Nenhuma categoria de despesa cadastrada.</p>}
        </>
      )}

      {aba === 'receitas' && (
        <>
          <section className="card fn-hero" aria-label="Receitas esperadas">
            <div className="fn-rotulo">Receitas esperadas · {mesNome}</div>
            {rec.planejado <= 0 ? (
              <p className="fn-fatura-info">Diga quanto espera receber em cada categoria e acompanhe aqui o que já entrou.</p>
            ) : (
              <>
                <div className="fn-saldo" style={{ color: 'var(--green)' }}><NumeroAnimado valor={rec.recebido} /></div>
                <div className="fn-fatura-info">de {fmt(rec.planejado)} esperados</div>
                <Barra pct={rec.percentual} />
                <strong>{rec.falta > 0 ? `Faltam ${fmt(rec.falta)}` : 'Meta do mês batida!'}</strong>
              </>
            )}
          </section>
          {receitasComMeta(plano).map(c => {
            const pct = percentual(c.recebido, c.valor);
            return (
              <button key={c.categoriaId} type="button" className="card fn-plano-linha"
                onClick={() => setEditando({ tipo: 'receber', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: c.valor })}>
                <div className="fn-plano-topo"><span>{c.icone} {c.nome}</span><strong>{pct}%</strong></div>
                <Barra pct={pct} />
                <div className="fn-cartao-rodape"><span>Recebido {fmt(c.recebido)}</span><span>Esperado {fmt(c.valor)}</span></div>
              </button>
            );
          })}
          {receitasSemMeta(plano).length > 0 && <div className="fn-secao">Sem meta</div>}
          {receitasSemMeta(plano).map(c => (
            <button key={c.categoriaId} type="button" className="card fn-plano-linha fn-plano-sem"
              onClick={() => setEditando({ tipo: 'receber', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: 0 })}>
              <div className="fn-plano-topo"><span>{c.icone} {c.nome}</span><small>Recebido {fmt(c.total)} · definir meta</small></div>
            </button>
          ))}
          {plano.categoriasReceita.length === 0 && <p className="fn-vazio">Nenhuma categoria de receita cadastrada.</p>}
        </>
      )}

      {aba === 'metas' && (
        <>
          {plano.metas.length === 0 && <p className="fn-vazio">Nenhuma meta ainda. Crie uma para acompanhar quanto já guardou.</p>}
          {plano.metas.map(m => {
            const p = progressoMeta(m);
            const ate = mesAnoDaMeta(m.dataAlvo);
            return (
              <div key={m.id} className="card fn-plano-linha">
                <div className="fn-plano-topo"><span>{m.icone ?? '🎯'} {m.nome}</span><strong>{p.percentual}%</strong></div>
                <Barra pct={p.percentual} />
                <div className="fn-cartao-rodape"><span>Guardado {fmt(m.valorGuardado)}</span><span>Meta {fmt(m.valorAlvo)}</span></div>
                <div className="fn-fatura-info">
                  {p.concluida ? 'Meta concluída! 🎉' : `Faltam ${fmt(p.falta)}${ate ? ` até ${ate}` : ''}${m.porMes ? ` · ${fmt(m.porMes)} por mês` : ''}`}
                </div>
                <div className="fn-plano-acoes">
                  <button type="button" className="btn-secondary fn-guardar" onClick={() => setAportando(m)}><PiggyBank size={16} /> Guardar ou retirar</button>
                  <button type="button" className="btn-secondary fn-guardar" aria-label={`Editar meta ${m.nome}`} onClick={() => setMetaForm({ meta: m })}><Pencil size={16} /></button>
                </div>
              </div>
            );
          })}
          <button type="button" className="btn-secondary fn-guardar" onClick={() => setMetaForm({ meta: null })}><Plus size={16} /> Nova meta</button>
        </>
      )}

      {editando && (
        <EditarLimiteSheet key={`${editando.tipo}-${editando.categoriaId}`} nome={editando.nome} icone={editando.icone} tipo={editando.tipo}
          valorInicial={editando.valor} salvando={salvando} onSalvar={(a, v) => void salvarLimite(a, v)} onFechar={() => setEditando(null)} />
      )}
      {metaForm && <MetaFormSheet key={metaForm.meta?.id ?? 'nova'} meta={metaForm.meta} onFechar={() => setMetaForm(null)} onSalva={() => { setMetaForm(null); void carregar(); }} />}
      {aportando && <AportarMetaSheet key={aportando.id} meta={aportando} salvando={salvando} onConfirmar={v => void guardar(v)} onFechar={() => setAportando(null)} />}
    </div>
  );
}
