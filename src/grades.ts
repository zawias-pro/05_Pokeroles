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

const PVP_LABELS: Record<GradeLetter, string> = {
  S: 'Top meta',
  A: 'Strong meta',
  B: 'Viable',
  C: 'Niche',
  D: 'Off-meta',
}

export function raidVerdict(rank: number, total: number): Verdict {
  const grade = gradeForRank(rank, total)
  return { ...grade, label: RAID_LABELS[grade.letter] }
}

export function pvpVerdict(rank: number, total: number): Verdict {
  const grade = gradeForRank(rank, total)
  return { ...grade, label: PVP_LABELS[grade.letter] }
}

const MAX_ATTACK_LABELS: Record<GradeLetter, string> = {
  S: 'Top Max attacker',
  A: 'Strong Max attacker',
  B: 'Useful Max attacker',
  C: 'Situational Max attacker',
  D: 'Weak Max attacker',
}

export function maxAttackVerdict(rank: number): Verdict {
  const letter: GradeLetter = rank <= 2 ? 'S' : rank <= 4 ? 'A' : rank <= 7 ? 'B' : rank <= 10 ? 'C' : 'D'
  const tone = letter.toLowerCase() as Grade['tone']
  return { letter, tone, label: MAX_ATTACK_LABELS[letter] }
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
