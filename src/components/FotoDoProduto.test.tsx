// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as foto from '../utils/fotoProduto';
import { FotoDoProduto } from './FotoDoProduto';

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:previa');
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const escolher = (arquivo: File) => fireEvent.change(screen.getByTestId('foto-arquivo'), { target: { files: [arquivo] } });
const jpg = (tamanho = 1000) => new File([new Uint8Array(tamanho)], 'f.jpg', { type: 'image/jpeg' });

describe('FotoDoProduto', () => {
  it('sem foto oferece "Adicionar foto" e não mostra Remover', () => {
    render(<FotoDoProduto nome="Camisa" alteracao={null} aoAlterar={() => {}} />);
    expect(screen.getByText('Adicionar foto')).toBeTruthy();
    expect(screen.queryByText('Remover')).toBeNull();
  });

  it('com foto atual mostra a imagem e oferece Trocar e Remover', () => {
    render(<FotoDoProduto nome="Camisa" fotoAtualUrl="https://r2/media.webp" alteracao={null} aoAlterar={() => {}} />);
    expect((screen.getByAltText('Foto de Camisa') as HTMLImageElement).src).toBe('https://r2/media.webp');
    expect(screen.getByText('Trocar foto')).toBeTruthy();
    expect(screen.getByText('Remover')).toBeTruthy();
  });

  it('escolher uma foto reduz as duas versões e avisa a alteração com a prévia', async () => {
    const reduzir = vi.spyOn(foto, 'reduzirImagem').mockResolvedValue(new Blob(['x'], { type: 'image/webp' }));
    const aoAlterar = vi.fn();
    render(<FotoDoProduto nome="Camisa" alteracao={null} aoAlterar={aoAlterar} />);
    escolher(jpg());
    await waitFor(() => expect(aoAlterar).toHaveBeenCalled());
    expect(reduzir).toHaveBeenCalledWith(expect.anything(), foto.LADO_MEDIA);
    expect(reduzir).toHaveBeenCalledWith(expect.anything(), foto.LADO_MINIATURA);
    expect(aoAlterar.mock.calls[0][0]).toMatchObject({ tipo: 'nova', previa: 'blob:previa' });
  });

  it('arquivo que não é foto mostra o erro e não altera nada', () => {
    const aoAlterar = vi.fn();
    render(<FotoDoProduto nome="Camisa" alteracao={null} aoAlterar={aoAlterar} />);
    escolher(new File(['x'], 'doc.pdf', { type: 'application/pdf' }));
    expect(screen.getByRole('alert').textContent).toMatch(/JPG, PNG ou WebP/);
    expect(aoAlterar).not.toHaveBeenCalled();
  });

  it('falha ao preparar a foto mostra a mensagem', async () => {
    vi.spyOn(foto, 'reduzirImagem').mockRejectedValue(new Error('A foto continua maior que 2 MB depois de reduzida. Escolha outra.'));
    render(<FotoDoProduto nome="Camisa" alteracao={null} aoAlterar={() => {}} />);
    escolher(jpg());
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/2 MB/));
  });

  it('Remover numa foto já salva pede a remoção; numa foto nova só descarta', () => {
    const aoAlterar = vi.fn();
    const { rerender } = render(<FotoDoProduto nome="Camisa" fotoAtualUrl="https://r2/m.webp" alteracao={null} aoAlterar={aoAlterar} />);
    fireEvent.click(screen.getByText('Remover'));
    expect(aoAlterar).toHaveBeenLastCalledWith({ tipo: 'remover' });

    rerender(<FotoDoProduto nome="Camisa" fotoAtualUrl="https://r2/m.webp" alteracao={{ tipo: 'nova', media: new Blob(), miniatura: new Blob(), previa: 'blob:n' }} aoAlterar={aoAlterar} />);
    fireEvent.click(screen.getByText('Remover'));
    expect(aoAlterar).toHaveBeenLastCalledWith(null);
  });

  it('com remoção pedida mostra o aviso', () => {
    render(<FotoDoProduto nome="Camisa" fotoAtualUrl="https://r2/m.webp" alteracao={{ tipo: 'remover' }} aoAlterar={() => {}} />);
    expect(screen.getByText(/será removida ao salvar/)).toBeTruthy();
    expect(screen.getByText('Adicionar foto')).toBeTruthy();
  });
});
