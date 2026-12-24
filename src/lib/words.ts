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

/**
 * Reads what someone typed, such as `20`, `12.50` or `1,250`. Undefined when it is not clearly an amount of money. Many
 * people write 12,50 for twelve and a half, so a comma only counts where it separates thousands.
 */
export function parseDollars(text: string): bigint | undefined {
  const match = /^\$?\s*(\d{1,3}(?:,\d{3}){1,2}|\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim())
  if (!match) return undefined
  return (BigInt(match[1]!.replaceAll(',', '')) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'))) * (UNIT / 100n)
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

/** `3`, `3 and 4` or `3, 4 and 5` */
export const listed = (items: (string | number)[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

/** `5 January 2027`, on this device's calendar. */
export const date = (seconds: number): string =>
  new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
