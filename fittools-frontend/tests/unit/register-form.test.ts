import { describe, expect, it, vi } from 'vitest'
import { ApiError, NETWORK_ERROR_MESSAGE } from '../../utils/api-client'
import {
  EMAIL_TAKEN_MESSAGE,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_BYTES,
  checkPasswordRequirements,
  describeRegisterError,
  normalizeName,
  passwordByteLength,
  passwordStrength,
  submitRegister,
  validateRegister,
  type RegisterDeps
} from '../../utils/register-form'

const VALID = { name: 'Maria da Silva', email: 'maria@example.com', password: 'Zq9xKm2p' }

describe('normalizeName', () => {
  it('tira espaços das pontas e repetidos', () => {
    expect(normalizeName('  Maria   da \t Silva  ')).toBe('Maria da Silva')
  })

  it('junta letra e acento (NFD vira NFC)', () => {
    expect(normalizeName('Joa\u0303o')).toBe('João')
    expect(normalizeName('Joa\u0303o')).toHaveLength(4)
  })
})

describe('passwordByteLength', () => {
  it('conta bytes UTF-8, depois de juntar os acentos', () => {
    expect(passwordByteLength('abc')).toBe(3)
    expect(passwordByteLength('é')).toBe(2)
    expect(passwordByteLength('e\u0301')).toBe(2)
    expect(passwordByteLength('😀')).toBe(4)
  })
})

describe('checkPasswordRequirements', () => {
  it('senha completa cumpre tudo', () => {
    expect(checkPasswordRequirements('Zq9xKm2p')).toEqual({ length: true, upper: true, lower: true, digit: true })
  })

  it('senha vazia não cumpre nada', () => {
    expect(checkPasswordRequirements('')).toEqual({ length: false, upper: false, lower: false, digit: false })
  })

  it('cada requisito é independente', () => {
    expect(checkPasswordRequirements('abcdefgh')).toEqual({ length: true, upper: false, lower: true, digit: false })
    expect(checkPasswordRequirements('ABCDEFGH')).toEqual({ length: true, upper: true, lower: false, digit: false })
    expect(checkPasswordRequirements('12345678')).toEqual({ length: true, upper: false, lower: false, digit: true })
    expect(checkPasswordRequirements('Ab1')).toEqual({ length: false, upper: true, lower: true, digit: true })
  })

  it('aceita letras com acento e conta 8 caracteres exatos', () => {
    expect(checkPasswordRequirements('Ação1234')).toEqual({ length: true, upper: true, lower: true, digit: true })
    expect(checkPasswordRequirements('Abcdef1').length).toBe(false)
    expect(checkPasswordRequirements('Abcdefg1').length).toBe(true)
  })

  it('conta caracteres, não unidades: 8 emojis valem 8', () => {
    expect(checkPasswordRequirements('😀'.repeat(8)).length).toBe(true)
    expect(checkPasswordRequirements('😀'.repeat(7)).length).toBe(false)
  })

  it('dígito de outro alfabeto também conta como número (como no servidor)', () => {
    expect(checkPasswordRequirements('٣').digit).toBe(true)
  })
  it('acento solto (NFD) é juntado antes de classificar', () => {
    expect(checkPasswordRequirements('E\u0301').upper).toBe(true)
    expect(checkPasswordRequirements('e\u0301').lower).toBe(true)
  })
})

