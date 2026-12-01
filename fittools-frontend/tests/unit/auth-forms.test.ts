import { describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR_MESSAGE } from '../../utils/api-client'
import {
  DEFAULT_AFTER_LOGIN,
  INVALID_CREDENTIALS_MESSAGE,
  PASSWORD_MIN_LENGTH,
  describeLoginError,
  safeRedirect,
  submitLogin,
  validateLogin,
  type LoginDeps
} from '../../utils/auth-forms'

describe('safeRedirect: aceita só caminhos internos do site', () => {
  it('o padrão é /perfil', () => {
    expect(DEFAULT_AFTER_LOGIN).toBe('/perfil')
    expect(safeRedirect(undefined)).toBe('/perfil')
  })

  it.each([
    ['/perfil', '/perfil'],
    ['/calculadora-de-imc', '/calculadora-de-imc'],
    ['/perfil?aba=saude#peso', '/perfil?aba=saude#peso'],
    ['/calculadora-de-imc?x=1&y=2', '/calculadora-de-imc?x=1&y=2'],
    ['/a/b/c', '/a/b/c'],
    ['/a//b', '/a//b'],
    ['/perfil/', '/perfil/'],
    ['/?q=//site-falso.com', '/?q=//site-falso.com'],
    ['/#//site-falso.com', '/#//site-falso.com'],
    ['/%2F%2Fsite-falso.com', '/%2F%2Fsite-falso.com'],
    ['/a/../perfil', '/perfil'],
    ['/', '/']
  ])('aceita %j e devolve %j', (raw, expected) => {
    expect(safeRedirect(raw)).toBe(expected)
  })

  it.each([
    '//site-falso.com',
    '///site-falso.com',
    '////site-falso.com',
    '//site-falso.com/perfil',
    '/\\site-falso.com',
    '/\\/site-falso.com',
    '\\\\site-falso.com',
    '\\/site-falso.com',
    'https://site-falso.com',
    'http://site-falso.com/perfil',
    'HTTPS://site-falso.com',
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:x',
    'site-falso.com',
    'perfil',
    './perfil',
    '../perfil',
    '?redirect=/perfil',
    '#/perfil',
    '',
    ' ',
    ' /perfil',
    '/perfil ',
    '/perfil\n',
    '/\t/site-falso.com',
    '/\n/site-falso.com',
    '/\r/site-falso.com',
    '/ /site-falso.com',
    '/\u0000/site-falso.com',
    '/\u007f/site-falso.com',
    '/perfil\u0001'
  ])('recusa %j e volta ao padrão', (raw) => {
    expect(safeRedirect(raw)).toBe('/perfil')
  })

  it.each([undefined, null, 42, true, {}, ['/perfil'], ['//site-falso.com', '/perfil']])('recusa o que não é texto (%j)', (raw) => {
    expect(safeRedirect(raw)).toBe('/perfil')
  })

  it.each(['/login', '/login/', '/login?redirect=/perfil', '/login#x', '/registro', '/registro/x', '/LOGIN', '/Registro', '/%6Cogin', '/./login', '/a/../login'])(
    'não devolve as páginas de autenticação (%j): evita laço',
    (raw) => {
      expect(safeRedirect(raw)).toBe('/perfil')
    }
  )

  it('páginas com nome parecido (login-ajuda, loginx) continuam permitidas', () => {
    expect(safeRedirect('/login-ajuda')).toBe('/login-ajuda')
    expect(safeRedirect('/registros')).toBe('/registros')
  })

  it('limita o tamanho: 2000 caracteres passa, 2001 não', () => {
    expect(safeRedirect(`/${'a'.repeat(1999)}`)).toBe(`/${'a'.repeat(1999)}`)
    expect(safeRedirect(`/${'a'.repeat(2000)}`)).toBe('/perfil')
  })

  it('aceita um padrão diferente', () => {
    expect(safeRedirect('//x.com', '/inicio')).toBe('/inicio')
    expect(safeRedirect(undefined, '/inicio')).toBe('/inicio')
    expect(safeRedirect('/ok', '/inicio')).toBe('/ok')
  })
})

