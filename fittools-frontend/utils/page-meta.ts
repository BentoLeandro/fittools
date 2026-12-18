// Metadados de SEO de todas as páginas (Task 9.1): fonte única de título, descrição, Open Graph e
// Twitter Card. Funções puras: sem Vue/Nuxt, testáveis em Node.

/** Limites para a página de resultados do Google não cortar o texto. */
export const TITLE_MAX = 60
export const DESCRIPTION_MAX = 160

/** Imagem de compartilhamento (WhatsApp, Facebook, X). PNG 1200x630: SVG não é aceito nessas redes. */
export const OG_IMAGE = {
  path: '/og-image.png',
  width: 1200,
  height: 630,
  type: 'image/png',
  alt: 'FitTools Brasil: calculadoras fitness gratuitas baseadas em ciência'
} as const

export interface PageMeta {
  /** Texto da aba e do resultado do Google (máx. 60 caracteres). */
  title: string
  /** Resumo da página no Google (máx. 160 caracteres). */
  description: string
  /** Padrão: o mesmo `title` / `description`. Usados também no Twitter Card. */
  ogTitle?: string
  ogDescription?: string
  /** Nome do aplicativo no JSON-LD (só as calculadoras). */
  appName?: string
  /** `false` = página privada: noindex e sem canonical. */
  indexable: boolean
}