describe('passwordStrength', () => {
  it('vazia', () => {
    const s = passwordStrength('')
    expect(s.level).toBe('empty')
    expect(s.score).toBe(0)
    expect(s.hint).toBeUndefined()
  })

  it.each(['a', 'abc', 'senha', 'Abc1', 'abcdefgh', 'ABCDEFGH1', 'Abcdefgh'])('%j não cumpre as regras: fraca, sem aviso de senha comum', (pw) => {
    const s = passwordStrength(pw)
    expect(s.level).toBe('weak')
    expect(s.score).toBe(1)
    expect(s.label).toBe('fraca')
    expect(s.hint).toBeUndefined()
  })

  it.each(['Senha1234', 'Senha123', 'Password1', 'Qwerty123', 'Admin123', 'Brasil123', 'Teste123', '1Q2w3e4r', 'Abc12345'])(
    '%j cumpre as regras mas é comum: fraca com aviso',
    (pw) => {
      const s = passwordStrength(pw)
      expect(s.level).toBe('weak')
      expect(s.hint).toMatch(/comuns/)
    }
  )

  it.each(['Abcdef12', 'Xqwer9Lm', 'Zq9asdfK', 'Mnzxcv7P', 'Zq9Kmx0123', 'Aaaa1111bB', 'Zq9xKmmmm'])('%j tem sequência óbvia ou repetição: fraca com aviso', (pw) => {
    const s = passwordStrength(pw)
    expect(s.level).toBe('weak')
    expect(s.hint).toBeDefined()
  })

  it('média: cumpre as regras, sem padrão fraco, curta', () => {
    const s = passwordStrength('Zq9xKm2p')
    expect(s).toMatchObject({ level: 'medium', score: 2, label: 'média' })
    expect(s.hint).toBeUndefined()
  })

  it('12 caracteres sem símbolo ainda é média; com símbolo é forte', () => {
    expect(passwordStrength('Zq9xKm2pLw4n').level).toBe('medium')
    expect(passwordStrength('Zq9-xKm2pLw4').level).toBe('strong')
  })

  it('11 caracteres com símbolo é média', () => {
    expect(passwordStrength('Zq9-xKm2pLw').level).toBe('medium')
  })

  it('16 caracteres sem símbolo é forte; 15 é média', () => {
    expect(passwordStrength('Zq9xKm2pLw4nRt7v')).toMatchObject({ level: 'strong', score: 3, label: 'forte' })
    expect(passwordStrength('Zq9xKm2pLw4nRt7').level).toBe('medium')
  })

  it('o tamanho da força conta caracteres, não unidades: emoji vale 1', () => {
    // 10 caracteres (14 unidades UTF-16) com símbolo: ainda é média, não forte
    expect(passwordStrength('Zq9-xK😀😀😀😀').level).toBe('medium')
    expect(passwordStrength('Zq9-xKm2p😀😀😀').level).toBe('strong')
  })

  it('espaço conta como símbolo', () => {
    expect(passwordStrength('Zq9 xKm2pLw4').level).toBe('strong')
  })

  it('devolve os requisitos junto', () => {
    expect(passwordStrength('abc').requirements).toEqual(checkPasswordRequirements('abc'))
  })
})

describe('validateRegister: dados corretos', () => {
  it('não devolve erros', () => {
    expect(validateRegister(VALID)).toEqual({})
  })

  it.each(['Ana', 'Jo', 'João', "D'Ávila", 'D’Ávila', 'Ana-Maria', 'José da Silva Júnior', 'Zoë', 'Åsa', '李雷', 'Joa\u0303o'])('aceita o nome %j', (name) => {
    expect(validateRegister({ ...VALID, name }).name).toBeUndefined()
  })

  it('aceita nome com exatamente 100 caracteres', () => {
    expect(validateRegister({ ...VALID, name: 'a'.repeat(NAME_MAX_LENGTH) }).name).toBeUndefined()
  })
})

describe('validateRegister: nome', () => {
  it.each(['', '   ', '\t\n'])('vazio (%j)', (name) => {
    expect(validateRegister({ ...VALID, name }).name).toBe('Informe seu nome.')
  })

  it('1 letra: curto demais', () => {
    expect(validateRegister({ ...VALID, name: 'A' }).name).toBe('O nome precisa ter pelo menos 2 letras.')
    expect(validateRegister({ ...VALID, name: '  A  ' }).name).toBe('O nome precisa ter pelo menos 2 letras.')
  })

  it('acento solto é juntado antes de medir', () => {
    expect(validateRegister({ ...VALID, name: 'A\u0301' }).name).toBe('O nome precisa ter pelo menos 2 letras.')
  })

  it('101 caracteres: longo demais', () => {
    expect(validateRegister({ ...VALID, name: 'a'.repeat(101) }).name).toBe('O nome pode ter no máximo 100 caracteres.')
  })

  it('espaços das pontas e repetidos não contam para o limite', () => {
    expect(validateRegister({ ...VALID, name: `  ${'a'.repeat(100)}  ` }).name).toBeUndefined()
  })

  it.each(['Maria2', '123', 'Maria.', 'M@ria', '-Ana', "'Ana", 'Ana_Maria', '😀😀', 'Maria <b>', 'Ana\u200bMaria'])('rejeita o nome %j', (name) => {
    expect(validateRegister({ ...VALID, name }).name).toBe('Use apenas letras, espaços, hífens e apóstrofos no nome.')
  })
})

describe('validateRegister: email', () => {
  it('vazio', () => {
    expect(validateRegister({ ...VALID, email: '' }).email).toBe('Informe seu email.')
    expect(validateRegister({ ...VALID, email: '   ' }).email).toBe('Informe seu email.')
  })

  it.each(['maria', 'maria@', '@example.com', 'maria@example', 'maria example@x.com'])('rejeita %j', (email) => {
    expect(validateRegister({ ...VALID, email }).email).toBeTruthy()
  })

  it('aceita email com espaços nas pontas', () => {
    expect(validateRegister({ ...VALID, email: '  maria@example.com ' }).email).toBeUndefined()
  })
})

