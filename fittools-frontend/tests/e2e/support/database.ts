import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import {
  BACKEND_DIR,
  E2E_EMAIL_DOMAIN,
  E2E_EMAIL_PREFIX,
  PROFILE_FORM_USERS,
  PROFILE_USER,
  PROFILE_USER_MINOR,
  SEED_USER,
  assertIsTestDatabase,
  getTestDatabaseUrl
} from './test-env'

// Preparo e limpeza do banco de TESTE (`fittools_test`) para os testes E2E. Usa as ferramentas do
// proprio backend (Prisma CLI, Prisma Client e bcrypt, de ../fittools-backend/node_modules), entao o
// frontend nao ganha dependencia nova. Nunca toca no banco de desenvolvimento: toda funcao confere
// que o nome do banco contem "test".

function run(args: string[], env: Record<string, string>, input?: string): void {
  try {
    execFileSync(process.execPath, args, {
      cwd: BACKEND_DIR,
      env: { ...process.env, ...env },
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 120_000
    })
  } catch (error) {
    const output = error as { stdout?: Buffer; stderr?: Buffer }
    const details = `${output.stdout ?? ''}${output.stderr ?? ''}`.trim()
    throw new Error(
      'Falha ao preparar o banco de teste. O PostgreSQL do Docker esta no ar ' +
        `(docker compose -f docker-compose.dev.yml up -d) e o banco fittools_test existe?\n${details}`
    )
  }
}

const prismaCli = () => join(BACKEND_DIR, 'node_modules', 'prisma', 'build', 'index.js')

/** Aplica as migrations (as mesmas do deploy) no banco de teste. Idempotente. */
export function migrateTestDatabase(): void {
  const url = getTestDatabaseUrl()
  run([prismaCli(), 'migrate', 'deploy'], { DATABASE_URL: url })
}

/** Apaga SOMENTE os usuarios criados pelos testes (email `e2e-...@exemplo.com`). O perfil de saude vai junto (cascade). */
export function deleteE2eUsers(): void {
  const url = getTestDatabaseUrl()
  assertIsTestDatabase(url)
  const sql = `DELETE FROM users WHERE email LIKE '${E2E_EMAIL_PREFIX}%${E2E_EMAIL_DOMAIN}';`
  run([prismaCli(), 'db', 'execute', '--stdin', '--schema', join(BACKEND_DIR, 'prisma', 'schema.prisma')], { DATABASE_URL: url }, sql)
}

// Script rodado dentro da pasta do backend (la existem @prisma/client e bcrypt). Os dados chegam por
// variaveis de ambiente, nunca interpolados no texto do script.
const SEED_SCRIPT = `
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcrypt')
const prisma = new PrismaClient()
async function main() {
  const passwordHash = await bcrypt.hash(process.env.E2E_SEED_PASSWORD, 12)
  await prisma.user.upsert({
    where: { email: process.env.E2E_SEED_EMAIL },
    update: { name: process.env.E2E_SEED_NAME, password_hash: passwordHash },
    create: { email: process.env.E2E_SEED_EMAIL, name: process.env.E2E_SEED_NAME, password_hash: passwordHash }
  })
}
main().finally(() => prisma.$disconnect())
`

/**
 * Cria direto no banco a conta usada pelos testes de login e de email duplicado. Fazer isso pelo
 * `POST /register` gastaria uma das 3 tentativas de cadastro por hora do rate limit.
 */
export function seedTestUser(): void {
  const url = getTestDatabaseUrl()
  assertIsTestDatabase(url)
  run(['-e', SEED_SCRIPT], {
    DATABASE_URL: url,
    E2E_SEED_EMAIL: SEED_USER.email,
    E2E_SEED_NAME: SEED_USER.name,
    E2E_SEED_PASSWORD: SEED_USER.password
  })
}

// Usuarios com perfil de saude (Task 10.3). Recebe a lista em JSON por variavel de ambiente.
const SEED_PROFILES_SCRIPT = `
const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcrypt')
const prisma = new PrismaClient()
async function main() {
  const users = JSON.parse(process.env.E2E_PROFILE_USERS)
  // Ninguem entra com esta senha: o teste usa um token assinado (support/session.ts)
  const passwordHash = await bcrypt.hash(require('crypto').randomBytes(24).toString('hex'), 4)
  for (const u of users) {
    await prisma.user.create({
      // profile null = conta sem perfil de saude
      data: {
        id: u.id, email: u.email, name: u.name, password_hash: passwordHash,
        ...(u.profile ? { health_profile: { create: u.profile } } : {})
      }
    })
  }
}
main().finally(() => prisma.$disconnect())
`

/**
 * Cria direto no banco os usuarios com perfil de saude usados pelos testes de pre-preenchimento.
 * Rode depois de `deleteE2eUsers` (o `create` falha se o email ja existe).
 */
export function seedProfileUsers(): void {
  const url = getTestDatabaseUrl()
  assertIsTestDatabase(url)
  run(['-e', SEED_PROFILES_SCRIPT], {
    DATABASE_URL: url,
    E2E_PROFILE_USERS: JSON.stringify([PROFILE_USER, PROFILE_USER_MINOR, ...Object.values(PROFILE_FORM_USERS)])
  })
}
