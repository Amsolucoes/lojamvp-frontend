import { describe, expect, it } from 'vitest';
import { adicionarTags, MAX_TAGS, normalizarTag, removerTag, sugestoesDeTags } from './tagsNovo';

describe('tagsNovo', () => {
  it('normaliza: tira #, espaços e maiúsculas', () => {
    expect(normalizarTag('  #Reforma Casa ')).toBe('reforma-casa');
    expect(normalizarTag('##')).toBe('');
    expect(normalizarTag('a'.repeat(40))).toHaveLength(24);
  });
  it('adiciona várias separadas por vírgula, sem repetir e sem vazias', () => {
    expect(adicionarTags(['casa'], 'viagem, Casa; ; #obra')).toEqual(['casa', 'viagem', 'obra']);
  });
  it('respeita o limite de tags', () => {
    const cheias = Array.from({ length: MAX_TAGS }, (_, i) => `t${i}`);
    expect(adicionarTags(cheias, 'nova')).toEqual(cheias);
  });
  it('remove uma tag', () => {
    expect(removerTag(['a', 'b'], 'a')).toEqual(['b']);
  });
  it('sugere as já usadas que ainda não estão no lançamento', () => {
    expect(sugestoesDeTags(['a', 'b', 'c'], ['b'])).toEqual(['a', 'c']);
    expect(sugestoesDeTags(['a', 'b', 'c'], [], 2)).toEqual(['a', 'b']);
  });
});
