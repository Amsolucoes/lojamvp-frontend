import { defineConfig } from 'vitest/config'

// Testes unitários das regras puras (src/utils). O relatório lcov alimenta a cobertura do SonarCloud.
export default defineConfig({
  resolve: { alias: { '@': '/src' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      include: ['src/utils/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
    },
  },
})
