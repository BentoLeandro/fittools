// Regras de rotas para sitemap e robots (Task 9.3). Sem Vue/Nuxt: o nuxt.config.ts importa daqui e
// os testes conferem as mesmas regras.

/** Páginas privadas ou de autenticação: fora do sitemap e bloqueadas no robots.txt. */
export const PRIVATE_ROUTES = ['/login', '/registro', '/perfil'] as const

/**
 * Prioridade e frequência de cada tipo de página no sitemap: home 1.0 semanal, calculadoras 0.9
 * mensal, demais páginas públicas 0.5 (o padrão do sitemap). O Google ignora esses dois campos,
 * mas outros buscadores usam.
 */
export const SITEMAP = {
  home: { changefreq: 'weekly', priority: 1 },
  calculator: { changefreq: 'monthly', priority: 0.9 },
  other: { priority: 0.5 }
} as const

type SitemapRule = { sitemap: { changefreq?: 'weekly' | 'monthly'; priority: number } }

/** `routeRules` do Nuxt com os metadados de sitemap da home e de cada calculadora. */
export function buildSitemapRouteRules(calculatorPaths: readonly string[]): Record<string, SitemapRule> {
  const rules: Record<string, SitemapRule> = { '/': { sitemap: { ...SITEMAP.home } } }
  for (const path of calculatorPaths) rules[path] = { sitemap: { ...SITEMAP.calculator } }
  return rules
}