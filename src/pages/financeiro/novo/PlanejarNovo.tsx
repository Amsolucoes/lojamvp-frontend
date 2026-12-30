import { useCallback, useEffect, useState } from 'react';
import { Pencil, PiggyBank, Plus } from 'lucide-react';
import { api } from '../../../services/api';
import { useToast } from '../../../context/ToastContext';
import { NumeroAnimado } from '../../../components/NumeroAnimado';
import { dataLocalISO } from '../../../utils/data';
import { linhasDaFatura, type CartaoNovo, type FaturaNova, type LinhaFatura } from '../../../utils/cartoesNovo';
import { deLinhaPagar, type Movimento } from '../../../utils/movimentosNovo';
import {
  categoriasComLimite, categoriasSemLimite, dividirGasto, itensParaSalvar, mesesDaFaturaDaCompra, mesAnoDaMeta, percentual, progressoMeta, receitasComMeta, receitasSemMeta,
  resumoDespesas, resumoReceitas, type ItemDetalhe, type PlanoMes, type TipoPlano,
} from '../../../utils/planejarNovo';
import { MESES_NOME } from '../../../utils/resumoMes';
import { AcoesCompraCartaoSheet } from './AcoesCompraCartaoSheet';
import { AcoesMovimentoSheet } from './AcoesMovimentoSheet';
import { BarraPlano, CategoriaPlanoNovo } from './CategoriaPlanoNovo';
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
  const [detalhes, setDetalhes] = useState<Record<string, ItemDetalhe[] | 'erro'>>({});
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [movimentoAberto, setMovimentoAberto] = useState<Movimento | null>(null);
  const [compraAberta, setCompraAberta] = useState<LinhaFatura | null>(null);
  const [metaForm, setMetaForm] = useState<{ meta: PlanoMes['metas'][number] | null } | null>(null);

  const carregar = useCallback(async () => {
    setFalhou(false);
    try { setPlano(await api.get<PlanoMes>(`/api/financeiro/planejamento?ano=${ano}&mes=${mes + 1}`)); }
    catch { setPlano(null); setFalhou(true); }
  }, [ano, mes]);

  useEffect(() => { setPlano(null); setDetalhes({}); setAbertas(new Set()); void carregar(); }, [carregar]);

  // Lançamentos de cada categoria (para separar o que já aconteceu do que ainda é previsto e para a lista ao tocar).
  const buscarDetalhe = useCallback((nome: string) => {
    api.get<{ itens: ItemDetalhe[] }>(`/api/financeiro/balanco-detalhe?ano=${ano}&mes=${mes + 1}&categoria=${encodeURIComponent(nome)}&desmembrar=true`)
      .then(r => setDetalhes(d => ({ ...d, [nome]: r.itens ?? [] })))
      .catch(() => setDetalhes(d => ({ ...d, [nome]: 'erro' })));
  }, [ano, mes]);
  useEffect(() => {
    if (!plano) return;
    for (const c of categoriasComLimite(plano)) buscarDetalhe(c.nome);
  }, [plano, buscarDetalhe]);

  function alternar(nome: string) {
    setAbertas(a => { const n = new Set(a); if (n.has(nome)) n.delete(nome); else n.add(nome); return n; });
    if (!detalhes[nome]) buscarDetalhe(nome);
  }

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

  // Abre para editar o lançamento tocado na lista de uma categoria: a conta avulsa pela lista do mês e a compra de cartão pela fatura dela.
  async function abrirItem(item: ItemDetalhe) {
    try {
      if (item.origem === 'avulso') {
        const linhas = await api.get<Parameters<typeof deLinhaPagar>[0][]>(`/api/financeiro/pagar-unificado?ano=${ano}&mes=${mes + 1}&modo=agrupado`);
        const linha = linhas.find(l => l.id === item.id);
        if (!linha) throw new Error('não achou');
        setMovimentoAberto(deLinhaPagar(linha));
        return;
      }
      const cartao = (await api.get<CartaoNovo[]>('/api/financeiro/cartoes')).find(c => c.nome === item.cartaoNome);
      if (!cartao) throw new Error('não achou o cartão');
      for (const m of mesesDaFaturaDaCompra(item.data)) {
        const fatura = await api.get<FaturaNova>(`/api/financeiro/cartoes/${cartao.id}/fatura?ano=${m.ano}&mes=${m.mes}`);
        const compra = linhasDaFatura(fatura).find(l => l.id === item.id);
        if (compra) { setCompraAberta(compra); return; }
      }
      throw new Error('não achou a compra');
    } catch { erro('Não consegui abrir este lançamento.'); }
  }

  function depoisDeEditar() {
    setMovimentoAberto(null); setCompraAberta(null);
    abertas.forEach(nome => buscarDetalhe(nome));   // as listas abertas mostram o valor novo
    void carregar();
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
  const hoje = dataLocalISO();
  const comLimite = categoriasComLimite(plano);
  const semLimite = categoriasSemLimite(plano);
  const previstoDe = (nome: string) => { const d = detalhes[nome]; return Array.isArray(d) ? dividirGasto(d, hoje).prev : 0; };
  const previstoTotal = comLimite.reduce((t, c) => t + Math.min(c.gasto, previstoDe(c.nome)), 0);
  const entradas = plano.categoriasReceita.reduce((t, c) => t + c.total, 0);
  const recebidoMes = plano.categoriasReceita.reduce((t, c) => t + c.recebido, 0);
  const esperada = plano.receita ?? rec.planejado;
  const sobra = esperada - desp.planejado;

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
          <section className="card fn-hero fn-hero-plano" aria-label="Despesas planejadas">
            <div className="fn-rotulo">Despesas planejadas · {mesNome}</div>
            {desp.planejado <= 0 ? (
              <p className="fn-fatura-info">Defina um limite para cada categoria e acompanhe aqui o quanto já gastou.</p>
            ) : (
              <>
                <div className="fn-saldo"><NumeroAnimado valor={desp.gasto} /></div>
                <div className="fn-linha">
                  <span>de {fmt(desp.planejado)} planejados</span>
                  <b style={{ color: desp.resta < 0 ? 'var(--red)' : 'var(--green)' }}>{desp.resta < 0 ? `Passou ${fmt(-desp.resta)}` : `Restam ${fmt(desp.resta)}`}</b>
                </div>
                <BarraPlano real={Math.max(0, desp.gasto - previstoTotal)} prev={previstoTotal} limite={desp.planejado} rotulo={`${desp.percentual}% do planejado`} />
                <div className="fn-trio">
                  <div><span className="fn-rotulo">Planejado</span><b>{fmt(desp.planejado)}</b></div>
                  <div><span className="fn-rotulo">Realizado</span><b>{fmt(Math.max(0, desp.gasto - previstoTotal))}</b></div>
                  <div><span className="fn-rotulo">Previsto</span><b>{fmt(previstoTotal)}</b></div>
                </div>
                <div className="fn-legenda"><span>■ já aconteceu</span><span>▨ ainda previsto</span></div>
              </>
            )}
          </section>

          <section className="card fn-receita-mes" aria-label="Receita do mês">
            <div className="fn-receita-topo">
              <span className="fn-rotulo">Receita do mês</span>
              <button type="button" className="fn-editar-link" onClick={() => setAba('receitas')}>✎ Editar</button>
            </div>
            <div className="fn-receita-valor"><strong>{fmt(entradas)}</strong> <span>de {fmt(esperada)} esperados</span></div>
            <BarraPlano real={recebidoMes} prev={Math.max(0, entradas - recebidoMes)} limite={esperada} semAlerta rotulo="Recebido e previsto" />
            <div className="fn-linha"><span>Sobra planejada</span><b style={{ color: sobra < 0 ? 'var(--red)' : 'var(--green)' }}>{sobra > 0 ? '+' : sobra < 0 ? '−' : ''}{fmt(Math.abs(sobra))}</b></div>
            <small className="fn-fatura-info">Receita esperada menos as despesas planejadas.</small>
          </section>

          <div className="fn-rotulo fn-titulo-lista">Categorias com limite · {comLimite.length}</div>
          {comLimite.length === 0 && <p className="fn-vazio">Nenhuma categoria com limite ainda.</p>}
          {comLimite.map(c => (
            <CategoriaPlanoNovo key={c.categoriaId} c={c} comLimite previsto={previstoDe(c.nome)} aberto={abertas.has(c.nome)} itens={detalhes[c.nome] ?? null} hoje={hoje}
              onAlternar={() => alternar(c.nome)} onAbrirItem={i => void abrirItem(i)}
              onEditar={() => setEditando({ tipo: 'pagar', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: c.valor })} />
          ))}
          {semLimite.length > 0 && <div className="fn-rotulo fn-titulo-lista">Sem limite</div>}
          {semLimite.map(c => c.gasto > 0 ? (
            <CategoriaPlanoNovo key={c.categoriaId} c={c} comLimite={false} previsto={0} aberto={abertas.has(c.nome)} itens={detalhes[c.nome] ?? null} hoje={hoje}
              onAlternar={() => alternar(c.nome)} onAbrirItem={i => void abrirItem(i)}
              onEditar={() => setEditando({ tipo: 'pagar', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: 0 })} />
          ) : (
            <button key={c.categoriaId} type="button" className="card fn-plano-linha fn-plano-sem"
              onClick={() => setEditando({ tipo: 'pagar', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: 0 })}>
              <div className="fn-plano-topo"><span className="fn-plano-nome"><span className="fn-ic fn-ic-prev" aria-hidden="true">{c.icone}</span>{c.nome}</span><small>definir limite</small></div>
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
                <div className="fn-plano-topo"><span className="fn-plano-nome"><span className="fn-ic fn-ic-ent" aria-hidden="true">{c.icone}</span>{c.nome}</span><strong>{pct}%</strong></div>
                <Barra pct={pct} />
                <div className="fn-plano-rodape"><span>Recebido {fmt(c.recebido)} de {fmt(c.valor)}</span><span className="fn-editar-link">✎ Editar</span></div>
              </button>
            );
          })}
          {receitasSemMeta(plano).length > 0 && <div className="fn-secao">Sem meta</div>}
          {receitasSemMeta(plano).map(c => (
            <button key={c.categoriaId} type="button" className="card fn-plano-linha fn-plano-sem"
              onClick={() => setEditando({ tipo: 'receber', categoriaId: c.categoriaId, nome: c.nome, icone: c.icone, valor: 0 })}>
              <div className="fn-plano-topo"><span className="fn-plano-nome"><span className="fn-ic fn-ic-prev" aria-hidden="true">{c.icone}</span>{c.nome}</span><small>Recebido {fmt(c.total)} · definir meta</small></div>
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
                <div className="fn-plano-topo"><span className="fn-plano-nome"><span className="fn-ic fn-ic-ent" aria-hidden="true">{m.icone ?? '🎯'}</span>{m.nome}</span><strong>{p.percentual}%</strong></div>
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
      {movimentoAberto && <AcoesMovimentoSheet movimento={movimentoAberto} onFechar={() => setMovimentoAberto(null)} onMudou={depoisDeEditar} />}
      {compraAberta && <AcoesCompraCartaoSheet compra={compraAberta} onFechar={() => setCompraAberta(null)} onMudou={depoisDeEditar} />}
      {aportando && <AportarMetaSheet key={aportando.id} meta={aportando} salvando={salvando} onConfirmar={v => void guardar(v)} onFechar={() => setAportando(null)} />}
    </div>
  );
}
