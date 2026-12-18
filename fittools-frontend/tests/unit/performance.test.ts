import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CALCULATORS } from '../../utils/site'

const root = process.cwd()
const read = (relative: string) => readFileSync(join(root, relative), 'utf8')
const calculatorPages = CALCULATORS.map((c) => c.path)

/** Todos os arquivos .vue de pages, layouts e components (o que o navegador pode renderizar). */
function vueFiles(dir: string): string[] {
  const full = join(root, dir)
  if (!existsSync(full)) return []
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? vueFiles(join(dir, entry.name)) : entry.name.endsWith('.vue') ? [join(dir, entry.name)] : []
  )
}

describe('carregamento tardio nas calculadoras (Task 9.4)', () => {
  it.each(calculatorPages)('%s: o resultado é carregado sob demanda (só existe depois de calcular)', (path) => {
    const source = read(`pages${path}.vue`)
    expect(source).toContain('<LazyCalculatorResult')
    expect(source).not.toMatch(/<CalculatorResult\b/)
    expect(source).toContain('</LazyCalculatorResult>')
  })

  it.each(calculatorPages)('%s: FAQ e referências usam hidratação tardia (o HTML continua completo)', (path) => {
    const source = read(`pages${path}.vue`)
    expect(source).toContain('<LazyCalculatorFaq hydrate-on-visible')
    expect(source).toContain('<LazyCalculatorScientificRef hydrate-on-visible')
    expect(source).not.toMatch(/<CalculatorFaq\b|<CalculatorScientificRef\b/)
  })

  it.each(calculatorPages)('%s: tabelas estáticas da página também usam hidratação tardia', (path) => {
    const source = read(`pages${path}.vue`)
    expect(source).not.toMatch(/<CalculatorDataTable\b/)
    for (const match of source.matchAll(/<LazyCalculatorDataTable\b([^>]*)>/g)) expect(match[1]).toContain('hydrate-on-visible')
  })

  it('o formulário continua carregado junto com a página (o que a pessoa usa primeiro)', () => {
    for (const path of calculatorPages) {
      expect(read(`pages${path}.vue`), path).toMatch(/<CalculatorForm\b/)
      expect(read(`pages${path}.vue`), path).not.toMatch(/<LazyCalculatorForm\b/)
    }
  })

  it('o conteúdo editorial continua renderizado no servidor (a página não é SPA)', () => {
    expect(read('nuxt.config.ts')).toMatch(/ssr:\s*true/)
  })
})

describe('recursos que pesariam (Task 9.4)', () => {
  const files = [...vueFiles('pages'), ...vueFiles('layouts'), ...vueFiles('components'), 'app.vue', 'error.vue']

  it('o site não usa imagens (se aparecer uma, tem de usar loading="lazy" e tamanho definido)', () => {
    for (const file of files) {
      for (const match of read(file).matchAll(/<(img|NuxtImg|NuxtPicture)\b([^>]*)>/g)) {
        expect(match[2], `${file}: imagem sem loading="lazy"`).toMatch(/loading="lazy"/)
        expect(match[2], `${file}: imagem sem width e height (evita salto de layout)`).toMatch(/width=.*height=|height=.*width=/s)
      }
    }
  })

  it('não carrega fontes nem CSS de fora (tudo vem do próprio site)', () => {
    const config = read('nuxt.config.ts')
    expect(config).not.toMatch(/fonts\.googleapis|fonts\.gstatic|cdn\./i)
    const css = read('assets/css/tailwind.css')
    expect(css).not.toMatch(/@import\s+url\(|fonts\.googleapis|@font-face/)
  })

  it('o CSS é o do Tailwind compilado no build (sem folhas de estilo soltas)', () => {
    expect(read('nuxt.config.ts')).toContain("cssPath: '~/assets/css/tailwind.css'")
  })

  it('nenhum script de terceiros no cabeçalho do site', () => {
    const config = read('nuxt.config.ts')
    expect(config).not.toMatch(/googletagmanager|google-analytics|facebook\.net|hotjar/i)
  })
})