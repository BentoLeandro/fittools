import { defineConfig, devices } from '@playwright/test'
import {
  BACKEND_DIR,
  FRONTEND_ORIGIN,
  TEST_API_PORT,
  TEST_API_URL,
  TEST_JWT_SECRET,
  getTestDatabaseUrl
} from './tests/e2e/support/test-env'

// Testes E2E (Task 10.1, Requisito 13.10). Os arquivos ficam em tests/e2e/*.spec.ts.
// O Vitest so coleta tests/**/*.test.ts, entao os dois executores nao se misturam.

const BASE_URL = 'http://localhost:3000'
const isCI = !!process.env.CI

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',

  // Uma nova tentativa para falhas intermitentes e 3 testes em paralelo.
  retries: 1,
  workers: 3,
  fullyParallel: true,
  forbidOnly: isCI,

  // Relatorios e artefatos ficam fora do Git (ver .gitignore). Localmente so a lista no
  // terminal, para nao gravar relatorio HTML a cada execucao; no CI tambem gera o HTML.
  reporter: isCI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  outputDir: 'test-results',

  // O servidor de desenvolvimento compila as paginas sob demanda (o setup as aquece), entao a
  // folga e maior que os 30 s padrao.
  timeout: 60_000,

  use: {
    baseURL: BASE_URL,
    navigationTimeout: 45_000,
    locale: 'pt-BR',
    // Traco so na repeticao de um teste que falhou; evita gravar arquivos a toa.
    trace: 'on-first-retry'
  },

  // Somente Chromium por enquanto. Firefox e WebKit podem entrar depois, bastando
  // instalar o navegador (`npx playwright install firefox webkit`) e adicionar o projeto aqui.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  // Banco de teste: migrations, limpeza e conta semente antes; limpeza depois (tests/e2e/support).
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',

  webServer: [
    // Frontend: sobe o servidor do Nuxt se ele ainda nao estiver rodando; se a porta 3000 ja
    // estiver em uso (ex.: `npm run dev` aberto), reaproveita esse servidor e nao o encerra.
    {
      command: 'npm run dev',
      url: BASE_URL,
      reuseExistingServer: true,
      timeout: 120_000
    },
    // Backend de TESTE (Task 10.2): porta 3101 e banco `fittools_test`, nunca o backend/banco de
    // desenvolvimento. Sempre um processo novo (reuseExistingServer: false) para o rate limit, que
    // fica em memoria, comecar zerado a cada execucao. As variaveis valem so para este processo.
    // O navegador do teste desvia as chamadas de localhost:3001 para ca (tests/e2e/support/fixtures.ts).
    {
      command: 'node node_modules/tsx/dist/cli.mjs src/server.ts',
      cwd: BACKEND_DIR,
      url: `${TEST_API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(TEST_API_PORT),
        HOST: '127.0.0.1',
        DATABASE_URL: getTestDatabaseUrl(),
        JWT_SECRET: TEST_JWT_SECRET,
        CORS_ORIGIN: FRONTEND_ORIGIN
      }
    }
  ]
})
