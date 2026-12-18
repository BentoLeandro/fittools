// Dados estruturados (JSON-LD) das páginas de calculadora (Tasks 7.5 e 9.2, Requisitos 2.3 e 11.7).
// Funções puras: sem Vue/Nuxt, testáveis em Node. O formato de WebApplication e FAQPage é o mesmo
// do site antigo (Requisito 14.4).

export interface FaqItem {
  question: string
  answer: string
}

/** Schema.org WebApplication: descreve a calculadora como aplicativo web gratuito. */
export function buildWebApplicationLd(options: { name: string; url: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: options.name,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web',
    inLanguage: 'pt-BR',
    url: options.url,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' }
  }
}

/** Schema.org FAQPage. As perguntas devem ser as MESMAS exibidas na página (regra do Google). */
export function buildFaqLd(items: FaqItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map(item => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer }
    }))
  }
}

export interface WebPageLdOptions {
  name: string
  description: string
  url: string
  /** Texto do aviso de saúde exatamente como aparece na página. */
  disclaimer: string
  /** Seletor CSS do elemento que contém o aviso (ex.: "#aviso-saude"). */
  disclaimerSelector: string
}

/**
 * Schema.org WebPage com o aviso de saúde marcado como um trecho identificado da página
 * (`WebPageElement` em `hasPart`, Requisito 11.7). O schema.org não tem uma propriedade
 * "aviso médico" e as calculadoras não são conteúdo médico, então NÃO usamos `MedicalWebPage`.
 * O aviso é um sinal de contexto para os buscadores; não gera resultado enriquecido.
 */
export function buildWebPageLd(options: WebPageLdOptions) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: options.name,
    description: options.description,
    url: options.url,
    inLanguage: 'pt-BR',
    isAccessibleForFree: true,
    hasPart: [
      {
        '@type': 'WebPageElement',
        name: 'Aviso de saúde',
        text: options.disclaimer,
        cssSelector: options.disclaimerSelector
      }
    ]
  }
}

/** Tipos de dados estruturados suportados e o dado que cada um recebe. */
export interface StructuredDataInput {
  WebApplication: { name: string; url: string }
  FAQPage: FaqItem[]
  WebPage: WebPageLdOptions
}

export type StructuredDataType = keyof StructuredDataInput

/** Gera o objeto JSON-LD de um tipo. Um só ponto de entrada para as páginas (Task 9.2). */
export function generateStructuredData<T extends StructuredDataType>(type: T, data: StructuredDataInput[T]): Record<string, unknown> {
  switch (type) {
    case 'WebApplication':
      return buildWebApplicationLd(data as StructuredDataInput['WebApplication'])
    case 'FAQPage':
      return buildFaqLd(data as StructuredDataInput['FAQPage'])
    case 'WebPage':
      return buildWebPageLd(data as StructuredDataInput['WebPage'])
    default:
      throw new Error(`Tipo de dado estruturado não suportado: ${String(type)}`)
  }
}

/**
 * Serializa JSON-LD para dentro de uma tag <script>. Troca "<" por \u003c: continua sendo JSON
 * válido, mas um texto contendo "</script>" não consegue fechar a tag e injetar HTML.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export interface CalculatorStructuredDataOptions {
  appName: string
  pageName: string
  pageDescription: string
  url: string
  faq: FaqItem[]
  disclaimer: string
  disclaimerSelector: string
}

/** As tags <script type="application/ld+json"> de uma página de calculadora, prontas para o `useHead`. */
export function buildStructuredDataScripts(options: CalculatorStructuredDataOptions) {
  const entries = [
    generateStructuredData('WebApplication', { name: options.appName, url: options.url }),
    generateStructuredData('FAQPage', options.faq),
    generateStructuredData('WebPage', {
      name: options.pageName,
      description: options.pageDescription,
      url: options.url,
      disclaimer: options.disclaimer,
      disclaimerSelector: options.disclaimerSelector
    })
  ]
  return entries.map(entry => ({ type: 'application/ld+json', innerHTML: serializeJsonLd(entry) }))
}