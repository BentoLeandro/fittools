import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_TOKEN_KEY } from '../../stores/user'
import { requiresAuth } from '../../utils/auth-guard'
import { SESSION_EXPIRED_MESSAGE, announceSessionExpired, restoreSession } from '../../utils/session-restore'

describe('requiresAuth', () => {
  it('true para middleware "auth", sozinho ou em lista', () => {
    expect(requiresAuth({ middleware: 'auth' })).toBe(true)
    expect(requiresAuth({ middleware: ['outro', 'auth'] })).toBe(true)
  })

  it('false para páginas públicas', () => {
    expect(requiresAuth({})).toBe(false)
    expect(requiresAuth(undefined)).toBe(false)
    expect(requiresAuth({ middleware: 'outro' })).toBe(false)
    expect(requiresAuth({ middleware: ['a', 'b'] })).toBe(false)
    expect(requiresAuth({ middleware: 'authz' })).toBe(false)
    expect(requiresAuth({ middleware: [] })).toBe(false)
    expect(requiresAuth({ middleware: { auth: true } })).toBe(false)
  })
})

describe('restoreSession', () => {
  it('sem token: não chama a API', async () => {
    const fetchUserData = vi.fn()
    expect(await restoreSession({ hasToken: () => false, fetchUserData })).toBe('anonymous')
    expect(fetchUserData).not.toHaveBeenCalled()
  })

  it('com token e dados carregados: restored', async () => {
    const fetchUserData = vi.fn().mockResolvedValue(true)
    expect(await restoreSession({ hasToken: () => true, fetchUserData })).toBe('restored')
    expect(fetchUserData).toHaveBeenCalledTimes(1)
  })

  it('falha e o token sumiu (o store apagou no 401): expired', async () => {
    let token = true
    const fetchUserData = vi.fn(async () => {
      token = false
      return false
    })
    expect(await restoreSession({ hasToken: () => token, fetchUserData })).toBe('expired')
  })

  it('falha e o token continua (sem rede, erro do servidor): unavailable', async () => {
    const fetchUserData = vi.fn().mockResolvedValue(false)
    expect(await restoreSession({ hasToken: () => true, fetchUserData })).toBe('unavailable')
  })

  it('se a busca lançar, não propaga o erro: unavailable', async () => {
    const fetchUserData = vi.fn().mockRejectedValue(new Error('boom'))
    expect(await restoreSession({ hasToken: () => true, fetchUserData })).toBe('unavailable')
  })

  it('a mensagem de sessão expirada está em português', () => {
    expect(SESSION_EXPIRED_MESSAGE).toBe('Sua sessão expirou. Entre novamente.')
  })
})

