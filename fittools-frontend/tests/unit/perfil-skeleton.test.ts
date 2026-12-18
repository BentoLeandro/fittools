import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PROFILE_FIELDS } from '../../utils/profile-form'

const source = readFileSync(join(process.cwd(), 'pages', 'perfil.vue'), 'utf8')
const template = source.slice(source.indexOf('<template>'))
const between = (from: string, to: string) => {
  const start = template.indexOf(from)
  const end = template.indexOf(to, start + from.length)
  return start >= 0 && end > start ? template.slice(start, end) : ''
}
const skeleton = between("v-if=\"status === 'loading'\"", "v-else-if=\"status === 'error'\"")

describe('esqueleto de carregamento da página de perfil (Task 9.5, CLS)', () => {
  it('existe e substitui o antigo cartão de texto "Carregando"', () => {
    expect(skeleton.length).toBeGreaterThan(500)
    expect(skeleton).not.toMatch(/<p role="status" class="text-muted">Carregando/)
  })

  it('tem a mesma estrutura do conteúdo final: dois cartões arredondados com borda e o mesmo espaçamento', () => {
    expect((skeleton.match(/<section class="[^"]*rounded-\[18px\][^"]*p-6/g) || []).length).toBe(2)
    expect(skeleton).toContain('mb-6 rounded-[18px]')
    expect(skeleton).toContain('grid gap-4 sm:grid-cols-2')
  })

  it('reserva um bloco para cada campo do formulário (peso, altura, idade, sexo, atividade e objetivo)', () => {
    // 3 campos numéricos + 1 grupo de opções + 2 listas = 6 campos do perfil
    expect(PROFILE_FIELDS).toHaveLength(6)
    const numbers = (skeleton.match(/v-for="n in 3"/g) || []).length
    const lists = (skeleton.match(/v-for="n in 2" :key="`lista/g) || []).length
    expect(numbers).toBe(1)
    expect(lists).toBe(1)
    expect(skeleton).toContain('h-[46px]')
  })

  it('reserva o espaço do botão "Salvar Perfil" (52 px, como o botão real)', () => {
    expect(skeleton).toContain('h-[52px]')
  })

  it('os blocos de campo têm a altura do campo real (50 px): três numéricos e duas listas', () => {
    // o bloco do campo numérico e o da lista aparecem uma vez cada no código, repetidos por v-for (3 e 2)
    expect((skeleton.match(/h-\[50px\]/g) || []).length).toBe(2)
    expect(skeleton).not.toMatch(/h-6 rounded-xl border/)
  })

  it('as duas opções do sexo biológico têm a altura das opções reais (46 px)', () => {
    expect((skeleton.match(/h-\[46px\]/g) || []).length).toBe(2)
  })

  it('é só decoração para o leitor de tela: aria-hidden, e o aviso "Carregando" fica para ele', () => {
    expect(skeleton).toContain('aria-hidden="true"')
    expect(skeleton).toMatch(/<p role="status" class="sr-only">Carregando seu perfil…<\/p>/)
    expect(skeleton).toContain('aria-busy="true"')
  })

  it('a animação de pulso respeita quem pede menos movimento', () => {
    expect(skeleton).toContain('motion-safe:animate-pulse')
    expect(skeleton).not.toMatch(/(^|[\s"])animate-pulse/)
  })

  it('a página real continua tendo o formulário e o botão depois do carregamento', () => {
    expect(template).toContain('<CalculatorForm')
    expect(template).toContain('Salvar Perfil')
  })
})