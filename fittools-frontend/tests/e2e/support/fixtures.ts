import { test as base, expect, type Page } from '@playwright/test'
import { E2E_EMAIL_DOMAIN, E2E_EMAIL_PREFIX, FRONTEND_API_URL, TEST_API_URL } from './test-env'

export { expect }

/**
 * `test` com um desvio de rede: o frontend chama a API em `http://localhost:3001` (a do `npm run
 * dev` do usuario, ligada ao banco de desenvolvimento). Aqui essas chamadas vao, no navegador do
 * teste, para o backend de teste (porta 3101, banco `fittools_test`). O resto do caminho e real:
 * o frontend e o mesmo, o backend e o mesmo codigo e o banco e um PostgreSQL de verdade.
 */
export const test = base.extend<{ apiGuard: void }>({
  context: async ({ context }, use) => {
    await context.route(`${FRONTEND_API_URL}/**`, (route) => {
      const url = route.request().url().replace(FRONTEND_API_URL, TEST_API_URL)
      return route.continue({ url })
    })
    await use(context)
  },

  // Rede de seguranca: se o frontend passar a chamar a API em OUTRO endereco (ex.: um
  // NUXT_PUBLIC_API_BASE_URL no servidor de dev), o desvio acima nao se aplicaria e o teste
  // escreveria no banco errado. Nesse caso o teste falha em vez de seguir adiante.
  apiGuard: [
    async ({ context }, use) => {
      const strangers: string[] = []
      context.on('request', (request) => {
        const url = request.url()
        if (url.includes('/api/v1/') && !url.startsWith(`${FRONTEND_API_URL}/`)) strangers.push(url)
      })
      await use()
      expect(strangers, 'chamadas a uma API que nao e a esperada pelo desvio de rede').toEqual([])
    },
    { auto: true }
  ]
})

let counter = 0

/** Email unico e identificavel (`e2e-...@exemplo.com`): so os usuarios com este formato sao apagados na limpeza. */
export function uniqueEmail(): string {
  counter += 1
  return `${E2E_EMAIL_PREFIX}${Date.now()}-${process.pid}-${counter}${E2E_EMAIL_DOMAIN}`
}

/**
 * Abre a pagina e espera o Vue assumir o HTML renderizado no servidor (hidratacao). Preencher um
 * campo antes disso perderia o texto: o Vue refaz o valor do input ao hidratar.
 */
export async function gotoHydrated(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await waitForHydration(page)
}

/** Espera o Vue terminar de hidratar a pagina atual (use depois de uma navegacao que nao passou por `gotoHydrated`). */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const app = (document.querySelector('#__nuxt') as unknown as { __vue_app__?: { config: { globalProperties: { $nuxt?: { isHydrating?: boolean } } } } } | null)
      ?.__vue_app__
    const nuxt = app?.config.globalProperties.$nuxt
    return !!nuxt && nuxt.isHydrating === false
  })
}

/** Le o token de login guardado no localStorage (ou null). */
export function readToken(page: Page, key: string): Promise<string | null> {
  return page.evaluate((k) => localStorage.getItem(k), key)
}
