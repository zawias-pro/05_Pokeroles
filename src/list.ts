import type { Card, Raid, RaidBase } from './types.ts'
import { bestPvpLeague, isViable, maxAttackVerdict, raidTierVerdict } from './grades.ts'

export type ListFilter = 'top' | 'raid' | 'pvp' | 'dmax' | 'shadow' | 'all'

export const LIST_FILTERS: Array<{ id: ListFilter; label: string }> = [
  { id: 'top', label: 'Top picks' },
  { id: 'raid', label: 'RAID' },
  { id: 'pvp', label: 'PvP' },
  { id: 'dmax', label: 'DMAX' },
  { id: 'shadow', label: 'Shadow' },
  { id: 'all', label: 'All' },
]

export const PAGE_SIZE = 60

export function activeRaid(raid: Raid | null, partyPower: boolean): RaidBase | null {
  if (!raid) return null
  return partyPower ? raid.party2 : raid
}

function gradeScore(letter: string): number {
  if (letter.startsWith('S')) return 0
  if (letter === 'A') return 1
  return 2
}

function minScore(values: Array<number | null>): number | null {
  const present = values.filter((value): value is number => value !== null)
  return present.length > 0 ? Math.min(...present) : null
}

export type CardViability = {
  top: boolean
  raid: boolean
  pvp: boolean
  dmax: boolean
  shadow: boolean
  scores: Record<ListFilter, number | null>
}

export function viableFlags(card: Card, partyPower: boolean): CardViability {
  const raidScores: number[] = []
  const addRaid = (raid: Raid | null) => {
    const active = activeRaid(raid, partyPower)
    if (!active) return
    const verdict = raidTierVerdict(active.tier)
    if (isViable(verdict)) raidScores.push(gradeScore(verdict.letter))
  }
  addRaid(card.raid)
  addRaid(card.shadow?.raid ?? null)
  for (const mega of card.mega) {
    if (!mega.announced) addRaid(mega.raid)
  }

  const pvpScores: number[] = []
  for (const pvp of [card.pvp, card.shadow?.pvp ?? null]) {
    const best = bestPvpLeague(pvp)
    if (best && isViable(best.verdict)) pvpScores.push(gradeScore(best.verdict.letter))
  }

  const dmaxScores: number[] = []
  for (const attack of card.max?.attack ?? []) {
    const verdict = maxAttackVerdict(attack.rank, attack.tier)
    if (isViable(verdict)) dmaxScores.push(gradeScore(verdict.letter))
  }

  const shadowRaid = activeRaid(card.shadow?.raid ?? null, partyPower)
  const shadowRaidVerdict = shadowRaid ? raidTierVerdict(shadowRaid.tier) : null
  const shadowPvp = bestPvpLeague(card.shadow?.pvp ?? null)
  const shadowScores = [
    shadowRaidVerdict && isViable(shadowRaidVerdict)
      ? gradeScore(shadowRaidVerdict.letter)
      : null,
    shadowPvp && isViable(shadowPvp.verdict) ? gradeScore(shadowPvp.verdict.letter) : null,
  ]

  const raid = minScore(raidScores.map((score) => score))
  const pvp = minScore(pvpScores.map((score) => score))
  const dmax = minScore(dmaxScores.map((score) => score))
  const shadow = minScore(shadowScores)
  const top = minScore([raid, pvp, dmax])

  return {
    top: top !== null,
    raid: raid !== null,
    pvp: pvp !== null,
    dmax: dmax !== null,
    shadow: shadow !== null,
    scores: { top, raid, pvp, dmax, shadow, all: null },
  }
}

export function filterCards(
  cards: Card[],
  filter: ListFilter,
  partyPower: boolean,
): Card[] {
  const result: Array<{ card: Card; score: number | null }> = []
  for (const card of cards) {
    const flags = viableFlags(card, partyPower)
    if (filter !== 'all' && !flags[filter]) continue
    result.push({ card, score: flags.scores[filter] })
  }
  if (filter === 'all') return result.map((item) => item.card)
  result.sort(
    (a, b) =>
      (a.score ?? 0) - (b.score ?? 0) ||
      a.card.dex - b.card.dex ||
      a.card.displayName.localeCompare(b.card.displayName),
  )
  return result.map((item) => item.card)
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
