import { useState } from 'react';
import { Plus } from 'lucide-react';
import { categoriasPorTipo, type CategoriaLista } from '../../../utils/contasNovo';
import { iconeDaCategoria } from '../../../utils/categoria';
import { CategoriaFormSheet } from './CategoriaFormSheet';

interface Props { categorias: CategoriaLista[]; onMudou: () => void }

// "Categorias" no fim da aba Contas: despesas e receitas em chips, tocar abre para editar e "Nova categoria" cria outra.
export function CategoriasContasNovo({ categorias, onMudou }: Props) {
  const [aberta, setAberta] = useState<{ categoria: CategoriaLista | null; tipo: string } | null>(null);
  const { despesas, receitas } = categoriasPorTipo(categorias);
  const grupo = (titulo: string, lista: CategoriaLista[], tipo: string) => (
    <div className="fn-cat-grupo">
      <span className="fn-cat-titulo">{titulo}</span>
      <div className="fn-chips">
        {lista.map(c => (
          <button key={c.id} type="button" className="fn-chip-cat" aria-label={`Editar categoria ${c.nome}`} onClick={() => setAberta({ categoria: c, tipo })}>
            <span aria-hidden="true">{iconeDaCategoria(c.icone)}</span> {c.nome}
          </button>
        ))}
        <button type="button" className="fn-chip-cat fn-chip-nova" aria-label={`Nova categoria de ${titulo.toLowerCase()}`} onClick={() => setAberta({ categoria: null, tipo })}><Plus size={14} /> Nova</button>
      </div>
    </div>
  );
  return (
    <section className="fn-categorias" aria-label="Categorias">
      <div className="fn-rotulo">Categorias</div>
      {grupo('Despesas', despesas, 'pagar')}
      {grupo('Receitas', receitas, 'receber')}
      {aberta && (
        <CategoriaFormSheet key={aberta.categoria?.id ?? `nova-${aberta.tipo}`} categoria={aberta.categoria} tipoInicial={aberta.tipo}
          onFechar={() => setAberta(null)} onSalva={() => { setAberta(null); onMudou(); }} />
      )}
    </section>
  );
}
