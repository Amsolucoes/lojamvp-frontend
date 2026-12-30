import { useEffect, useState } from 'react';
import { api } from '../../../services/api';
import { adicionarTags, removerTag, sugestoesDeTags } from '../../../utils/tagsNovo';

interface Props { value: string[]; onChange: (tags: string[]) => void }

// Campo "Tags (opcional)" do lançamento: digita, aperta + e vira #tag; embaixo, as já usadas para reaproveitar.
// Só aparece quando o servidor sabe guardar tags (a lista de tags usadas responde); senão não mostra nada.
export function CampoTagsNovo({ value, onChange }: Props) {
  const [usadas, setUsadas] = useState<string[] | null>(null);
  const [texto, setTexto] = useState('');

  useEffect(() => {
    let vivo = true;
    api.get<string[]>('/api/financeiro/tags').then(l => { if (vivo) setUsadas(Array.isArray(l) ? l.filter(t => typeof t === 'string') : []); }).catch(() => { /* servidor sem tags: campo escondido */ });
    return () => { vivo = false; };
  }, []);

  if (usadas === null) return null;
  const sugestoes = sugestoesDeTags(usadas, value);

  function adicionar() {
    if (texto.trim()) onChange(adicionarTags(value, texto));
    setTexto('');
  }
  return (
    <div className="fn-campo">
      <label className="fn-campo-rotulo" htmlFor="fn-tag-texto">Tags <span>(opcional)</span></label>
      {value.length > 0 && (
        <div className="fn-tchips">
          {value.map(t => (
            <span key={t} className="fn-tgc on">#{t} <button type="button" aria-label={`Remover a tag ${t}`} onClick={() => onChange(removerTag(value, t))}>✕</button></span>
          ))}
        </div>
      )}
      <div className="fn-tagin">
        <input id="fn-tag-texto" placeholder="Ex.: viagem, reforma" maxLength={24} autoComplete="off" enterKeyHint="done" value={texto}
          onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }} onBlur={adicionar} />
        <button type="button" className="btn-secondary" aria-label="Adicionar tag" onMouseDown={e => e.preventDefault()} onClick={adicionar}>+</button>
      </div>
      {sugestoes.length > 0 && (
        <div className="fn-tchips">
          <small>Já usadas:</small>
          {sugestoes.map(t => <button key={t} type="button" className="fn-tgc" onClick={() => onChange(adicionarTags(value, t))}>#{t}</button>)}
        </div>
      )}
    </div>
  );
}
