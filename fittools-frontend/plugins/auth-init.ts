import { AUTH_TOKEN_KEY } from '../stores/user'
import { buildLoginRedirect, hasStoredToken, requiresAuth } from '../utils/auth-guard'
import { announceSessionExpired, restoreSession } from '../utils/session-restore'

/**
 * Restaura a sessão ao abrir o site (Task 6.4): se há token salvo, busca usuário e perfil de saúde
 * em `GET /api/v1/users/me`.
 *
 * - Só no navegador. No build estático (SSG) não existe sessão.
 * - Não bloqueia a renderização: roda depois que o app montou (`app:mounted`). Isso também garante
 *   que o store já leu o token do localStorage (ele só lê depois da montagem, para não quebrar a
 *   hidratação) e que o cabeçalho continua igual ao HTML gerado até a primeira pintura.
 * - Token recusado (401): o store apaga o token e zera os dados. Se a pessoa está numa página que
 *   exige login, vai para o login com `?redirect=` e vê um aviso; nas páginas públicas só perde a
 *   sessão, sem interrupção.
 * - Falha de rede ou erro do servidor: mantém o token e não mostra nada.
 */
export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  // Capturados agora: depois de um await o contexto do Nuxt não está mais disponível.
  const router = useRouter()
  const toast = useToast()

  async function restore() {
    try {
      // O store é criado aqui (e não na configuração do plugin) para ler o token só depois da montagem.
      const userStore = useUserStore()
      const outcome = await restoreSession({
        hasToken: () => hasStoredToken(localStorage, AUTH_TOKEN_KEY),
        fetchUserData: () => userStore.fetchUserData()
      })

      if (outcome !== 'expired') return
      const current = router.currentRoute.value
      if (!requiresAuth(current.meta)) return
      announceSessionExpired(toast)
      await router.replace(buildLoginRedirect(current))
    } catch {
      // A restauração é um extra: se algo inesperado acontecer, o site segue funcionando.
    }
  }

  nuxtApp.hook('app:mounted', () => {
    // Sem retornar a promessa: a montagem não espera pela rede.
    void restore()
  })
})