describe('validateRegister: senha', () => {
  it('vazia', () => {
    expect(validateRegister({ ...VALID, password: '' }).password).toBe('Crie uma senha.')
  })

  it('lista só o que falta, em português correto', () => {
    const msg = (password: string) => validateRegister({ ...VALID, password }).password
    expect(msg('abc')).toBe('A senha precisa ter pelo menos 8 caracteres, uma letra maiúscula e um número.')
    expect(msg('senhasenha')).toBe('A senha precisa ter uma letra maiúscula e um número.')
    expect(msg('SENHA1234')).toBe('A senha precisa ter uma letra minúscula.')
    expect(msg('Abcdef1')).toBe('A senha precisa ter pelo menos 8 caracteres.')
    expect(msg('Abcdefgh')).toBe('A senha precisa ter um número.')
    expect(msg('1')).toBe('A senha precisa ter pelo menos 8 caracteres, uma letra maiúscula e uma letra minúscula.')
    expect(msg('x')).toBe('A senha precisa ter pelo menos 8 caracteres, uma letra maiúscula e um número.')
  })

  it('exatamente 8 caracteres com tudo é aceita', () => {
    expect(validateRegister({ ...VALID, password: 'Abcdefg1' }).password).toBeUndefined()
  })

  it('senha fraca por ser comum ainda é aceita (o servidor só exige as regras)', () => {
    expect(validateRegister({ ...VALID, password: 'Senha1234' }).password).toBeUndefined()
  })

  it('limite de 72 bytes', () => {
    expect(PASSWORD_MAX_BYTES).toBe(72)
    expect(validateRegister({ ...VALID, password: `Aa1${'a'.repeat(69)}` }).password).toBeUndefined()
    expect(validateRegister({ ...VALID, password: `Aa1${'a'.repeat(70)}` }).password).toMatch(/longa demais.*72 bytes/)
  })

  it('o limite conta bytes, não caracteres: acentos pesam 2', () => {
    expect(validateRegister({ ...VALID, password: `Aa1${'é'.repeat(34)}` }).password).toBeUndefined()
    expect(validateRegister({ ...VALID, password: `Aa1${'é'.repeat(35)}` }).password).toMatch(/longa demais/)
  })

  it('o limite usa a forma NFC (como o servidor): acento solto não estoura à toa', () => {
    expect(validateRegister({ ...VALID, password: `Aa1${'e\u0301'.repeat(34)}` }).password).toBeUndefined()
    expect(validateRegister({ ...VALID, password: `Aa1${'e\u0301'.repeat(35)}` }).password).toMatch(/longa demais/)
  })

  it('espaços nas pontas fazem parte da senha (não são cortados)', () => {
    expect(validateRegister({ ...VALID, password: '       ' }).password).toMatch(/precisa ter/)
    expect(validateRegister({ ...VALID, password: ' Abcdef1' }).password).toBeUndefined()
  })
})

describe('validateRegister: vários erros juntos', () => {
  it('cada campo recebe o seu', () => {
    const errors = validateRegister({ name: '', email: '', password: '' })
    expect(Object.keys(errors).sort()).toEqual(['email', 'name', 'password'])
  })
})

describe('describeRegisterError', () => {
  it('409: o erro vai para o campo email e o formulário sabe que o email já existe', () => {
    const failure = describeRegisterError(new ApiError('conflict', 'Email já cadastrado', { status: 409 }))
    expect(failure).toEqual({ message: '', fields: { email: EMAIL_TAKEN_MESSAGE }, emailTaken: true })
    expect(EMAIL_TAKEN_MESSAGE).toBe('Este email já está cadastrado. Entre na sua conta ou use outro email.')
  })

  it('400 com campos: leva só name, email e password e pede para conferir', () => {
    const failure = describeRegisterError(
      new ApiError('validation', 'Dados inválidos', {
        status: 400,
        fields: { name: 'Nome inválido', email: 'Email inválido', password: 'Senha fraca', outro: 'x' }
      })
    )
    expect(failure.fields).toEqual({ name: 'Nome inválido', email: 'Email inválido', password: 'Senha fraca' })
    expect(failure.message).toBe('Confira os campos destacados e tente novamente.')
    expect(failure.emailTaken).toBe(false)
  })

  it('400 só com campo desconhecido: mostra a mensagem geral da API', () => {
    const failure = describeRegisterError(new ApiError('validation', 'Dados inválidos', { status: 400, fields: { outro: 'x' } }))
    expect(failure.fields).toEqual({})
    expect(failure.message).toBe('Dados inválidos')
  })

  it('400 sem campos: mostra a mensagem geral da API', () => {
    const failure = describeRegisterError(new ApiError('validation', 'Dados inválidos', { status: 400 }))
    expect(failure).toEqual({ message: 'Dados inválidos', fields: {}, emailTaken: false })
  })

  it('429 passa a mensagem do servidor (tempo de espera)', () => {
    const failure = describeRegisterError(
      new ApiError('rate_limited', 'Muitos cadastros. Tente novamente em 60 minutos.', { status: 429, retryAfter: 3600 })
    )
    expect(failure).toEqual({ message: 'Muitos cadastros. Tente novamente em 60 minutos.', fields: {}, emailTaken: false })
  })

  it('rede e servidor usam o texto seguro', () => {
    expect(describeRegisterError(new ApiError('network', NETWORK_ERROR_MESSAGE)).message).toBe(NETWORK_ERROR_MESSAGE)
    expect(describeRegisterError(new ApiError('server', 'Algo deu errado no servidor. Tente novamente em instantes.', { status: 500 })).message).toMatch(
      /Algo deu errado/
    )
  })

  it.each([new Error('P2002 unique constraint on users_email_key'), 'texto', null, undefined, 42])('erro desconhecido (%j) vira mensagem genérica', (error) => {
    const failure = describeRegisterError(error)
    expect(failure).toEqual({ message: 'Ocorreu um erro inesperado. Tente novamente.', fields: {}, emailTaken: false })
  })
})

