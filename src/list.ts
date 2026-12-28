import type { Card, Raid, RaidBase } from './types.ts'

export const PAGE_SIZE = 60
export const SEARCH_MIN_LENGTH = 2

export function activeRaid(raid: Raid | null, partyPower: boolean): RaidBase | null {
  if (!raid) return null
  return partyPower ? raid.party2 : raid
}

export function isSearchActive(query: string): boolean {
  return query.trim().length >= SEARCH_MIN_LENGTH
}

export function matchesQuery(card: Card, query: string): boolean {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return true
  const compact = normalized.replace(/[^a-z0-9]/g, '')
  const name = card.displayName.toLowerCase()
  return (
    name.includes(normalized) ||
    name.replace(/[^a-z0-9]/g, '').includes(compact) ||
    card.types.some((type) => type.toLowerCase() === normalized)
  )
}
