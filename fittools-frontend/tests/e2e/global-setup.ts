import { chromium, type FullConfig } from '@playwright/test'
import { deleteE2eUsers, migrateTestDatabase, seedProfileUsers, seedTestUser } from './support/database'

/** Paginas que os testes abrem (autenticacao e calculadoras). */
const PAGES_TO_WARM_UP = [
  '/',
  '/registro',
  '/login',
  '/perfil',
  '/calculadora-de-imc',
  '/calculadora-de-calorias',
  '/calculadora-de-1rm'
]

/**
 * O servidor de desenvolvimento do Nuxt (Vite) compila cada pagina na primeira visita e pode
 * recarregar a pagina ao descobrir dependencias novas. Num servidor recem-iniciado isso leva mais
 * de 30 segundos e estoura o tempo do primeiro teste. Visitar as paginas antes da suite poe a
 * compilacao fora dos testes. Falha aqui nao derruba a suite: o teste que precisar da pagina avisa.
 */
async function warmUpFrontend(baseURL: string) {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    for (const path of PAGES_TO_WARM_UP) {
      try {
        await page.goto(`${baseURL}${path}`, { waitUntil: 'networkidle', timeout: 120_000 })
      } catch {
        // segue para a proxima pagina
      }
    }
  } finally {
    await browser.close()
  }
}

/** Antes da suite: banco de teste migrado, sem sobras de execucoes anteriores e com a conta semente. */
export default async function globalSetup(config: FullConfig) {
  migrateTestDatabase()
  deleteE2eUsers()
  seedTestUser()
  seedProfileUsers()
  await warmUpFrontend(config.projects[0]?.use.baseURL ?? 'http://localhost:3000')
}
