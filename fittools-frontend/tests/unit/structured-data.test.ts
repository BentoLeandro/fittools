import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  buildFaqLd,
  buildStructuredDataScripts,
  buildWebApplicationLd,
  buildWebPageLd,
  generateStructuredData,
  serializeJsonLd,
  type FaqItem
} from '../../utils/seo'
import { CALCULATORS, CALCULATOR_DISCLAIMER, DISCLAIMER_ELEMENT_ID } from '../../utils/site'
import { PAGE_META } from '../../utils/page-meta'

const root = process.cwd()
const read = (relative: string) => readFileSync(join(root, relative), 'utf8')
const URL_BASE = 'https://fittoolsbrasil.com.br'

/** Lê a lista `const faq: FaqItem[] = [...]` de uma página, do mesmo jeito que o código a usa. */
function readFaq(path: string): FaqItem[] {
  const source = read(`pages${path}.vue`)
  const match = /const faq: FaqItem\[\] = (\[[\s\S]*?\n\])/.exec(source)
  if (!match) throw new Error(`FAQ não encontrada em ${path}`)
  return new Function(`return ${match[1]}`)() as FaqItem[]
}

/**
 * Regras estruturais dos tipos usados (documentação de dados estruturados do Google e schema.org).
 * É uma conferência local: a "Ferramenta de teste de resultados avançados" do Google precisa de uma URL
 * pública e só poderá ser usada depois da publicação.
 */
