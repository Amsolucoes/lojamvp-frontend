// Categorias do financeiro: toda categoria tem um ícone. O primeiro da lista é o padrão, e é o que o select mostra ao criar,
// então o que a pessoa vê é o que é salvo (antes, o formulário começava com '' e salvava sem ícone mesmo mostrando o primeiro).
export const ICONES_CATEGORIA = ['🏷️','💵','💰','🤑','$','🏠','💧','💡','📶','📦','👤','🧾','💳','🛒','📁','🍽️','🚗','🎓','🏥','🎮'
  ,'✈️','🐾','🎁','📱','💊','⛽','🧹','🎬','📈','📉','🔧','🛠️','🎉','👶','💇','🐶'
  ,'🏢','🏭','🏦','📚','🖥️','🖨️','☎️','🚚','🧴','🪑','🛋️','🧯','🩺','💼','🎨','🧵','✂️','🔌','🔋','🚿'
  ,'🧼','🍔','☕','🍺','🍷','🎵','🎤','⚽','🏋️','🧘','🩹','🧠','⚖️','🌐','🔒','🧊','🧻','🪒','🚪','🌳'];

export const ICONE_PADRAO = ICONES_CATEGORIA[0];

export interface FormCategoria { nome: string; tipo: string; icone: string }
export const FORM_CATEGORIA_VAZIO: FormCategoria = { nome: '', tipo: 'ambos', icone: ICONE_PADRAO };

// Categorias antigas podem não ter ícone: mostram o padrão
export const iconeDaCategoria = (icone?: string | null): string => (icone && icone.trim() ? icone : ICONE_PADRAO);

export const formDaCategoria = (c: { nome: string; tipo: string; icone?: string | null }): FormCategoria =>
  ({ nome: c.nome, tipo: c.tipo, icone: iconeDaCategoria(c.icone) });

// Corpo do POST/PUT de categoria: nunca sem ícone
export const payloadDaCategoria = (f: FormCategoria) => ({ nome: f.nome.trim(), tipo: f.tipo, icone: iconeDaCategoria(f.icone) });

/** Os ícones que aparecem logo de cara na janela de nova categoria (celular); os demais ficam em "Mais ícones". */
export const ICONES_PRINCIPAIS = ['🏠','🛒','💊','💡','🚗','🎬','🍽️','📚','🐶','✈️','👕','🎁','💼','💻','🏷️','🏥'];

export const SUBTITULO_CATEGORIA: Record<string, string> = {
  pagar: 'Aparece na lista de categorias de despesas.',
  receber: 'Aparece na lista de categorias de receitas.',
  ambos: 'Aparece nas listas de receitas e de despesas (ex.: empréstimo, reembolso).',
};
