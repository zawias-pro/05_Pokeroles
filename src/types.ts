export type StatBlock = {
  baseStamina: number
  baseAttack: number
  baseDefense: number
}

export type Moveset = {
  fast: string
  charged: string
  eliteFast?: boolean
  eliteCharged?: boolean
}

export type RaidBase = {
  tier: string
  types: string[]
  moveset: Moveset
}

export type Raid = RaidBase & {
  party2: RaidBase
}

export type PvpMoveset = {
  fast: string
  charged: string[]
}

export type PvpLeague = {
  rank: number | null
  total: number
  rating: number | null
  score: number | null
  bestRank: number | null
  bestMonth: string | null
  trend?: string
  moveset: PvpMoveset | null
}

export type Pvp = Partial<Record<'great' | 'ultra' | 'master', PvpLeague>>

export type Shadow = {
  available: boolean
  raid: Raid | null
  pvp: Pvp | null
}

export type Mega = {
  name: string
  types: string[]
  stats: StatBlock
  released: boolean
  announced: boolean
  raid: Raid | null
}

export type MaxAttack = {
  type: string
  rank: number
  tier: string
  damage: number
  fastMove: string
  maxMove: string
}

export type MaxTank = {
  attackType: string
  hpLost: number
  fastMove: string
  maxHp: number
  score: number
}

export type MaxBattle = {
  dynamax: boolean
  gigantamax: boolean
  attack: MaxAttack[]
  tank: MaxTank[]
  hubUrl: string | null
}

export type OtherForm = {
  key: string
  displayName: string
  formLabel: string
}

export type Card = {
  key: string
  dex: number
  name: string
  displayName: string
  form: string
  formLabel: string
  types: string[]
  stats: StatBlock
  raid: Raid | null
  pvp: Pvp | null
  shadow: Shadow | null
  mega: Mega[]
  max: MaxBattle | null
  otherForms: OtherForm[]
  evolutions: OtherForm[]
  evolvesFromKey: string | null
  evolvesToKeys: string[]
}

export type League = {
  id: 'great' | 'ultra' | 'master'
  label: string
  cp: number
  total: number
}

export type Pokedex = {
  generatedAt: string
  historyMonths: string[]
  leagues: League[]
  cards: Card[]
  credits: Record<string, string>
}
