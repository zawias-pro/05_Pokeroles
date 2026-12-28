export type GradeLetter = 'S' | 'A' | 'B' | 'C' | 'D'

export type Grade = {
  letter: GradeLetter
  tone: 's' | 'a' | 'b' | 'c' | 'd'
}

export type Verdict = Grade & {
  label: string
}

export type LeagueId = 'great' | 'ultra' | 'master'

export type PvpLike = Partial<Record<LeagueId, { rank: number | null; total: number }>>

function gradeFromRatio(ratio: number): Grade {
  if (ratio <= 0.01) return { letter: 'S', tone: 's' }
  if (ratio <= 0.05) return { letter: 'A', tone: 'a' }
  if (ratio <= 0.15) return { letter: 'B', tone: 'b' }
  if (ratio <= 0.35) return { letter: 'C', tone: 'c' }
  return { letter: 'D', tone: 'd' }
}

export function gradeForRank(rank: number, total: number): Grade {
  return gradeFromRatio(rank / Math.max(total, 1))
}

const RAID_LABELS: Record<GradeLetter, string> = {
  S: 'Top-tier raid attacker',
  A: 'Strong raid attacker',
  B: 'Good raid attacker',
  C: 'Niche raid pick',
  D: 'Not a raid pick',
}

const RAID_TYPE_PREFIX: Record<GradeLetter, string> = {
  S: 'Top-tier',
  A: 'Strong',
  B: 'Good',
  C: 'Niche',
  D: '',
}

function raidLabel(letter: GradeLetter, attackType?: string): string {
  if (!attackType) return RAID_LABELS[letter]
  if (letter === 'D') return `Not a raid pick for ${attackType}`
  return `${RAID_TYPE_PREFIX[letter]} ${attackType} attacker`
}

const PVP_LABELS: Record<GradeLetter, string> = {
  S: 'Top meta',
  A: 'Strong meta',
  B: 'Viable',
  C: 'Niche',
  D: 'Off-meta',
}

const RAID_TIER_LETTERS: Record<string, GradeLetter> = {
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  F: 'D',
}

export function raidTierVerdict(tier: string, attackType?: string): Verdict {
  const normalized = tier.toUpperCase()
  const letter =
    /^S+$/.test(normalized) || normalized === 'S+' || normalized === 'MRAY'
      ? 'S'
      : RAID_TIER_LETTERS[normalized]
  if (!letter) throw new Error(`Unknown raid tier: ${tier}`)
  const tone: Grade['tone'] =
    letter === 'S' ? 's' : letter === 'A' ? 'a' : letter === 'B' ? 'b' : letter === 'C' ? 'c' : 'd'
  return { letter, tone, label: raidLabel(letter, attackType) }
}

export function pvpVerdict(rank: number, total: number): Verdict {
  const grade = gradeForRank(rank, total)
  return { ...grade, label: PVP_LABELS[grade.letter] }
}

const MAX_ATTACK_LABELS: Record<'top' | 'strong' | 'useful' | 'situational' | 'weak', string> = {
  top: 'Top Max attacker',
  strong: 'Strong Max attacker',
  useful: 'Useful Max attacker',
  situational: 'Situational Max attacker',
  weak: 'Weak Max attacker',
}

export function maxAttackVerdict(rank: number, tier?: string): Verdict {
  const hubTier = tier?.toUpperCase().replace(/[^A-Z]/g, '')
  const hubLetter: GradeLetter | null =
    hubTier === 'SS' || hubTier === 'S'
      ? 'S'
      : hubTier === 'A' || hubTier === 'B' || hubTier === 'C' || hubTier === 'D'
        ? (hubTier as GradeLetter)
        : null
  const letter: GradeLetter =
    hubLetter ??
    (rank <= 2 ? 'S' : rank <= 4 ? 'A' : rank <= 7 ? 'B' : rank <= 10 ? 'C' : 'D')
  const tone: Grade['tone'] =
    letter === 'S' ? 's' : letter === 'A' ? 'a' : letter === 'B' ? 'b' : letter === 'C' ? 'c' : 'd'
  const key =
    letter === 'S'
      ? 'top'
      : letter === 'A'
        ? 'strong'
        : letter === 'B'
          ? 'useful'
          : letter === 'C'
            ? 'situational'
            : 'weak'
  return { letter, tone, label: MAX_ATTACK_LABELS[key] }
}

export function isViable(grade: Grade): boolean {
  return grade.letter === 'S' || grade.letter === 'A' || grade.letter === 'B'
}

export function bestPvpLeague(
  pvp: PvpLike | null,
): { league: LeagueId; ratio: number; verdict: Verdict } | null {
  if (!pvp) return null
  const leagues: LeagueId[] = ['great', 'ultra', 'master']
  let best: { league: LeagueId; ratio: number; verdict: Verdict } | null = null
  for (const league of leagues) {
    const entry = pvp[league]
    if (!entry?.rank) continue
    const ratio = entry.rank / Math.max(entry.total, 1)
    if (!best || ratio < best.ratio) {
      best = { league, ratio, verdict: pvpVerdict(entry.rank, entry.total) }
    }
  }
  return best
}
