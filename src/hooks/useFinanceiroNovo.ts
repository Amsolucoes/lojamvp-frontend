import { useCallback, useEffect, useState } from 'react';
import { flagDaUrl, gravarFlag, lerFlag } from '../utils/financeiroNovo';

let ouvintes: Array<(v: boolean) => void> = [];

// Liga/desliga o novo financeiro do celular neste aparelho. O endereço ?financeiro-novo=1 (ou 0) também decide e fica salvo.
export function useFinanceiroNovo(): [boolean, (ligado: boolean) => void] {
  const [ligado, setLigado] = useState<boolean>(() => {
    const daUrl = flagDaUrl(window.location.search);
    if (daUrl !== null) gravarFlag(window.localStorage, daUrl);
    return lerFlag(window.localStorage);
  });

  useEffect(() => {
    ouvintes.push(setLigado);
    return () => { ouvintes = ouvintes.filter(fn => fn !== setLigado); };
  }, []);

  const definir = useCallback((v: boolean) => {
    gravarFlag(window.localStorage, v);
    ouvintes.forEach(fn => fn(v));
  }, []);

  return [ligado, definir];
}