describe('validateLogin', () => {
  const valid = { email: 'maria@example.com', password: 'Senha1234' }

  it('dados válidos não têm erro', () => {
    expect(validateLogin(valid)).toEqual({})
  })

  it('campos vazios pedem o preenchimento', () => {
    expect(validateLogin({ email: '', password: '' })).toEqual({
      email: 'Informe seu email.',
      password: 'Informe sua senha.'
    })
    expect(validateLogin({ email: '   ', password: '' }).email).toBe('Informe seu email.')
  })

  it.each(['abc', 'maria@', '@example.com', 'maria@example', 'maria@example.c', 'maria example@x.com', 'maria@@example.com', 'maria@exa mple.com'])(
    'email inválido %j',
    (email) => {
      expect(validateLogin({ ...valid, email }).email).toBe('Digite um email válido, como nome@exemplo.com.')
    }
  )

  it.each(['maria@example.com', '  maria@example.com  ', 'a+b@sub.example.com.br', 'MARIA@EXAMPLE.COM', 'maria.silva@exemplo.com.br'])(
    'email válido %j',
    (email) => {
      expect(validateLogin({ ...valid, email }).email).toBeUndefined()
    }
  )

  it('email com mais de 255 caracteres é inválido; com 255 passa', () => {
    expect(validateLogin({ ...valid, email: `${'a'.repeat(245)}@teste.com` }).email).toBeUndefined()
    expect(validateLogin({ ...valid, email: `${'a'.repeat(246)}@teste.com` }).email).toBeDefined()
  })

  it('a senha precisa de pelo menos 8 caracteres (conta caracteres, não unidades)', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8)
    expect(validateLogin({ ...valid, password: '1234567' }).password).toBe('A senha tem pelo menos 8 caracteres.')
    expect(validateLogin({ ...valid, password: '12345678' }).password).toBeUndefined()
    expect(validateLogin({ ...valid, password: 'Ab1😀😀😀😀😀' }).password).toBeUndefined()
    expect(validateLogin({ ...valid, password: 'Ab1😀😀😀😀' }).password).toBeDefined()
  })

  it('a senha não é aparada (espaços contam, como no servidor)', () => {
    expect(validateLogin({ ...valid, password: '       ' }).password).toBeDefined()
    expect(validateLogin({ ...valid, password: '        ' }).password).toBeUndefined()
  })
})

describe('describeLoginError', () => {
  it('401 vira "email ou senha incorretos" e pede para limpar a senha', () => {
    const failure = describeLoginError(new ApiError('unauthorized', 'Credenciais inválidas', { status: 401 }))
    expect(failure).toEqual({ message: INVALID_CREDENTIALS_MESSAGE, fields: {}, wrongCredentials: true })
  })

  it('nunca diz "sessão expirada" no login, mesmo que o texto padrão da API seja esse', () => {
    const failure = describeLoginError(new ApiError('unauthorized', 'Sua sessão expirou. Entre novamente.', { status: 401 }))
    expect(failure.message).not.toMatch(/sessão/i)
  })

  it('429 mostra a mensagem do servidor com o tempo de espera, sem limpar a senha', () => {
    const failure = describeLoginError(
      new ApiError('rate_limited', 'Muitas tentativas de login. Tente novamente em 12 minutos.', { status: 429, retryAfter: 720 })
    )
    expect(failure.message).toBe('Muitas tentativas de login. Tente novamente em 12 minutos.')
    expect(failure.wrongCredentials).toBe(false)
  })

  it('400 leva as mensagens por campo (só email e senha)', () => {
    const failure = describeLoginError(
      new ApiError('validation', 'Dados inválidos', {
        status: 400,
        fields: { email: 'Email inválido', password: 'Informe a senha', outro: 'x' }
      })
    )
    expect(failure.fields).toEqual({ email: 'Email inválido', password: 'Informe a senha' })
    expect(failure.wrongCredentials).toBe(false)
  })

  it('sem resposta (rede) e erro do servidor usam o texto seguro em português', () => {
    expect(describeLoginError(new ApiError('network', NETWORK_ERROR_MESSAGE)).message).toBe(NETWORK_ERROR_MESSAGE)
    expect(describeLoginError(new ApiError('server', 'Algo deu errado no servidor. Tente novamente em instantes.', { status: 500 })).message).toMatch(
      /Algo deu errado/
    )
  })

  it.each([new Error('SELECT * FROM users falhou'), 'texto', null, undefined, 42])('erro desconhecido (%j) vira mensagem genérica sem vazar detalhes', (error) => {
    const failure = describeLoginError(error)
    expect(failure.message).toBe('Ocorreu um erro inesperado. Tente novamente.')
    expect(failure.message).not.toContain('SELECT')
    expect(failure.wrongCredentials).toBe(false)
  })
})

