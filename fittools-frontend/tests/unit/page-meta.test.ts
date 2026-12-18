import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CALCULATORS } from '../../utils/site'
import { DESCRIPTION_MAX, OG_IMAGE, PAGE_META, TITLE_MAX, buildSeoTags } from '../../utils/page-meta'

// O Vitest roda na raiz do projeto frontend
const root = process.cwd()
const read = (relative: string) => readFileSync(join(root, relative), 'utf8')

const calculatorPaths = CALCULATORS.map((c) => c.path)
const privatePaths = ['/login', '/registro', '/perfil']
const indexablePaths = ['/', ...calculatorPaths]
const len = (text: string) => [...text].length

describe('PAGE_META: cobertura', () => {
  it('tem uma entrada para a home, as 8 calculadoras e as 3 páginas privadas (e nada além)', () => {
    expect(Object.keys(PAGE_META).sort()).toEqual([...indexablePaths, ...privatePaths].sort())
    expect(calculatorPaths).toHaveLength(8)
  })

  it('só as páginas públicas são indexáveis', () => {
    for (const path of indexablePaths) expect(PAGE_META[path].indexable, path).toBe(true)
    for (const path of privatePaths) expect(PAGE_META[path].indexable, path).toBe(false)
  })

  it('toda calculadora tem o nome do aplicativo para o JSON-LD', () => {
    for (const path of calculatorPaths) expect(PAGE_META[path].appName, path).toBeTruthy()
  })
})

describe('PAGE_META: limites do Google (títulos até 60, descrições até 160)', () => {
  it('constantes', () => {
    expect(TITLE_MAX).toBe(60)
    expect(DESCRIPTION_MAX).toBe(160)
  })

  it.each(Object.keys(PAGE_META))('%s: título e descrição dentro do limite e com tamanho útil', (path) => {
    const { title, description } = PAGE_META[path]
    expect(len(title), `título (${len(title)})`).toBeLessThanOrEqual(TITLE_MAX)
    expect(len(title), 'título curto demais').toBeGreaterThanOrEqual(10)
    expect(len(description), `descrição (${len(description)})`).toBeLessThanOrEqual(DESCRIPTION_MAX)
    expect(len(description), 'descrição curta demais').toBeGreaterThanOrEqual(30)
  })

  it.each(calculatorPaths)('%s: descrição de calculadora com pelo menos 100 caracteres', (path) => {
    expect(len(PAGE_META[path].description)).toBeGreaterThanOrEqual(100)
  })

  it.each(calculatorPaths)('%s: o título começa pela palavra-chave e termina com a marca', (path) => {
    const { title } = PAGE_META[path]
    expect(title.startsWith('Calculadora de ')).toBe(true)
    expect(title.endsWith(' | FitTools')).toBe(true)
  })

  it('sem espaços sobrando nas pontas nem espaços duplos', () => {
    for (const [path, meta] of Object.entries(PAGE_META)) {
      for (const text of [meta.title, meta.description, meta.ogTitle ?? '', meta.ogDescription ?? '']) {
        expect(text, path).toBe(text.trim())
        expect(text, path).not.toMatch(/\s{2,}/)
      }
    }
  })
})

describe('PAGE_META: unicidade', () => {
  const unique = (values: string[]) => new Set(values).size === values.length

  it('títulos únicos em todas as páginas', () => {
    expect(unique(Object.values(PAGE_META).map((m) => m.title))).toBe(true)
  })

  it('descrições únicas em todas as páginas', () => {
    expect(unique(Object.values(PAGE_META).map((m) => m.description))).toBe(true)
  })

  it('títulos e descrições do Open Graph únicos entre as páginas públicas', () => {
    const pages = indexablePaths.map((p) => PAGE_META[p])
    expect(unique(pages.map((m) => m.ogTitle ?? m.title))).toBe(true)
    expect(unique(pages.map((m) => m.ogDescription ?? m.description))).toBe(true)
  })

  it('nenhuma calculadora repete o título da home', () => {
    for (const path of calculatorPaths) expect(PAGE_META[path].title).not.toBe(PAGE_META['/'].title)
  })
})

