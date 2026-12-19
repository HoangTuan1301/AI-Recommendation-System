/**
 * Accounts live in this browser's localStorage (no server-side accounts).
 * Passwords are never stored: only a salted SHA-256 hash, so a sign-in can be checked.
 */
import { useSyncExternalStore } from 'react'

export interface Account {
  email: string
  name: string
  salt: string
  hash: string
  movies: number[]       // movies picked at sign-up (MovieLens ids)
  artists: string[]      // artists picked at sign-up
  likedMovies: number[]  // movies liked later with the Like button
  likedSongs: number[]   // songs liked later
}

const ACCOUNTS = 'foryou:accounts'
const SESSION = 'foryou:session'

function read<T>(key: string, fallback: T): T {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback } catch { return fallback }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* storage blocked */ }
}

let listeners: (() => void)[] = []
let snapshot: Account | null = current()

function current(): Account | null {
  const email = read<string | null>(SESSION, null)
  if (!email) return null
  return read<Record<string, Account>>(ACCOUNTS, {})[email] ?? null
}
function emit() { snapshot = current(); listeners.forEach((l) => l()) }

export function useAccount(): Account | null {
  return useSyncExternalStore(
    (l) => { listeners.push(l); return () => { listeners = listeners.filter((x) => x !== l) } },
    () => snapshot,
  )
}

async function hash(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(salt + ':' + password)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const normEmail = (e: string) => e.trim().toLowerCase()
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim())
export const hasAccount = (email: string) => normEmail(email) in read<Record<string, Account>>(ACCOUNTS, {})

export async function register(name: string, email: string, password: string): Promise<boolean> {
  const all = read<Record<string, Account>>(ACCOUNTS, {})
  const key = normEmail(email)
  if (all[key]) return false
  const salt = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16)).join('')
  all[key] = { email: key, name: name.trim(), salt, hash: await hash(password, salt),
    movies: [], artists: [], likedMovies: [], likedSongs: [] }
  write(ACCOUNTS, all)
  write(SESSION, key)
  emit()
  return true
}

export async function signIn(email: string, password: string): Promise<boolean> {
  const acc = read<Record<string, Account>>(ACCOUNTS, {})[normEmail(email)]
  if (!acc || acc.hash !== (await hash(password, acc.salt))) return false
  write(SESSION, acc.email)
  emit()
  return true
}

export function signOut() {
  try { localStorage.removeItem(SESSION) } catch { /* ignore */ }
  emit()
}

export function update(patch: Partial<Account>) {
  const all = read<Record<string, Account>>(ACCOUNTS, {})
  const me = snapshot && all[snapshot.email]
  if (!me) return
  all[me.email] = { ...me, ...patch }
  write(ACCOUNTS, all)
  emit()
}

export function toggle(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
}
