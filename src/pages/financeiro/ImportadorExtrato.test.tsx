// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contas } from './__fixtures__/conciliacao';

const upload = vi.fn();
const sucesso = vi.fn();
const erro = vi.fn();
vi.mock('../../services/api', () => ({ api: { upload: (...a: unknown[]) => upload(...a) } }));
vi.mock('../../context/ToastContext', () => ({ useToast: () => ({ sucesso, erro }) }));

import { ImportadorExtrato } from './ImportadorExtrato';

const resposta = (o: Record<string, unknown> = {}) => ({
  importacaoId: 'i1', nomeArquivo: 'extrato.ofx', periodoInicio: '2026-12-01T12:00:00Z', periodoFim: '2026-12-10T12:00:00Z', qtdLinhas: 5, qtdNovas: 3, qtdDuplicadas: 2,
  arquivoJaImportado: false, saldoFinal: null, dataSaldoFinal: null, ...o,
});

const arquivo = (nome = 'extrato.ofx', tamanho = 20) => new File(['x'.repeat(tamanho)], nome);
const campoArquivo = () => screen.getByLabelText('Arquivo do extrato') as HTMLInputElement;
const escolher = (f: File) => fireEvent.change(campoArquivo(), { target: { files: [f] } });

beforeEach(() => { upload.mockReset().mockResolvedValue(resposta()); sucesso.mockReset(); erro.mockReset(); });
afterEach(cleanup);

describe('ImportadorExtrato', () => {
  it('só lista contas ativas e não deixa importar sem arquivo', () => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);

    expect(screen.getAllByRole('option').map(o => o.textContent)).toEqual(['Santander', 'Caixa da loja']);
    expect((screen.getByText('Importar') as HTMLButtonElement).disabled).toBe(true);
  });

  it('mostra a ajuda: CSV ou Excel no app do Santander, OFX no site, e que PDF não serve', () => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    expect(screen.getByText('Como baixar o extrato do banco')).toBeTruthy();
    expect(screen.getByText(/App do Santander/)).toBeTruthy();
    expect(screen.getByText(/PDF não dá para importar/)).toBeTruthy();
    expect(screen.getByText(/Conta Corrente → Extrato/)).toBeTruthy();
    expect(screen.getByText(/pode variar/)).toBeTruthy();
  });

  it('o campo de arquivo aceita OFX, CSV e XLSX', () => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    expect(campoArquivo().accept).toBe('.ofx,.qfx,.csv,.xlsx');
  });

  it.each(['extrato_08-12-2026_a_14-12-2026.csv', 'extrato.xlsx'])('envia %s como multipart sem reclamar do formato', async nome => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    escolher(arquivo(nome));
    expect(screen.queryByRole('alert')).toBeNull();

    fireEvent.click(screen.getByText('Importar'));

    await waitFor(() => expect(upload).toHaveBeenCalledOnce());
    expect(((upload.mock.calls[0] as [string, FormData])[1].get('arquivo') as File).name).toBe(nome);
  });

  it('envia a conta e o arquivo como multipart e mostra o resumo (novas, já importadas e período)', async () => {
    const onImportado = vi.fn();
    render(<ImportadorExtrato contas={contas} onImportado={onImportado} />);
    fireEvent.change(screen.getByLabelText('Conta bancária'), { target: { value: 'conta-2' } });
    const f = arquivo();
    escolher(f);
    expect(screen.getByText('extrato.ofx')).toBeTruthy();

    fireEvent.click(screen.getByText('Importar'));

    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('3 linhas novas, 2 já importadas antes (ignoradas), período 01/12 a 10/12'));
    const [rota, form] = upload.mock.calls[0] as [string, FormData];
    expect(rota).toBe('/api/financeiro/extrato/importar');
    expect(form.get('contaBancariaId')).toBe('conta-2');
    expect((form.get('arquivo') as File).name).toBe('extrato.ofx');
    expect(onImportado).toHaveBeenCalledWith(expect.objectContaining({ qtdNovas: 3 }), 'conta-2');
    expect(sucesso).toHaveBeenCalledOnce();
    expect(campoArquivo().value).toBe('');
  });

  it('avisa quando o arquivo inteiro já tinha sido importado', async () => {
    upload.mockResolvedValue(resposta({ arquivoJaImportado: true, qtdNovas: 0, qtdDuplicadas: 5 }));
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    escolher(arquivo());

    fireEvent.click(screen.getByText('Importar'));

    await waitFor(() => expect(screen.getByText('Este arquivo já foi importado antes. Nada de novo foi adicionado.')).toBeTruthy());
  });

  it('PDF, .xls antigo e arquivo grande demais são recusados antes de enviar', () => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);

    escolher(arquivo('extrato.pdf'));
    expect(screen.getByRole('alert').textContent).toContain('PDF não dá para importar');
    escolher(arquivo('extrato.xls'));
    expect(screen.getByRole('alert').textContent).toContain('.xls');

    escolher(arquivo('extrato.ofx', 2 * 1024 * 1024 + 1));
    expect(screen.getByRole('alert').textContent).toContain('grande demais');
    expect(upload).not.toHaveBeenCalled();
  });

  it('erro do servidor (arquivo inválido) aparece na tela e em aviso, e não limpa o arquivo escolhido', async () => {
    upload.mockRejectedValue(new Error('A movimentação 1 do arquivo está com a data inválida.'));
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    escolher(arquivo());

    fireEvent.click(screen.getByText('Importar'));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('A movimentação 1 do arquivo está com a data inválida.'));
    expect(erro).toHaveBeenCalledWith('A movimentação 1 do arquivo está com a data inválida.');
    expect(screen.getByText('extrato.ofx')).toBeTruthy();
    expect((screen.getByText('Importar') as HTMLButtonElement).disabled).toBe(false);
  });

  it('aceita o arquivo arrastado e soltado na área', () => {
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    const area = screen.getByTestId('area-solta');

    fireEvent.dragOver(area);
    expect(area.className).toContain('arrastando');
    fireEvent.drop(area, { dataTransfer: { files: [arquivo('banco.ofx')] } });

    expect(area.className).not.toContain('arrastando');
    expect(screen.getByText('banco.ofx')).toBeTruthy();
    expect((screen.getByText('Importar') as HTMLButtonElement).disabled).toBe(false);
  });

  it('não importa duas vezes enquanto está enviando', async () => {
    let liberar: (v: unknown) => void = () => {};
    upload.mockReturnValue(new Promise(r => { liberar = r; }));
    render(<ImportadorExtrato contas={contas} onImportado={vi.fn()} />);
    escolher(arquivo());

    fireEvent.click(screen.getByText('Importar'));
    expect(screen.getByText('Importando…')).toBeTruthy();
    fireEvent.click(screen.getByText('Importando…'));
    liberar(resposta());

    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    expect(upload).toHaveBeenCalledOnce();
  });

  it('sem conta ativa pede para cadastrar uma conta primeiro', () => {
    render(<ImportadorExtrato contas={[contas[2]]} onImportado={vi.fn()} />);
    expect(screen.getByText('Cadastre uma conta primeiro')).toBeTruthy();
    expect((screen.getByText('Importar') as HTMLButtonElement).disabled).toBe(true);
  });
});