describe('plugin auth-init', () => {
  const hooks = new Map<string, () => unknown>()
  const fetchUserData = vi.fn()
  const replace = vi.fn()
  const info = vi.fn()
  let route: { fullPath: string; path: string; meta: { middleware?: unknown } }

  /** Carrega o plugin com as dependências do Nuxt simuladas e devolve a função do hook. */
  async function loadPlugin() {
    hooks.clear()
    vi.resetModules()
    vi.stubGlobal('defineNuxtPlugin', (fn: unknown) => fn)
    vi.stubGlobal('useRouter', () => ({ currentRoute: { value: route }, replace }))
    vi.stubGlobal('useToast', () => ({ info, toasts: { value: [] } }))
    vi.stubGlobal('useUserStore', () => ({ fetchUserData }))
    const plugin = (await import('../../plugins/auth-init')).default as (app: unknown) => void
    plugin({ hook: (name: string, fn: () => unknown) => hooks.set(name, fn) })
    return hooks.get('app:mounted')!
  }

  /** O hook não devolve promessa; espera as tarefas pendentes terminarem. */
  const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

  beforeEach(() => {
    localStorage.clear()
    fetchUserData.mockReset()
    replace.mockReset()
    info.mockReset()
    route = { fullPath: '/', path: '/', meta: {} }
  })

  it('registra só o hook app:mounted e o hook não devolve promessa (não bloqueia a montagem)', async () => {
    const hook = await loadPlugin()
    expect([...hooks.keys()]).toEqual(['app:mounted'])
    expect(hook()).toBeUndefined()
    await flush()
  })

  it('sem token não chama a API', async () => {
    const hook = await loadPlugin()
    hook()
    await flush()
    expect(fetchUserData).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('com token chama fetchUserData uma vez e não redireciona', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockResolvedValue(true)
    route = { fullPath: '/perfil', path: '/perfil', meta: { middleware: 'auth' } }
    const hook = await loadPlugin()
    hook()
    await flush()
    expect(fetchUserData).toHaveBeenCalledTimes(1)
    expect(replace).not.toHaveBeenCalled()
    expect(info).not.toHaveBeenCalled()
  })

  it('token recusado numa página privada: aviso e vai para o login com ?redirect=', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockImplementation(async () => {
      localStorage.removeItem(AUTH_TOKEN_KEY) // o store apaga o token no 401
      return false
    })
    route = { fullPath: '/perfil?aba=saude', path: '/perfil', meta: { middleware: 'auth' } }
    const hook = await loadPlugin()
    hook()
    await flush()
    expect(info).toHaveBeenCalledWith('Sua sessão expirou. Entre novamente.')
    expect(replace).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/perfil?aba=saude' } })
  })

  it('token recusado numa página pública: só perde a sessão, sem aviso nem redirecionamento', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockImplementation(async () => {
      localStorage.removeItem(AUTH_TOKEN_KEY)
      return false
    })
    route = { fullPath: '/calculadora-de-imc', path: '/calculadora-de-imc', meta: {} }
    const hook = await loadPlugin()
    hook()
    await flush()
    expect(fetchUserData).toHaveBeenCalledTimes(1)
    expect(info).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('sem conexão numa página privada: mantém o token e não redireciona', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockResolvedValue(false)
    route = { fullPath: '/perfil', path: '/perfil', meta: { middleware: 'auth' } }
    const hook = await loadPlugin()
    hook()
    await flush()
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBe('a.b.c')
    expect(info).not.toHaveBeenCalled()
    expect(replace).not.toHaveBeenCalled()
  })

  it('erro inesperado não vira erro não tratado', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockRejectedValue(new Error('boom'))
    const rejections: unknown[] = []
    const onRejection = (reason: unknown) => rejections.push(reason)
    process.on('unhandledRejection', onRejection)
    const hook = await loadPlugin()
    hook()
    await flush()
    await flush()
    process.off('unhandledRejection', onRejection)
    expect(rejections).toEqual([])
    expect(replace).not.toHaveBeenCalled()
  })

  it('falha ao redirecionar também não vira erro não tratado', async () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'a.b.c')
    fetchUserData.mockImplementation(async () => {
      localStorage.removeItem(AUTH_TOKEN_KEY)
      return false
    })
    replace.mockRejectedValue(new Error('navegação falhou'))
    route = { fullPath: '/perfil', path: '/perfil', meta: { middleware: ['auth'] } }
    const rejections: unknown[] = []
    const onRejection = (reason: unknown) => rejections.push(reason)
    process.on('unhandledRejection', onRejection)
    const hook = await loadPlugin()
    hook()
    await flush()
    await flush()
    process.off('unhandledRejection', onRejection)
    expect(rejections).toEqual([])
  })
})
describe('announceSessionExpired', () => {
  it('mostra o aviso uma vez', () => {
    const info = vi.fn()
    announceSessionExpired({ toasts: { value: [] }, info })
    expect(info).toHaveBeenCalledWith(SESSION_EXPIRED_MESSAGE)
  })

  it('não repete se o aviso já está na tela', () => {
    const info = vi.fn()
    announceSessionExpired({ toasts: { value: [{ message: SESSION_EXPIRED_MESSAGE }] }, info })
    expect(info).not.toHaveBeenCalled()
  })

  it('outros avisos na tela não impedem', () => {
    const info = vi.fn()
    announceSessionExpired({ toasts: { value: [{ message: 'Perfil atualizado com sucesso!' }] }, info })
    expect(info).toHaveBeenCalledTimes(1)
  })
})