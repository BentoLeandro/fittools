import { CALCULATOR_DISCLAIMER, DISCLAIMER_ELEMENT_ID } from '~/utils/site'
import { buildStructuredDataScripts, type FaqItem } from '~/utils/seo'

export interface CalculatorSeoOptions {
  /** Caminho da página, idêntico ao do site antigo (ex.: "/calculadora-de-imc"). Os textos vêm de `PAGE_META`. */
  path: string
  /** Perguntas frequentes: viram o JSON-LD FAQPage e devem ser as mesmas exibidas na página. */
  faq: FaqItem[]
}

/**
 * Meta tags da página de uma calculadora: tudo de `usePageSeo` mais os dados estruturados
 * WebApplication, FAQPage e WebPage com o aviso de saúde (Requisitos 2.3 e 11.7).
 */
export function useCalculatorSeo(options: CalculatorSeoOptions) {
  const { meta, url } = usePageSeo(options.path)

  useHead({
    script: buildStructuredDataScripts({
      appName: meta.appName ?? meta.title,
      pageName: meta.title,
      pageDescription: meta.description,
      url,
      faq: options.faq,
      disclaimer: CALCULATOR_DISCLAIMER,
      disclaimerSelector: `#${DISCLAIMER_ELEMENT_ID}`
    })
  })
}