describe('submitLogin', () => {
  const user = { id: '1', email: 'maria@example.com', name: 'Maria', created_at: '2030-01-01T00:00:00.000Z' }

  function makeDeps(post: LoginDeps['post'] = vi.fn().mockResolvedValue({ token: 'tok.en.value', user })) {
    return { post: vi.fn(post), onLogin: vi.fn() }
  }

  it('dados inválidos: não chama a API nem guarda sessão', async () => {
    const deps = makeDeps()
    const outcome = await submitLogin(deps, { email: 'abc', password: '123' }, undefined)
    expect(outcome.status).toBe('invalid')
    expect(deps.post).not.toHaveBeenCalled()
    expect(deps.onLogin).not.toHaveBeenCalled()
    if (outcome.status === 'invalid') expect(Object.keys(outcome.errors).sort()).toEqual(['email', 'password'])
  })

  it('sucesso: envia só email e senha para o endpoint certo e guarda a sessão', async () => {
    const deps = makeDeps()
    const outcome = await submitLogin(deps, { email: '  maria@example.com ', password: 'Senha1234' }, undefined)

    expect(deps.post).toHaveBeenCalledTimes(1)
    expect(deps.post).toHaveBeenCalledWith('/api/v1/auth/login', { email: 'maria@example.com', password: 'Senha1234' })
    expect(Object.keys(deps.post.mock.calls[0][1] as object).sort()).toEqual(['email', 'password'])
    expect(deps.onLogin).toHaveBeenCalledWith('tok.en.value', user)
    expect(outcome).toEqual({ status: 'success', user, redirectTo: '/perfil' })
  })

  it('a senha vai exatamente como foi digitada (com espaços), e o email mantém as maiúsculas', async () => {
    const deps = makeDeps()
    await submitLogin(deps, { email: 'Maria@Example.COM', password: ' Senha 1234 ' }, undefined)
    expect(deps.post).toHaveBeenCalledWith('/api/v1/auth/login', { email: 'Maria@Example.COM', password: ' Senha 1234 ' })
  })

  it('usa o redirect seguro e ignora o perigoso', async () => {
    const creds = { email: 'maria@example.com', password: 'Senha1234' }
    expect(((await submitLogin(makeDeps(), creds, '/calculadora-de-imc?a=1')) as { redirectTo: string }).redirectTo).toBe('/calculadora-de-imc?a=1')
    for (const evil of ['//site-falso.com', 'https://site-falso.com', '/\\site-falso.com', '/login', ['/x', '/y'], undefined]) {
      expect(((await submitLogin(makeDeps(), creds, evil)) as { redirectTo: string }).redirectTo).toBe('/perfil')
    }
  })

  it('falha da API (401): devolve o erro e NÃO guarda sessão', async () => {
    const deps = makeDeps(() => Promise.reject(new ApiError('unauthorized', 'Credenciais inválidas', { status: 401 })))
    const outcome = await submitLogin(deps, { email: 'maria@example.com', password: 'SenhaErrada1' }, undefined)
    expect(outcome.status).toBe('failed')
    expect(deps.onLogin).not.toHaveBeenCalled()
    if (outcome.status === 'failed') {
      expect(outcome.failure.wrongCredentials).toBe(true)
      expect(outcome.failure.message).toBe(INVALID_CREDENTIALS_MESSAGE)
    }
  })

  it('erro que não é da API também não derruba a página (não lança)', async () => {
    const deps = makeDeps(() => Promise.reject(new TypeError('Failed to fetch')))
    const outcome = await submitLogin(deps, { email: 'maria@example.com', password: 'Senha1234' }, undefined)
    expect(outcome.status).toBe('failed')
    expect(deps.onLogin).not.toHaveBeenCalled()
  })

  it('só guarda a sessão depois que a API respondeu', async () => {
    const order: string[] = []
    const deps = {
      post: vi.fn(async () => {
        order.push('post')
        return { token: 't.o.k', user }
      }),
      onLogin: vi.fn(() => order.push('login'))
    }
    await submitLogin(deps, { email: 'maria@example.com', password: 'Senha1234' }, undefined)
    expect(order).toEqual(['post', 'login'])
  })
})