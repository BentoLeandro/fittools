import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PAGE_META } from '../../utils/page-meta'
import { PRIVATE_ROUTES, SITEMAP, buildSitemapRouteRules } from '../../utils/site-routes'
import { CALCULATORS } from '../../utils/site'

const config = readFileSync(join(process.cwd(), 'nuxt.config.ts'), 'utf8')
const calculatorPaths = CALCULATORS.map((c) => c.path)

describe('PRIVATE_ROUTES', () => {
  it('são exatamente login, registro e perfil', () => {
    expect([...PRIVATE_ROUTES].sort()).toEqual(['/login', '/perfil', '/registro'])
  })

  it('coincidem com as páginas que o SEO marca como não indexáveis', () => {
    const notIndexable = Object.entries(PAGE_META).filter(([, m]) => !m.indexable).map(([path]) => path)
    expect([...PRIVATE_ROUTES].sort()).toEqual(notIndexable.sort())
  })
})

describe('buildSitemapRouteRules', () => {
  const rules = buildSitemapRouteRules(calculatorPaths)

  it('a home tem prioridade 1.0 e frequência semanal', () => {
    expect(rules['/']).toEqual({ sitemap: { changefreq: 'weekly', priority: 1 } })
  })

  it.each(calculatorPaths)('%s tem prioridade 0.9 e frequência mensal', (path) => {
    expect(rules[path]).toEqual({ sitemap: { changefreq: 'monthly', priority: 0.9 } })
  })

  it('tem regra para a home e as 8 calculadoras, e para nada além disso', () => {
    expect(Object.keys(rules).sort()).toEqual(['/', ...calculatorPaths].sort())
  })

  it('nenhuma rota privada recebe prioridade (elas ficam fora do sitemap)', () => {
    for (const route of PRIVATE_ROUTES) expect(rules[route]).toBeUndefined()
  })

  it('cada regra tem sua própria cópia (mudar uma não muda as outras)', () => {
    rules['/calculadora-de-imc'].sitemap.priority = 0.1
    expect(rules['/calculadora-de-pace'].sitemap.priority).toBe(0.9)
    expect(SITEMAP.calculator.priority).toBe(0.9)
  })

  it('a prioridade padrão das demais páginas públicas é 0.5', () => {
    expect(SITEMAP.other.priority).toBe(0.5)
  })

  it('lista vazia de calculadoras gera só a home', () => {
    expect(Object.keys(buildSitemapRouteRules([]))).toEqual(['/'])
  })
})

describe('nuxt.config.ts', () => {
  it('usa as regras de site-routes.ts (e não uma cópia solta)', () => {
    expect(config).toContain("from './utils/site-routes'")
    expect(config).toContain('routeRules: buildSitemapRouteRules(CALCULATOR_ROUTES)')
    expect(config).not.toMatch(/const PRIVATE_ROUTES\s*=/)
  })

  it('exclui as rotas privadas do sitemap e as bloqueia no robots.txt', () => {
    expect(config).toContain('exclude: [...PRIVATE_ROUTES]')
    expect(config).toContain('disallow: [...PRIVATE_ROUTES]')
  })

  it("libera '/' no robots.txt", () => {
    expect(config).toContain("allow: ['/']")
  })

  it('desliga a folha de estilo do sitemap (só existe no servidor de desenvolvimento)', () => {
    expect(config).toContain('xsl: false')
  })

  it('o sitemap usa o domínio de produção do site.url', () => {
    expect(config).toMatch(/site:\s*\{\s*url: 'https:\/\/fittoolsbrasil\.com\.br'/)
  })

  it('não existe um robots.txt manual em public/ disputando com o módulo', () => {
    expect(() => readFileSync(join(process.cwd(), 'public', 'robots.txt'))).toThrow()
  })
})