import { describe, expect, it } from 'vitest'
import { getInitials } from '../../utils/user-initials'

describe('getInitials', () => {
  it.each([
    ['Maria da Silva', 'MS'],
    ['Usuario Teste', 'UT'],
    ['Leandro Reis Bento', 'LB'],
    ['Ana Maria de Souza Lima', 'AL'],
    ['Maria', 'M'],
    ['  maria   silva  ', 'MS'],
    ['joão carlos', 'JC'],
    ['Álvaro Éder', 'ÁÉ'],
    ["D'Ávila Costa", 'DC'],
    ['Ana-Maria Souza', 'AS'],
    ['李 雷', '李雷']
  ])('%j vira %j', (name, expected) => {
    expect(getInitials(name)).toBe(expected)
  })

  it.each([[''], ['   '], ['\t\n'], [null], [undefined]])('sem nome (%j) devolve vazio', (name) => {
    expect(getInitials(name)).toBe('')
  })

  it('junta letra e acento solto (NFD) antes de pegar a inicial', () => {
    expect(getInitials('a\u0301lvaro e\u0301der')).toBe('ÁÉ')
    expect(getInitials('a\u0301lvaro e\u0301der')).toHaveLength(2)
  })

  it('não corta um caractere fora do plano básico ao meio', () => {
    expect(getInitials('𠮷 田')).toBe('𠮷田')
  })

  it('usa no máximo duas letras', () => {
    expect(getInitials('a b c d e f')).toHaveLength(2)
  })

  it('põe a inicial em maiúscula', () => {
    expect(getInitials('ivo ines')).toBe('II')
  })
})