function structuralProblems(ld: Record<string, unknown>): string[] {
  const problems: string[] = []
  const filled = (v: unknown) => typeof v === 'string' && v.trim() !== ''
  if (ld['@context'] !== 'https://schema.org') problems.push('@context')
  switch (ld['@type']) {
    case 'FAQPage': {
      const entities = ld.mainEntity as Array<Record<string, any>>
      if (!Array.isArray(entities) || entities.length === 0) problems.push('mainEntity vazio')
      for (const q of entities ?? []) {
        if (q['@type'] !== 'Question') problems.push('item não é Question')
        if (!filled(q.name)) problems.push('Question sem name')
        if (q.acceptedAnswer?.['@type'] !== 'Answer') problems.push('acceptedAnswer não é Answer')
        if (!filled(q.acceptedAnswer?.text)) problems.push('Answer sem text')
      }
      break
    }
    case 'WebApplication': {
      for (const key of ['name', 'applicationCategory', 'operatingSystem', 'url']) if (!filled(ld[key])) problems.push(`WebApplication sem ${key}`)
      const offer = ld.offers as Record<string, unknown> | undefined
      if (offer?.['@type'] !== 'Offer' || !filled(offer?.price) || !filled(offer?.priceCurrency)) problems.push('offers incompleto')
      if (!/^https:\/\//.test(String(ld.url))) problems.push('url não absoluta')
      break
    }
    case 'WebPage': {
      for (const key of ['name', 'description', 'url']) if (!filled(ld[key])) problems.push(`WebPage sem ${key}`)
      const parts = ld.hasPart as Array<Record<string, unknown>>
      if (!Array.isArray(parts) || parts.length === 0) problems.push('hasPart vazio')
      for (const part of parts ?? []) {
        if (part['@type'] !== 'WebPageElement') problems.push('hasPart não é WebPageElement')
        if (!filled(part.text) || !filled(part.cssSelector)) problems.push('WebPageElement incompleto')
      }
      break
    }
    default:
      problems.push(`tipo inesperado: ${String(ld['@type'])}`)
  }
  return problems
}

describe('generateStructuredData', () => {
  it('cada tipo devolve exatamente o que o construtor específico devolve', () => {
    const faq = [{ question: 'P?', answer: 'R' }]
    const page = { name: 'N', description: 'D', url: `${URL_BASE}/x`, disclaimer: 'Aviso', disclaimerSelector: '#a' }
    expect(generateStructuredData('WebApplication', { name: 'App', url: `${URL_BASE}/x` })).toEqual(buildWebApplicationLd({ name: 'App', url: `${URL_BASE}/x` }))
    expect(generateStructuredData('FAQPage', faq)).toEqual(buildFaqLd(faq))
    expect(generateStructuredData('WebPage', page)).toEqual(buildWebPageLd(page))
  })

  it('tipo desconhecido é erro (nunca devolve um objeto vazio e silencioso)', () => {
    expect(() => generateStructuredData('Recipe' as never, {} as never)).toThrow(/não suportado/)
  })
})

describe('buildWebPageLd (aviso de saúde, Requisito 11.7)', () => {
  const ld = buildWebPageLd({ name: 'Calc', description: 'Desc', url: `${URL_BASE}/calculadora-de-imc`, disclaimer: CALCULATOR_DISCLAIMER, disclaimerSelector: '#aviso-saude' })

  it('marca o aviso como WebPageElement dentro do WebPage, com o texto exato e o seletor', () => {
    expect(ld['@type']).toBe('WebPage')
    expect(ld.hasPart).toEqual([{ '@type': 'WebPageElement', name: 'Aviso de saúde', text: CALCULATOR_DISCLAIMER, cssSelector: '#aviso-saude' }])
  })

  it('não rotula a calculadora como conteúdo médico', () => {
    expect(JSON.stringify(ld)).not.toMatch(/MedicalWebPage|MedicalEntity|medical/i)
  })

  it('declara idioma e gratuidade', () => {
    expect(ld).toMatchObject({ inLanguage: 'pt-BR', isAccessibleForFree: true })
  })
})

describe('buildStructuredDataScripts', () => {
  const faq = [{ question: 'P1?', answer: 'R1' }, { question: 'P2?', answer: 'R2' }]
  const scripts = buildStructuredDataScripts({
    appName: 'Calculadora de IMC FitTools',
    pageName: 'Calculadora de IMC',
    pageDescription: 'Descrição',
    url: `${URL_BASE}/calculadora-de-imc`,
    faq,
    disclaimer: CALCULATOR_DISCLAIMER,
    disclaimerSelector: `#${DISCLAIMER_ELEMENT_ID}`
  })
  const parsed = scripts.map((s) => JSON.parse(s.innerHTML))

  it('gera 3 scripts application/ld+json, na ordem WebApplication, FAQPage, WebPage', () => {
    expect(scripts).toHaveLength(3)
    expect(scripts.every((s) => s.type === 'application/ld+json')).toBe(true)
    expect(parsed.map((p) => p['@type'])).toEqual(['WebApplication', 'FAQPage', 'WebPage'])
  })

  it('usa a mesma URL no aplicativo e na página', () => {
    expect(parsed[0].url).toBe(`${URL_BASE}/calculadora-de-imc`)
    expect(parsed[2].url).toBe(parsed[0].url)
  })

  it('passa a lista de perguntas inteira, sem cortar nem reordenar', () => {
    expect(parsed[1].mainEntity.map((q: { name: string }) => q.name)).toEqual(['P1?', 'P2?'])
  })

  it('um texto com </script> não consegue fechar a tag', () => {
    const evil = buildStructuredDataScripts({
      appName: '</script><b>', pageName: '</script>', pageDescription: '</script>', url: `${URL_BASE}/x`,
      faq: [{ question: '</script><script>alert(1)</script>', answer: '<img onerror=x>' }],
      disclaimer: '</script>', disclaimerSelector: '#a'
    })
    for (const s of evil) {
      expect(s.innerHTML).not.toContain('<')
      expect(() => JSON.parse(s.innerHTML)).not.toThrow()
    }
  })
})

describe('validação estrutural dos dados reais das 8 calculadoras', () => {
  it.each(CALCULATORS.map((c) => c.path))('%s: WebApplication, FAQPage e WebPage sem problemas', (path) => {
    const meta = PAGE_META[path]
    const url = `${URL_BASE}${path}`
    const scripts = buildStructuredDataScripts({
      appName: meta.appName!, pageName: meta.title, pageDescription: meta.description, url,
      faq: readFaq(path), disclaimer: CALCULATOR_DISCLAIMER, disclaimerSelector: `#${DISCLAIMER_ELEMENT_ID}`
    })
    for (const s of scripts) expect(structuralProblems(JSON.parse(s.innerHTML)), `${path}: ${s.innerHTML.slice(0, 60)}`).toEqual([])
  })

  it.each(CALCULATORS.map((c) => c.path))('%s: o FAQPage leva TODAS as perguntas e respostas da página, na mesma ordem', (path) => {
    const faq = readFaq(path)
    const ld = buildFaqLd(faq)
    expect(ld.mainEntity).toHaveLength(faq.length)
    expect(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(faq.map((f) => [f.question, f.answer]))
  })

  it('o validador acusa o que o Google rejeitaria', () => {
    expect(structuralProblems({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [] })).toContain('mainEntity vazio')
    expect(structuralProblems(buildFaqLd([{ question: '', answer: 'x' }]))).toContain('Question sem name')
    expect(structuralProblems(buildFaqLd([{ question: 'P?', answer: ' ' }]))).toContain('Answer sem text')
    expect(structuralProblems({ ...buildWebApplicationLd({ name: 'A', url: 'http://x' }), offers: { '@type': 'Offer' } })).toContain('offers incompleto')
    expect(structuralProblems({ ...buildWebApplicationLd({ name: '', url: 'https://x' }) })).toContain('WebApplication sem name')
    expect(structuralProblems({ ...buildWebApplicationLd({ name: 'A', url: 'x' }) })).toContain('url não absoluta')
    expect(structuralProblems({ '@type': 'Recipe' })).toContain('tipo inesperado: Recipe')
    expect(structuralProblems({ ...buildFaqLd([{ question: 'P?', answer: 'R' }]), '@context': 'http://x' })).toContain('@context')
  })
})

describe('FAQs das 8 calculadoras (perguntas reais e únicas)', () => {
  it.each(CALCULATORS.map((c) => c.path))('%s', (path) => {
    const faq = readFaq(path)
    expect(faq.length, 'pelo menos 3 perguntas').toBeGreaterThanOrEqual(3)
    expect(new Set(faq.map((f) => f.question)).size, 'perguntas repetidas').toBe(faq.length)
    for (const item of faq) {
      expect(item.question.trim().endsWith('?'), item.question).toBe(true)
      expect(item.question.length, item.question).toBeGreaterThan(15)
      expect(item.answer.length, item.question).toBeGreaterThan(40)
      expect(item.answer, item.question).not.toMatch(/<\/?[a-z][^>]*>/i)
    }
  })

  it('nenhuma pergunta se repete entre calculadoras diferentes', () => {
    const all = CALCULATORS.flatMap((c) => readFaq(c.path).map((f) => f.question))
    expect(new Set(all).size).toBe(all.length)
  })

  it.each(CALCULATORS.map((c) => c.path))('%s: a página mostra as perguntas do JSON-LD com o componente de FAQ', (path) => {
    expect(read(`pages${path}.vue`)).toMatch(/<(Lazy)?CalculatorFaq\b[^>]*:items="faq"/)
  })
})

describe('aviso de saúde no layout', () => {
  it('o layout da calculadora dá ao aviso o id que o JSON-LD aponta', () => {
    expect(DISCLAIMER_ELEMENT_ID).toBe('aviso-saude')
    const layout = read('layouts/calculator.vue')
    expect(layout).toContain(':id="DISCLAIMER_ELEMENT_ID"')
    expect(layout).toContain('{{ CALCULATOR_DISCLAIMER }}')
  })
})

describe('serializeJsonLd', () => {
  it('continua devolvendo JSON que volta ao objeto original', () => {
    const data = buildFaqLd([{ question: 'Com "aspas" e acentuação?', answer: 'Resposta' }])
    expect(JSON.parse(serializeJsonLd(data))).toEqual(data)
  })
})