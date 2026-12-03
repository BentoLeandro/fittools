// Restauração da sessão ao abrir o site (Task 6.4). Função pura: sem Nuxt/Pinia, testável em Node.

/** Aviso mostrado quando a sessão expirou e a pessoa estava numa página que exige login. */
export const SESSION_EXPIRED_MESSAGE = 'Sua sessão expirou. Entre novamente.'

interface ToastLike {
  toasts: { value: ReadonlyArray<{ message: string }> }
  info: (message: string) => unknown
}

/**
 * Mostra "Sua sessão expirou" uma única vez. O plugin de inicialização e a página de perfil podem
 * descobrir a mesma sessão expirada quase ao mesmo tempo (compartilham a mesma busca).
 */
export function announceSessionExpired(toast: ToastLike): void {
  if (toast.toasts.value.some((item) => item.message === SESSION_EXPIRED_MESSAGE)) return
  toast.info(SESSION_EXPIRED_MESSAGE)
}

/**
 * - `anonymous`: não há token salvo, nada a fazer.
 * - `restored`: o token vale e usuário e perfil foram carregados.
 * - `expired`: o servidor recusou o token (401); a sessão foi encerrada e o token apagado.
 * - `unavailable`: não deu para confirmar (sem conexão, erro do servidor). O token é mantido e a
 *   pessoa continua logada; a próxima chamada autenticada tenta de novo.
 */
export type RestoreOutcome = 'anonymous' | 'restored' | 'expired' | 'unavailable'

export interface RestoreDeps {
  /** Há token no localStorage? (a fonte da verdade; consultada de novo depois da chamada) */
  hasToken: () => boolean
  /** O `userStore.fetchUserData`: true se carregou, false se falhou (já encerra a sessão no 401). */
  fetchUserData: () => Promise<boolean>
}

export async function restoreSession(deps: RestoreDeps): Promise<RestoreOutcome> {
  if (!deps.hasToken()) return 'anonymous'

  let loaded: boolean
  try {
    loaded = await deps.fetchUserData()
  } catch {
    // Nunca deixa um erro daqui virar erro não tratado: o site funciona igual sem a sessão carregada.
    return 'unavailable'
  }
  if (loaded) return 'restored'

  // Falhou. Se o token sumiu, foi porque o servidor o recusou (o store apaga no 401).
  return deps.hasToken() ? 'unavailable' : 'expired'
}