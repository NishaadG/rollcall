import { MONEY_DECIMALS } from '../chain/network'

const UNIT = 10n ** BigInt(MONEY_DECIMALS)

/** `$1,234.50`, or `$20` when there are no cents. */
export function dollars(amount: bigint): string {
  const sign = amount < 0n ? '-' : ''
  const cents = ((amount < 0n ? -amount : amount) * 100n) / UNIT
  const whole = (cents / 100n).toLocaleString('en-US')
  const rest = cents % 100n
  return `${sign}$${whole}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`
}

/** Reads what someone typed, such as `20` or `12.50`. Undefined when it is not an amount of money. */
export function parseDollars(text: string): bigint | undefined {
  const match = /^\$?\s*(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.replaceAll(',', '').trim())
  if (!match) return undefined
  return (BigInt(match[1]!) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))) * (UNIT / 100n)
}

const UNITS = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
  ['second', 1],
] as const

/** `2 days`, `1 hour 30 minutes`, `45 seconds`: at most two units, rounded down. */
export function duration(seconds: number): string {
  let left = Math.max(0, Math.floor(seconds))
  const parts: string[] = []
  for (const [name, size] of UNITS) {
    const n = Math.floor(left / size)
    if (n > 0 && parts.length < 2) parts.push(count(n, name))
    left -= n * size
    if (parts.length === 2) break
  }
  return parts.join(' ') || '0 seconds'
}

/** A countdown for something the network has to confirm. It can only be a block behind once the time is up. */
export const countdown = (seconds: number): string => (seconds > 0 ? `in ${duration(seconds)}` : 'in a moment')

export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** `GC2U…VVJP` */
export const short = (address: string): string => `${address.slice(0, 4)}…${address.slice(-4)}`
