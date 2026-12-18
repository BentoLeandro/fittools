import { PAGE_META, OG_IMAGE, buildSeoTags } from '~/utils/page-meta'

/**
 * Meta tags de uma página (Task 9.1): título, descrição, Open Graph, Twitter Card, canonical e
 * robots, tudo a partir de `PAGE_META` (utils/page-meta.ts). O domínio vem de `site.url`
 * (nuxt.config), então canonical, og:url e og:image sempre batem com a produção.
 * Páginas privadas (`indexable: false`) saem com `noindex, nofollow` e sem canonical.
 */
export function usePageSeo(path: string) {
  const meta = PAGE_META[path]
  if (!meta) throw new Error(`Sem metadados de SEO para a rota ${path} (utils/page-meta.ts)`)

  const site = useSiteConfig()
  const url = `${site.url}${path}`

  useSeoMeta(buildSeoTags(meta, { url, imageUrl: `${site.url}${OG_IMAGE.path}`, siteName: site.name }))

  if (meta.indexable) {
    useHead({ link: [{ rel: 'canonical', href: url }] })
  } else {
    useSeoMeta({ robots: 'noindex, nofollow' })
  }

  return { meta, url }
}