import { defineConfig } from 'vitest/config'

// Fuso fixo nos testes (Campo Grande, UTC-4): as datas dependem do relógio local, e assim os testes reproduzem o defeito do "dia seguinte à noite".
process.env.TZ = 'America/Campo_Grande'

// Testes unitários das regras puras (src/utils). O relatório lcov alimenta a cobertura do SonarCloud.
export default defineConfig({
  resolve: { alias: { '@': '/src' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/utils/**/*.ts', 'src/hooks/useContagem.ts', 'src/hooks/useFinanceiroNovo.ts', 'src/pages/financeiro/novo/*.tsx', 'src/components/NumeroAnimado.tsx', 'src/components/TecladoCalculadora.tsx', 'src/components/CampoValorCalculadora.tsx', 'src/components/KitItensEditor.tsx', 'src/pages/financeiro/ParcelarSaldoModal.tsx', 'src/pages/financeiro/AjustesDoPagamento.tsx', 'src/pages/financeiro/ConciliacaoBancaria.tsx', 'src/pages/financeiro/ImportadorExtrato.tsx', 'src/pages/financeiro/LinhaExtratoItem.tsx', 'src/pages/financeiro/CriarLancamentoExtratoModal.tsx', 'src/pages/financeiro/PagarFaturaExtratoModal.tsx', 'src/pages/financeiro/TransferenciaExtratoModal.tsx', 'src/pages/financeiro/EscolherLancamentoModal.tsx', 'src/pages/financeiro/ConfirmarLoteExtratoModal.tsx', 'src/components/ItensDaVenda.tsx', 'src/components/VendasDoProdutoModal.tsx', 'src/pages/fluxo/VendasExcluidas.tsx', 'src/pages/clientes/HistoricoCompras.tsx', 'src/components/PaginacaoCompacta.tsx', 'src/hooks/useAlturaCss.ts', 'src/components/BarraFixa.tsx', 'src/components/BarraFixaMobile.tsx', 'src/components/BotaoAdicionarFlutuante.tsx', 'src/components/AcoesDaLinha.tsx', 'src/components/MiniaturaProduto.tsx', 'src/pages/financeiro/Categorias.tsx', 'src/pages/financeiro/TransferirEntreContasModal.tsx', 'src/pages/financeiro/MovimentacoesDaContaModal.tsx', 'src/pages/chacara/AvaliacaoDaEstadia.tsx', 'src/hooks/useOcultarAvaliacaoSite.ts', 'src/pages/publico/AvaliacoesDoSite.tsx', 'src/pages/financeiro/ResumoDoMesMobile.tsx', 'src/pages/financeiro/SaldoPorContaMobile.tsx', 'src/pages/financeiro/ProximosVencimentosMobile.tsx', 'src/components/ConfigFotoNoCaixa.tsx', 'src/components/FotoDoProduto.tsx', 'src/pages/financeiro/ItemDoLote.tsx',
      'src/pages/financeiro/SeletorFormaPagamento.tsx', 'src/hooks/useRolarAoTrocarPagina.ts', 'src/pages/clientes/ReceberCarteiraModal.tsx', 'src/pages/clientes/CarteiraCliente.tsx', 'src/observabilidade/**/*.{ts,tsx}', 'src/services/api.ts', 'src/context/AuthContext.tsx', 'src/pages/caixa/Caixa.tsx', 'src/pages/login/ConfirmarEmail.tsx', 'src/pages/login/ConfirmeSeuEmail.tsx', 'src/pages/login/Login.tsx', 'src/pages/login/Cadastro.tsx'],
      exclude: ['src/**/*.test.{ts,tsx}'],
    },
  },
})