describe('submitRegister', () => {
  const user = { id: '1', email: 'maria@example.com', name: 'Maria da Silva', created_at: '2030-01-01T00:00:00.000Z' }

  function makeDeps(post: RegisterDeps['post'] = vi.fn().mockResolvedValue({ token: 'tok.en.value', user })) {
    return { post: vi.fn(post), onLogin: vi.fn() }
  }

  it('dados inválidos: não chama a API nem guarda sessão', async () => {
    const deps = makeDeps()
    const outcome = await submitRegister(deps, { name: '', email: 'abc', password: '1' }, undefined)
    expect(outcome.status).toBe('invalid')
    expect(deps.post).not.toHaveBeenCalled()
    expect(deps.onLogin).not.toHaveBeenCalled()
    if (outcome.status === 'invalid') expect(Object.keys(outcome.errors).sort()).toEqual(['email', 'name', 'password'])
  })

  it('sucesso: envia só name, email e password ao endpoint certo e guarda a sessão', async () => {
    const deps = makeDeps()
    const outcome = await submitRegister(deps, VALID, undefined)

    expect(deps.post).toHaveBeenCalledTimes(1)
    expect(deps.post).toHaveBeenCalledWith('/api/v1/auth/register', {
      name: 'Maria da Silva',
      email: 'maria@example.com',
      password: 'Zq9xKm2p'
    })
    expect(Object.keys(deps.post.mock.calls[0][1] as object).sort()).toEqual(['email', 'name', 'password'])
    expect(deps.onLogin).toHaveBeenCalledWith('tok.en.value', user)
    expect(outcome).toEqual({ status: 'success', user, redirectTo: '/perfil' })
  })

  it('o nome vai normalizado, o email sem espaços nas pontas e a senha exatamente como digitada', async () => {
    const deps = makeDeps()
    await submitRegister(deps, { name: '  Joa\u0303o   da  Silva ', email: '  Maria@Example.COM ', password: ' Zq9 xKm2p ' }, undefined)
    expect(deps.post).toHaveBeenCalledWith('/api/v1/auth/register', {
      name: 'João da Silva',
      email: 'Maria@Example.COM',
      password: ' Zq9 xKm2p '
    })
  })

  it('usa o redirect seguro e ignora o perigoso', async () => {
    expect(((await submitRegister(makeDeps(), VALID, '/calculadora-de-imc?a=1')) as { redirectTo: string }).redirectTo).toBe('/calculadora-de-imc?a=1')
    for (const evil of ['//site-falso.com', 'https://site-falso.com', '/\\site-falso.com', '/login', '/registro', ['/x', '/y'], undefined]) {
      expect(((await submitRegister(makeDeps(), VALID, evil)) as { redirectTo: string }).redirectTo).toBe('/perfil')
    }
  })

  it('email já cadastrado (409): devolve o erro do campo e NÃO guarda sessão', async () => {
    const deps = makeDeps(() => Promise.reject(new ApiError('conflict', 'Email já cadastrado', { status: 409 })))
    const outcome = await submitRegister(deps, VALID, undefined)
    expect(outcome.status).toBe('failed')
    expect(deps.onLogin).not.toHaveBeenCalled()
    if (outcome.status === 'failed') {
      expect(outcome.failure.emailTaken).toBe(true)
      expect(outcome.failure.fields.email).toBe(EMAIL_TAKEN_MESSAGE)
    }
  })

  it('erro que não é da API não derruba a página (não lança) e não guarda sessão', async () => {
    const deps = makeDeps(() => Promise.reject(new TypeError('Failed to fetch')))
    const outcome = await submitRegister(deps, VALID, undefined)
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
    await submitRegister(deps, VALID, undefined)
    expect(order).toEqual(['post', 'login'])
  })
})