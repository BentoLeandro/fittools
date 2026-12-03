// Iniciais do avatar (Task 8.3). Função pura: sem Vue/Nuxt, testável em Node.

/**
 * Primeira letra do primeiro e do último nome, em maiúsculas ("Maria da Silva" vira "MS").
 * Nome de uma palavra dá uma letra só; nome vazio dá "". Funciona com acentos e letras fora do
 * alfabeto latino, sem cortar um caractere ao meio.
 */
export function getInitials(name: string | null | undefined): string {
  const words = (name ?? '').normalize('NFC').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ''
  const first = Array.from(words[0])[0]
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : ''
  return (first + last).toLocaleUpperCase('pt-BR')
}