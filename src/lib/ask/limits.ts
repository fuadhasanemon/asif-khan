import "server-only"
import { createHmac, randomBytes } from "node:crypto"
import { isIPv6 } from "node:net"

import { addSpend, spentThisMonth } from "./db"

/* ── Limits per visitor ────────────────────────────────────────────────── */

/** Questions that go to the AI. */
export const DAILY_QUESTIONS = 15
/** Everything a visitor may send in a day: all messages, ready answers included, and all forms. */
const DAILY = { question: DAILY_QUESTIONS, message: 80, request: 5 }
/** Counted from the first question, and short of a day so every hash is gone within 24 hours. */
const WINDOW = 23.5 * 3600_000
const SWEEP = 10 * 60_000

/**
 * Kept in memory only, under a key that also exists only in memory: nothing
 * about a visitor's address reaches the disk or a backup. A restart starts the
 * count again; the monthly cap still holds then.
 */
type Visitors = { key: Buffer; seen: Map<string, { since: number; n: number }>; timer: NodeJS.Timeout }
const shared = globalThis as typeof globalThis & { askVisitors?: Visitors; askPending?: number }

function visitors(): Visitors {
  if (!shared.askVisitors) {
    const seen: Visitors["seen"] = new Map()
    const timer = setInterval(() => forgetVisitors(), SWEEP)
    timer.unref()
    shared.askVisitors = { key: randomBytes(32), seen, timer }
  }
  return shared.askVisitors
}

export function forgetVisitors(now = Date.now()) {
  const { seen } = visitors()
  for (const [hash, v] of seen) if (now - v.since >= WINDOW) seen.delete(hash)
  return seen.size
}

/** An IPv6 visitor holds a whole /64 of addresses, so those count as one. */
function network(ip: string): string {
  if (!isIPv6(ip) || ip.includes(".")) return ip
  const [head = "", tail] = ip.split("::")
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const all = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right]
  return all.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")
}

/** Takes one of today's questions, messages or forms. Returns null when none is left, else a way to give it back. */
export function take(what: keyof typeof DAILY, ip: string, now = Date.now()): (() => void) | null {
  forgetVisitors(now)
  const { key, seen } = visitors()
  const hash = createHmac("sha256", key).update(`${what} ${network(ip)}`).digest("base64url")
  const v = seen.get(hash) ?? { since: now, n: 0 }
  if (v.n >= DAILY[what]) return null
  v.n++
  seen.set(hash, v)
  return () => void v.n--
}

/* ── Money ─────────────────────────────────────────────────────────────── */

export type TokenUsage = {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number | null
  cache_read_input_tokens?: number | null
}

/** US dollars per million tokens: new input, five-minute cache write, cache read, output. */
const PRICES: Record<string, [number, number, number, number]> = {
  "claude-haiku-5-5": [0.1, 0.125, 0.01, 0.5],
  "claude-sonnet-5-6": [2, 2.5, 0.1, 10],
  "claude-opus-5-6": [4, 5, 0.2, 20],
}
/** For a model not listed: high enough that the cap errs on the safe side. */
const UNKNOWN: [number, number, number, number] = [10, 12.5, 1, 50]

export function costOf(model: string, u: TokenUsage): number {
  const [input, write, read, output] = PRICES[model] ?? UNKNOWN
  return (u.input_tokens * input + (u.cache_creation_input_tokens ?? 0) * write + (u.cache_read_input_tokens ?? 0) * read + u.output_tokens * output) / 1e6
}

export function monthlyCap(): number {
  const raw = process.env.ASK_MONTHLY_USD
  if (raw === undefined || raw.trim() === "") return 30
  const n = Number(raw)
  // A typo stops the AI instead of removing the limit.
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/**
 * Sets money aside for a question before it is asked, so several at once can't
 * pass the cap together. Returns null when the month's money is used up.
 */
export function reserveSpend(worstCase: number, now = Date.now()): ((actual: number) => void) | null {
  const pending = shared.askPending ?? 0
  if (spentThisMonth(now) + pending + worstCase > monthlyCap()) return null
  shared.askPending = pending + worstCase
  let settled = false
  return (actual) => {
    if (settled) return
    settled = true
    shared.askPending = Math.max(0, (shared.askPending ?? 0) - worstCase)
    if (actual > 0) addSpend(actual, now)
  }
}
