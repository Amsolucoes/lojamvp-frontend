import { diaEMes, estadoDoLimite, itemAbrivel, medidasDaBarra, ondeDoItem, ordenarItens, itemRealizado, percentual, type ItemDetalhe, type LinhaCategoriaPlano } from '../../../utils/planejarNovo';

const fmt = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Barra do planejado: parte já realizada cheia, parte prevista listrada e uma marca onde o limite fica quando passou. */
export function BarraPlano({ real, prev, limite, semAlerta, rotulo }: { real: number; prev: number; limite: number; semAlerta?: boolean; rotulo: string }) {
  const m = medidasDaBarra(real, prev, limite, semAlerta);
  const estado = semAlerta ? 'ok' : estadoDoLimite(real + prev, limite);
  return (
    <div className={`fn-pbar ${estado}`} role="img" aria-label={rotulo}>
      <i className="r" style={{ width: `${m.real}%` }} />
      <i className="p" style={{ width: `${m.prev}%` }} />
      {m.marca !== null && <span className="lim" style={{ left: `${m.marca}%` }} />}
    </div>
  );
}

interface Props {
  c: LinhaCategoriaPlano;
  comLimite: boolean;
  previsto: number;                         // parte do gasto que ainda é previsto (o resto já aconteceu)
  aberto: boolean;
  itens: ItemDetalhe[] | 'erro' | null;     // null = ainda carregando
  hoje: string;
  onAlternar: () => void;
  onEditar: () => void;
  onAbrirItem?: (item: ItemDetalhe) => void;   // tocar num lançamento da lista abre para editar
}

// Cartão de uma categoria de despesa no Planejar: ícone redondo, quanto gastou do limite e, ao tocar, os lançamentos que formam o gasto.
export function CategoriaPlanoNovo({ c, comLimite, previsto, aberto, itens, hoje, onAlternar, onEditar, onAbrirItem }: Props) {
  const real = Math.max(0, c.gasto - previsto);
  const pct = percentual(c.gasto, c.valor);
  const estado = estadoDoLimite(c.gasto, c.valor);
  const dif = c.valor - c.gasto;
  const lista = Array.isArray(itens) ? ordenarItens(itens) : [];
  return (
    <div className={`fn-pitem${aberto ? ' aberto' : ''}`}>
      <button type="button" className="fn-pcab" aria-expanded={aberto} aria-label={`${c.nome}${aberto ? ', fechar lançamentos' : ', ver lançamentos'}`} onClick={onAlternar}>
        <div className="fn-p-l1">
          <span className="fn-ic fn-ic-sai" aria-hidden="true">{c.icone}</span>
          <div className="fn-p-meio">
            <div className="fn-p-nm">{c.nome}</div>
            <div className="fn-p-vv">
              {comLimite ? `${fmt(c.gasto)} de ${fmt(c.valor)}${previsto > 0 ? ` · ${fmt(previsto)} previsto` : ''}` : `${fmt(c.gasto)} neste mês · sem limite`}
            </div>
          </div>
          {comLimite && <b className={`fn-p-pct ${estado}`}>{pct}%</b>}
          <span className="fn-car" aria-hidden="true">▾</span>
        </div>
        {comLimite && (
          <>
            <BarraPlano real={real} prev={previsto} limite={c.valor} rotulo={`${pct}% do planejado`} />
            <div className="fn-p-l3">
              <span>{estado === 'es' ? '⚠ Passou do limite' : estado === 'at' ? 'Perto do limite' : 'Dentro do limite'}</span>
              <b className={estado}>{dif < 0 ? `Passou ${fmt(-dif)}` : `Restam ${fmt(dif)}`}</b>
            </div>
          </>
        )}
      </button>
      {aberto && (
        <div className="fn-gastos">
          {itens === null && <p className="fn-fatura-info">Carregando…</p>}
          {itens === 'erro' && <p className="fn-aviso-erro" role="alert">Não consegui carregar os lançamentos.</p>}
          {Array.isArray(itens) && lista.length === 0 && <p className="fn-fatura-info">Nenhum gasto nesta categoria neste mês.</p>}
          {lista.map((g, k) => {
            const d = diaEMes(g.data);
            const feito = itemRealizado(g, hoje);
            const conteudo = (
              <>
                <span className="fn-dt">{d.dia}<br />{d.mes}</span>
                <span className="fn-tx"><b>{g.descricao}</b><span>{ondeDoItem(g)} · <span className={`fn-st ${feito ? 'fn-st-r' : 'fn-st-p'}`}>{feito ? 'Realizado' : 'Previsto'}</span></span></span>
                <span className="fn-vl">{fmt(g.valor)}</span>
              </>
            );
            return onAbrirItem && itemAbrivel(g)
              ? <button key={`${g.id ?? k}-${g.data}`} type="button" className="fn-grow fn-grow-btn" aria-label={`Editar ${g.descricao}`} onClick={() => onAbrirItem(g)}>{conteudo}</button>
              : <div key={`${g.id ?? k}-${g.data}`} className="fn-grow">{conteudo}</div>;
          })}
          <div className="fn-gfim">
            <span>{Array.isArray(itens) ? `${lista.length} ${lista.length === 1 ? 'lançamento' : 'lançamentos'}` : ''}</span>
            <button type="button" className="fn-editar-link" onClick={onEditar}>{comLimite ? '✎ Editar limite' : '✎ Definir limite'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
