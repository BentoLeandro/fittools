import { deleteE2eUsers } from './support/database'

/** Depois da suite: remove os usuarios `e2e-...@exemplo.com` do banco de teste. */
export default function globalTeardown() {
  deleteE2eUsers()
}