export const PAGE_META: Readonly<Record<string, PageMeta>> = {
  '/': {
    title: 'FitTools Brasil — Calculadoras Fitness Gratuitas',
    description:
      'Calcule IMC, calorias, proteína, gordura corporal, 1RM, zonas de frequência cardíaca, hidratação e pace de corrida. Gratuito, com fórmulas científicas.',
    indexable: true
  },
  '/calculadora-de-imc': {
    title: 'Calculadora de IMC Online Grátis e Peso Ideal | FitTools',
    description:
      'Calcule seu Índice de Massa Corporal (IMC), descubra sua faixa de peso saudável segundo a OMS e entenda as limitações do índice para praticantes de musculação.',
    ogTitle: 'Calculadora de IMC e Peso Ideal — FitTools',
    ogDescription: 'Calcule seu IMC em segundos e descubra sua faixa de peso ideal conforme a Organização Mundial da Saúde.',
    appName: 'Calculadora de IMC FitTools',
    indexable: true
  },
  '/calculadora-de-calorias': {
    title: 'Calculadora de Calorias Diárias (TMB e TDEE) | FitTools',
    description:
      'Calcule sua TMB e seu gasto calórico diário (TDEE) pela equação de Mifflin-St Jeor e descubra quantas calorias comer para emagrecer, manter ou ganhar peso.',
    ogTitle: 'Calculadora de Calorias e TMB — FitTools',
    ogDescription: 'Descubra seu gasto calórico diário e as calorias ideais para emagrecer, manter ou ganhar peso.',
    appName: 'Calculadora de Calorias FitTools',
    indexable: true
  },
  '/calculadora-de-proteina': {
    title: 'Calculadora de Proteína Diária (ISSN) | FitTools',
    description:
      'Descubra quantos gramas de proteína comer por dia conforme seu peso e objetivo: hipertrofia, definição ou saúde geral. Baseado na ISSN.',
    ogTitle: 'Calculadora de Proteína Diária — FitTools',
    ogDescription: 'Calcule sua ingestão proteica ideal com base nas diretrizes da International Society of Sports Nutrition.',
    appName: 'Calculadora de Proteína FitTools',
    indexable: true
  },
  '/calculadora-de-gordura-corporal': {
    title: 'Calculadora de Percentual de Gordura (US Navy) | FitTools',
    description:
      'Estime seu percentual de gordura corporal e sua massa magra usando só uma fita métrica e a fórmula da Marinha dos EUA (US Navy).',
    ogTitle: 'Calculadora de Gordura Corporal (US Navy) — FitTools',
    ogDescription: 'Estime sua composição corporal com alta precisão sem precisar de bioimpedância ou adipômetro.',
    appName: 'Calculadora de Gordura US Navy FitTools',
    indexable: true
  },
  '/calculadora-de-1rm': {
    title: 'Calculadora de 1RM: Carga Máxima e Repetições | FitTools',
    description:
      'Calcule sua repetição máxima (1RM) no supino, agachamento ou terra sem risco de lesão. Veja a tabela de percentuais para hipertrofia e força.',
    ogTitle: 'Calculadora de 1RM e Cargas de Treino — FitTools',
    ogDescription: 'Descubra sua força máxima teórica e todas as cargas de treinamento baseadas em percentuais de intensidade.',
    appName: 'Calculadora de 1RM FitTools',
    indexable: true
  },
  '/calculadora-de-frequencia-cardiaca': {
    title: 'Calculadora de Frequência Cardíaca e Zonas | FitTools',
    description:
      'Calcule sua FC máxima pela fórmula de Tanaka e descubra suas zonas de treino (Z1 a Z5) pelo método de reserva de Karvonen.',
    ogTitle: 'Calculadora de Frequência Cardíaca e Zonas de Treino — FitTools',
    ogDescription: 'Prescreva seu cardio no ritmo exato: Zonas 1 a 5 calculadas com a equação de reserva de Karvonen.',
    appName: 'Calculadora de Zonas Cardíacas FitTools',
    indexable: true
  },
  '/calculadora-de-agua': {
    title: 'Calculadora de Hidratação: Água por Peso e Treino | FitTools',
    description:
      'Calcule quantos litros de água beber por dia conforme seu peso corporal e tempo diário de atividade física. Baseado no posicionamento do ACSM.',
    ogTitle: 'Calculadora de Hidratação Diária — FitTools',
    ogDescription: 'Descubra sua meta exata de água considerando sua massa corporal e o volume de suor perdido nos treinos.',
    appName: 'Calculadora de Água FitTools',
    indexable: true
  },
  '/calculadora-de-pace': {
    title: 'Calculadora de Pace de Corrida e Previsão | FitTools',
    description:
      'Calcule seu ritmo médio de corrida (min/km), velocidade em km/h e projete seus tempos para 5k, 10k, meia maratona e maratona pela fórmula de Peter Riegel.',
    ogTitle: 'Calculadora de Pace de Corrida — FitTools',
    ogDescription: 'Converta tempo e distância no seu pace exato e descubra suas projeções para provas de 5 km até 42 km.',
    appName: 'Calculadora de Pace FitTools',
    indexable: true
  },
  // Páginas privadas: noindex, fora do sitemap e do robots.txt. Têm Open Graph e Twitter só para que
  // um link colado em um chat mostre um cartão decente.
  '/login': {
    title: 'Entrar | FitTools Brasil',
    description: 'Entre na sua conta FitTools para salvar seu perfil de saúde e preencher as calculadoras automaticamente.',
    indexable: false
  },
  '/registro': {
    title: 'Criar conta | FitTools Brasil',
    description: 'Crie sua conta gratuita no FitTools para salvar seu perfil de saúde e preencher as calculadoras automaticamente.',
    indexable: false
  },
  '/perfil': {
    title: 'Meu perfil | FitTools Brasil',
    description: 'Seu perfil de saúde no FitTools Brasil.',
    indexable: false
  }
}

export interface SeoTagContext {
  /** URL completa da página (domínio de produção + caminho). */
  url: string
  /** URL completa da imagem de compartilhamento. */
  imageUrl: string
  siteName: string
}

/** Tags Open Graph e Twitter Card de uma página, no formato do `useSeoMeta`. */
export function buildSeoTags(meta: PageMeta, context: SeoTagContext) {
  const ogTitle = meta.ogTitle ?? meta.title
  const ogDescription = meta.ogDescription ?? meta.description
  return {
    title: meta.title,
    description: meta.description,
    ogTitle,
    ogDescription,
    ogType: 'website' as const,
    ogUrl: context.url,
    ogSiteName: context.siteName,
    ogLocale: 'pt_BR',
    ogImage: context.imageUrl,
    ogImageWidth: OG_IMAGE.width,
    ogImageHeight: OG_IMAGE.height,
    ogImageType: OG_IMAGE.type,
    ogImageAlt: OG_IMAGE.alt,
    twitterCard: 'summary_large_image' as const,
    twitterTitle: ogTitle,
    twitterDescription: ogDescription,
    twitterImage: context.imageUrl,
    twitterImageAlt: OG_IMAGE.alt
  }
}