describe('buildSeoTags', () => {
  const context = { url: 'https://exemplo.com.br/calculadora-de-imc', imageUrl: 'https://exemplo.com.br/og-image.png', siteName: 'FitTools Brasil' }
  const tags = buildSeoTags(PAGE_META['/calculadora-de-imc'], context)

  it('traz as 5 tags Open Graph exigidas e as complementares', () => {
    expect(tags).toMatchObject({
      ogTitle: 'Calculadora de IMC e Peso Ideal — FitTools',
      ogDescription: expect.stringContaining('IMC'),
      ogType: 'website',
      ogUrl: context.url,
      ogImage: context.imageUrl,
      ogSiteName: 'FitTools Brasil',
      ogLocale: 'pt_BR',
      ogImageWidth: 1200,
      ogImageHeight: 630,
      ogImageType: 'image/png'
    })
    expect(tags.ogImageAlt).toBeTruthy()
  })

  it('traz o Twitter Card grande com título, descrição e imagem', () => {
    expect(tags).toMatchObject({
      twitterCard: 'summary_large_image',
      twitterTitle: tags.ogTitle,
      twitterDescription: tags.ogDescription,
      twitterImage: context.imageUrl
    })
    expect(tags.twitterImageAlt).toBeTruthy()
  })

  it('sem ogTitle/ogDescription próprios, usa o título e a descrição da página', () => {
    const home = buildSeoTags(PAGE_META['/'], { ...context, url: 'https://exemplo.com.br/' })
    expect(home.ogTitle).toBe(PAGE_META['/'].title)
    expect(home.ogDescription).toBe(PAGE_META['/'].description)
    expect(home.twitterTitle).toBe(PAGE_META['/'].title)
  })

  it('o título e a descrição da página vão iguais para o <title> e a meta description', () => {
    expect(tags.title).toBe(PAGE_META['/calculadora-de-imc'].title)
    expect(tags.description).toBe(PAGE_META['/calculadora-de-imc'].description)
  })

  it('páginas privadas também recebem Open Graph e Twitter', () => {
    const login = buildSeoTags(PAGE_META['/login'], { ...context, url: 'https://exemplo.com.br/login' })
    expect(login.ogImage).toBe(context.imageUrl)
    expect(login.twitterCard).toBe('summary_large_image')
  })
})

describe('imagem de compartilhamento', () => {
  const file = join(root, 'public', OG_IMAGE.path)

  it('existe em public/ e é um PNG de verdade', () => {
    expect(existsSync(file)).toBe(true)
    const bytes = readFileSync(file)
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  })

  it('tem 1200x630 pixels (o tamanho declarado nas tags) e pesa menos de 300 KB', () => {
    const bytes = readFileSync(file)
    expect(bytes.readUInt32BE(16)).toBe(OG_IMAGE.width)
    expect(bytes.readUInt32BE(20)).toBe(OG_IMAGE.height)
    expect(bytes.length).toBeLessThan(300 * 1024)
  })
})

describe('ligação das páginas à fonte única', () => {
  it.each(calculatorPaths)('%s chama useCalculatorSeo com o próprio caminho e sem textos soltos', (path) => {
    const source = read(`pages${path}.vue`)
    expect(source).toContain(`useCalculatorSeo({ path: '${path}', faq })`)
    expect(source).not.toMatch(/ogTitle:|ogDescription:|appName:/)
  })

  it('a home e as páginas privadas usam usePageSeo com o próprio caminho', () => {
    expect(read('pages/index.vue')).toContain("usePageSeo('/')")
    for (const path of privatePaths) expect(read(`pages${path}.vue`), path).toContain(`usePageSeo('${path}')`)
  })

  it('nenhuma página monta meta tags à mão (useHead com meta, useSeoMeta)', () => {
    for (const path of [...calculatorPaths, ...privatePaths, '/index']) {
      const source = read(path === '/index' ? 'pages/index.vue' : `pages${path}.vue`)
      expect(source, path).not.toMatch(/useSeoMeta\(|name: 'robots'/)
    }
  })
})