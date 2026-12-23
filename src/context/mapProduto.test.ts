import { describe, expect, it } from 'vitest';
import { mapProduto } from './AppContext';

describe('mapProduto', () => {
  it('mantém as URLs da foto e da miniatura vindas da API', () => {
    const p = mapProduto({ id: 'p1', nome: 'Camisa', fotoUrl: 'https://r2/m.webp', fotoMiniaturaUrl: 'https://r2/mini.webp' });
    expect(p.fotoUrl).toBe('https://r2/m.webp');
    expect(p.fotoMiniaturaUrl).toBe('https://r2/mini.webp');
  });

  it('sem foto vira null', () => {
    const p = mapProduto({ id: 'p1', nome: 'Camisa' });
    expect(p.fotoUrl).toBeNull();
    expect(p.fotoMiniaturaUrl).toBeNull();
  });
});
