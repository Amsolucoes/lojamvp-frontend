// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AJUSTES_ZERADOS, type Ajustes, type FormaLote } from '../../utils/pagarLote';
import { AjustesDoPagamento, ResumoDoPagamento } from './AjustesDoPagamento';

afterEach(cleanup);

function Teste({ forma = 'conta' as FormaLote, inicial = AJUSTES_ZERADOS, aoMudar = (_: Ajustes) => {} }) {
  const [a, setA] = useState(inicial);
  return <AjustesDoPagamento valores={a} forma={forma} onChange={v => { setA(v); aoMudar(v); }} />;
}

const campo = (nome: string) => screen.getByLabelText(nome) as HTMLInputElement;

describe('AjustesDoPagamento', () => {
  it('mostra desconto, juros, multa e taxa na mesma grade (um embaixo do outro no celular, via CSS)', () => {
    const { container } = render(<Teste />);
    expect(['Desconto', 'Juros', 'Multa', 'Taxa'].map(n => campo(n).placeholder)).toEqual(['0,00', '0,00', '0,00', '0,00']);
    expect(container.querySelector('.pl-ajustes')?.getAttribute('data-cols')).toBe('4');
  });

  it('usa a máscara de moeda com 2 casas: digitar 1500 vira 15,00 e 123456 vira 1.234,56', () => {
    let ultimo = AJUSTES_ZERADOS;
    render(<Teste aoMudar={v => { ultimo = v; }} />);

    fireEvent.change(campo('Juros'), { target: { value: '1500' } });
    expect(campo('Juros').value).toBe('15,00');
    fireEvent.change(campo('Taxa'), { target: { value: '123456' } });
    expect(campo('Taxa').value).toBe('1.234,56');
    expect(ultimo).toEqual({ desconto: 0, juros: 15, multa: 0, taxa: 1234.56 });
  });

  it('aguenta valor grande sem perder dígitos', () => {
    render(<Teste />);
    fireEvent.change(campo('Multa'), { target: { value: '99999999' } });
    expect(campo('Multa').value).toBe('999.999,99');
  });

  it('muda o campo certo sem mexer nos outros', () => {
    let ultimo = AJUSTES_ZERADOS;
    render(<Teste inicial={{ desconto: 10, juros: 3, multa: 2, taxa: 15 }} aoMudar={v => { ultimo = v; }} />);
    fireEvent.change(campo('Desconto'), { target: { value: '2500' } });
    expect(ultimo).toEqual({ desconto: 25, juros: 3, multa: 2, taxa: 15 });
    fireEvent.change(campo('Multa'), { target: { value: '' } });
    expect(ultimo).toEqual({ desconto: 25, juros: 3, multa: 0, taxa: 15 });
  });

  it('no cartão esconde o desconto (só 3 campos)', () => {
    const { container } = render(<Teste forma="cartao" />);
    expect(screen.queryByLabelText('Desconto')).toBeNull();
    expect(container.querySelector('.pl-ajustes')?.getAttribute('data-cols')).toBe('3');
  });

  it('o título é só "R$ (opcional)": os campos já dizem o que são, sem texto repetindo a lista nem parágrafo explicativo', () => {
    const { container } = render(<Teste forma="conta" />);
    expect(screen.getByText('R$ (opcional)')).toBeTruthy();
    expect(screen.queryByText(/Desconto, juros, multa e taxa/)).toBeNull();
    expect(container.querySelector('p')).toBeNull();
  });
});

describe('ResumoDoPagamento', () => {
  it('mostra contas, desconto, acréscimos e o total a pagar', () => {
    render(<ResumoDoPagamento totalDasContas={130} ajustes={{ desconto: 10, juros: 3, multa: 2, taxa: 15 }} forma="conta" />);
    expect(screen.getByText('R$ 130,00')).toBeTruthy();
    expect(screen.getByText('− R$ 10,00')).toBeTruthy();
    expect(screen.getByText('+ R$ 20,00')).toBeTruthy();
    expect(screen.getByText('R$ 140,00')).toBeTruthy();
  });

  it('sem ajustes não mostra linhas de desconto nem de acréscimos', () => {
    render(<ResumoDoPagamento totalDasContas={50} ajustes={AJUSTES_ZERADOS} forma="conta" />);
    expect(screen.queryByText(/Desconto/)).toBeNull();
    expect(screen.queryByText(/Juros, multa e taxa/)).toBeNull();
    expect(screen.getAllByText('R$ 50,00').length).toBeGreaterThan(0);
  });

  it('no cartão ignora o desconto no total', () => {
    render(<ResumoDoPagamento totalDasContas={100} ajustes={{ desconto: 40, juros: 5, multa: 0, taxa: 0 }} forma="cartao" />);
    expect(screen.queryByText(/^Desconto$/)).toBeNull();
    expect(screen.getByText('R$ 105,00')).toBeTruthy();
  });
});
