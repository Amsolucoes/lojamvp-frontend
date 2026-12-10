import { defineConfig } from 'vitest/config'

// Testes unitários das regras puras (src/utils). O relatório lcov alimenta a cobertura do SonarCloud.
export default defineConfig({
  resolve: { alias: { '@': '/src' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/utils/**/*.ts', 'src/components/KitItensEditor.tsx', 'src/pages/financeiro/ParcelarSaldoModal.tsx', 'src/pages/financeiro/AjustesDoPagamento.tsx', 'src/components/ItensDaVenda.tsx', 'src/components/VendasDoProdutoModal.tsx', 'src/pages/fluxo/VendasExcluidas.tsx', 'src/pages/clientes/HistoricoCompras.tsx', 'src/components/PaginacaoCompacta.tsx', 'src/hooks/useAlturaCss.ts', 'src/hooks/useRolarAoTrocarPagina.ts', 'src/pages/clientes/ReceberCarteiraModal.tsx', 'src/pages/clientes/CarteiraCliente.tsx'],
      exclude: ['src/**/*.test.{ts,tsx}'],
    },
  },
})
