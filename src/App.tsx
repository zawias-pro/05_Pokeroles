import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Card, League, Moveset, Pokedex, Pvp, PvpLeague, Raid } from './types'
import {
  bestPvpLeague,
  maxAttackVerdict,
  pvpVerdict,
  raidVerdict,
  type Grade,
  type Verdict,
} from './grades'

const TYPE_CLASS: Record<string, string> = {
  Normal: 'normal',
  Fire: 'fire',
  Water: 'water',
  Electric: 'electric',
  Grass: 'grass',
  Ice: 'ice',
  Fighting: 'fighting',
  Poison: 'poison',
  Ground: 'ground',
  Flying: 'flying',
  Psychic: 'psychic',
  Bug: 'bug',
  Rock: 'rock',
  Ghost: 'ghost',
  Dragon: 'dragon',
  Dark: 'dark',
  Steel: 'steel',
  Fairy: 'fairy',
}

const LEAGUE_KEYS = ['great', 'ultra', 'master'] as const

const LEAGUE_FALLBACK: Record<'great' | 'ultra' | 'master', { label: string; cp: string }> = {
  great: { label: 'Great League', cp: '1500 CP' },
  ultra: { label: 'Ultra League', cp: '2500 CP' },
  master: { label: 'Master League', cp: 'No CP limit' },
}

function routeKey(): string | null {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (!hash.startsWith('pokemon/')) return null
  return decodeURIComponent(hash.slice('pokemon/'.length))
}

function formatMonth(month: string | null): string {
  if (!month) return ''
  const [year, monthNumber] = month.split('-')
  const date = new Date(Number(year), Number(monthNumber) - 1, 1)
  return date.toLocaleString('en-US', { month: 'short', year: 'numeric' })
}

function leagueMeta(id: 'great' | 'ultra' | 'master', leagues: League[]) {
  const league = leagues.find((item) => item.id === id)
  if (league) {
    return {
      label: league.label,
      cp: league.cp === 10000 ? 'No CP limit' : `${league.cp} CP`,
    }
  }
  return LEAGUE_FALLBACK[id]
}

function TypeBadge({ type }: { type: string }) {
  return <span className={`type-badge type-${TYPE_CLASS[type] ?? 'unknown'}`}>{type}</span>
}

function GradeBadge({ grade, size = 'normal' }: { grade: Grade; size?: 'small' | 'normal' | 'big' }) {
  return (
    <span className={`grade grade-${grade.tone} grade-${size}`} aria-label={`Grade ${grade.letter}`}>
      {grade.letter}
    </span>
  )
}

function VerdictLine({ verdict, showBadge = true }: { verdict: Verdict; showBadge?: boolean }) {
  return (
    <span className="verdict-line">
      {showBadge ? <GradeBadge grade={verdict} /> : null}
      <span>{verdict.label}</span>
    </span>
  )
}

function MovesetLine({ moveset }: { moveset: Moveset }) {
  return (
    <span className="moveset">
      {moveset.fast}
      {moveset.eliteFast ? <em className="elite-tag">Elite</em> : null}
      <span className="slash">/</span>
      {moveset.charged}
      {moveset.eliteCharged ? <em className="elite-tag">Elite</em> : null}
    </span>
  )
}

function RaidVerdict({
  raid,
  shadow = false,
}: {
  raid: Raid
  shadow?: boolean
}) {
  const verdict = raidVerdict(raid.rank, raid.total)
  return (
    <div className="raid-verdict">
      <div className="raid-verdict-main">
        <GradeBadge grade={verdict} size="big" />
        <div>
          <strong>{shadow ? `Shadow: ${verdict.label}` : verdict.label}</strong>
          <p>
            Rank #{raid.rank} of {raid.total} attackers overall
          </p>
        </div>
      </div>
      <div className="raid-moveset">
        <span>Best moveset</span>
        <strong>
          <MovesetLine moveset={raid.moveset} />
        </strong>
      </div>
    </div>
  )
}

function PvpLeagueRows({ pvp, leagues }: { pvp: Pvp; leagues: League[] }) {
  return (
    <div className="pvp-rows">
      {LEAGUE_KEYS.map((key) => {
        const meta = leagueMeta(key, leagues)
        const entry: PvpLeague | undefined = pvp[key]
        if (!entry?.rank) {
          return (
            <div key={key} className="pvp-row is-empty">
              <div className="pvp-row-head">
                <strong>{meta.label}</strong>
                <span className="muted">Not ranked in this league</span>
              </div>
            </div>
          )
        }
        const verdict = pvpVerdict(entry.rank, entry.total)
        return (
          <div key={key} className="pvp-row">
            <div className="pvp-row-head">
              <div>
                <strong>{meta.label}</strong>
                <span className="pvp-cp">{meta.cp}</span>
              </div>
              <VerdictLine verdict={verdict} />
              <span className="pvp-rank">
                #{entry.rank} of {entry.total}
              </span>
            </div>
            <div className="pvp-row-body">
              {entry.moveset ? (
                <span className="moveset">
                  {entry.moveset.fast}
                  <span className="slash">/</span>
                  {entry.moveset.charged.join(' / ')}
                </span>
              ) : null}
              {entry.bestRank ? (
                <span className="pvp-peak">
                  Peak: #{entry.bestRank} ({formatMonth(entry.bestMonth)})
                </span>
              ) : null}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: ReactNode
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {children}
    </section>
  )
}

function CardBadges({ card }: { card: Card }) {
  return (
    <div className="badges">
      {card.mega.length > 0 ? <span className="pill pill-mega">Mega</span> : null}
      {card.shadow?.available ? <span className="pill pill-shadow">Shadow</span> : null}
      {card.max?.dynamax ? <span className="pill pill-dmax">Dynamax</span> : null}
      {card.max?.gigantamax ? <span className="pill pill-gmax">Gigantamax</span> : null}
    </div>
  )
}

function ListGrades({ card }: { card: Card }) {
  const raid = raidVerdict(card.raid.rank, card.raid.total)
  const bestPvp = bestPvpLeague(card.pvp)
  return (
    <div className="list-grades">
      <span className="list-grade" title={raid.label}>
        <GradeBadge grade={raid} size="small" /> Raid
      </span>
      {bestPvp ? (
        <span className="list-grade" title={bestPvp.verdict.label}>
          <GradeBadge grade={bestPvp.verdict} size="small" /> PvP
        </span>
      ) : null}
    </div>
  )
}

function maxAttackTypeLabel(verdict: Verdict, type: string): string {
  return `${verdict.label} for ${type}`
}

function Detail({ card, data }: { card: Card; data: Pokedex }) {
  const raid = raidVerdict(card.raid.rank, card.raid.total)
  const bestPvp = bestPvpLeague(card.pvp)
  const maxAttack = [...(card.max?.attack ?? [])].sort(
    (a, b) => a.rank - b.rank || a.type.localeCompare(b.type),
  )
  const topMaxAttack = maxAttack[0]
  const maxSummary = card.max
    ? topMaxAttack
      ? `${maxAttackTypeLabel(maxAttackVerdict(topMaxAttack.rank), topMaxAttack.type)} (#${topMaxAttack.rank})`
      : card.max.dynamax && card.max.gigantamax
        ? 'Dynamax and Gigantamax available, no top-10 ranking'
        : card.max.dynamax
          ? 'Dynamax available, no top-10 ranking'
          : card.max.gigantamax
            ? 'Gigantamax available, no top-10 ranking'
            : ''
    : null

  return (
    <main className="page detail">
      <a className="back-link" href="#/">
        ← All Pokémon
      </a>
      <header className="detail-head">
        <div>
          <span className="dex-number">#{String(card.dex).padStart(3, '0')}</span>
          <h1>{card.displayName}</h1>
          <div className="type-row">
            {card.types.map((type) => (
              <TypeBadge key={type} type={type} />
            ))}
          </div>
        </div>
        <CardBadges card={card} />
      </header>

      <section className="summary-panel" aria-label="At a glance">
        <div className="summary-row">
          <span className="summary-label">Raids</span>
          <div className="summary-value">
            <VerdictLine verdict={raid} />
            <span className="summary-detail">
              <MovesetLine moveset={card.raid.moveset} />
            </span>
          </div>
        </div>
        <div className="summary-row">
          <span className="summary-label">PvP</span>
          <div className="summary-value">
            {card.pvp ? (
              <>
                <VerdictLine verdict={bestPvp ? bestPvp.verdict : { letter: 'D', tone: 'd', label: 'Not ranked' }} />
                <span className="summary-detail">
                  {bestPvp
                    ? `Best in ${leagueMeta(bestPvp.league, data.leagues).label}`
                    : 'Not ranked in PvPoke leagues'}
                </span>
              </>
            ) : (
              <span className="muted">Not ranked in PvPoke leagues</span>
            )}
          </div>
        </div>
        {maxSummary ? (
          <div className="summary-row">
            <span className="summary-label">Max</span>
            <div className="summary-value">
              <span>{maxSummary}</span>
            </div>
          </div>
        ) : null}
      </section>

      {card.otherForms.length > 0 ? (
        <div className="other-forms">
          <span>Other forms</span>
          <div className="chip-row">
            {card.otherForms.map((form) => (
              <a key={form.key} className="form-chip" href={`#/pokemon/${encodeURIComponent(form.key)}`}>
                {form.displayName}
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <Section title="Raids" subtitle="Verdict from overall attacker ranking at level 40, neutral target">
        <RaidVerdict raid={card.raid} />
        {card.shadow?.available && card.shadow.raid ? (
          <div className="sub-block">
            <RaidVerdict raid={card.shadow.raid} shadow />
          </div>
        ) : null}
      </Section>

      <Section
        title="PvP"
        subtitle="Verdict from PvPoke rankings in the three main leagues, with historical peak"
      >
        {card.pvp ? (
          <PvpLeagueRows pvp={card.pvp} leagues={data.leagues} />
        ) : (
          <p className="muted">Not ranked in PvPoke leagues.</p>
        )}
        {card.shadow?.available && card.shadow.pvp ? (
          <div className="sub-block">
            <h3>Shadow</h3>
            <PvpLeagueRows pvp={card.shadow.pvp} leagues={data.leagues} />
          </div>
        ) : null}
      </Section>

      <Section title="Mega Evolutions">
        {card.mega.length === 0 ? (
          <p className="muted">No Mega Evolution data for this Pokémon.</p>
        ) : (
          <div className="mega-list">
            {card.mega.map((mega) => {
              const verdict = mega.raid ? raidVerdict(mega.raid.rank, mega.raid.total) : null
              return (
                <article key={mega.name} className={`sub-card ${mega.announced ? 'is-announced' : ''}`}>
                  <div className="sub-card-head">
                    <h3>{mega.name}</h3>
                    <span className={`pill ${mega.announced ? 'pill-announced' : 'pill-live'}`}>
                      {mega.announced ? 'Announced, not in game' : 'In game'}
                    </span>
                  </div>
                  <div className="type-row">
                    {mega.types.map((type) => (
                      <TypeBadge key={type} type={type} />
                    ))}
                  </div>
                  {mega.raid && verdict ? (
                    <div className="raid-verdict">
                      <div className="raid-verdict-main">
                        <GradeBadge grade={verdict} size="big" />
                        <div>
                          <strong>{mega.announced ? `Projected: ${verdict.label}` : verdict.label}</strong>
                          <p>
                            Rank #{mega.raid.rank} of {mega.raid.total} attackers
                          </p>
                        </div>
                      </div>
                      <div className="raid-moveset">
                        <span>Best moveset</span>
                        <strong>
                          <MovesetLine moveset={mega.raid.moveset} />
                        </strong>
                      </div>
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </Section>

      <Section title="Max Battles" subtitle="Whether it is useful in Dynamax and Gigantamax battles">
        {!card.max ? (
          <p className="muted">Not available in Dynamax or Gigantamax battles.</p>
        ) : (
          <>
            <div className="max-flags">
              {card.max.dynamax ? <span className="flag flag-on">Dynamax available</span> : null}
              {card.max.gigantamax ? <span className="flag flag-on">Gigantamax available</span> : null}
            </div>
            {maxAttack.length > 0 ? (
              <div className="max-block">
                <h3>Max attack</h3>
                <ul className="verdict-list">
                  {maxAttack.map((item) => {
                    const verdict = maxAttackVerdict(item.rank)
                    return (
                      <li key={`${item.type}-${item.rank}-${item.maxMove}`}>
                        <span className="rank-tag">{item.type}</span>
                        <VerdictLine verdict={verdict} />
                        <span className="muted">#{item.rank}</span>
                        <span className="moveset">
                          {item.fastMove} → {item.maxMove}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
            {card.max.tank.length > 0 ? (
              <div className="max-block">
                <h3>Max tank</h3>
                <ul className="verdict-list">
                  {card.max.tank.map((item) => (
                    <li key={`${item.attackType}-${item.score}`}>
                      <span className="rank-tag">vs {item.attackType}</span>
                      <span className="verdict-line">
                        <span>Best tank for this attack type</span>
                      </span>
                      <span className="moveset">{item.fastMove}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {maxAttack.length === 0 && card.max.tank.length === 0 ? (
              <p className="muted">Not in the top Max Battle rankings.</p>
            ) : null}
          </>
        )}
      </Section>
    </main>
  )
}

function ListView({ data, query, setQuery }: { data: Pokedex; query: string; setQuery: (value: string) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const normalized = query.trim().toLowerCase()
  const filtered = useMemo(() => {
    if (!normalized) return data.cards
    const compact = normalized.replace(/[^a-z0-9]/g, '')
    return data.cards.filter((card) => {
      const name = card.displayName.toLowerCase()
      return (
        name.includes(normalized) ||
        name.replace(/[^a-z0-9]/g, '').includes(compact) ||
        card.types.some((type) => type.toLowerCase() === normalized)
      )
    })
  }, [data.cards, normalized])

  return (
    <main className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">Pokémon GO keeper reference</p>
          <h1>Pokéroles</h1>
          <p className="hero-copy">
            Is it worth keeping? Check raid and PvP usefulness, Mega Evolutions and Max Battles.
          </p>
        </div>
      </header>

      <div className="search-wrap">
        <label className="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search Pokémon by name or type"
            aria-label="Search Pokémon"
            autoFocus
          />
        </label>
        <span className="result-count">
          {filtered.length === data.cards.length
            ? `${data.cards.length} Pokémon`
            : `${filtered.length} of ${data.cards.length} Pokémon`}
        </span>
      </div>

      <div className="card-grid">
        {filtered.map((card) => (
          <a key={card.key} className="list-card" href={`#/pokemon/${encodeURIComponent(card.key)}`}>
            <span className="list-dex">#{String(card.dex).padStart(3, '0')}</span>
            <span className="list-main">
              <strong>{card.displayName}</strong>
              <span className="type-row">
                {card.types.map((type) => (
                  <TypeBadge key={type} type={type} />
                ))}
              </span>
            </span>
            <div className="list-side">
              <ListGrades card={card} />
              <CardBadges card={card} />
            </div>
          </a>
        ))}
      </div>
      {filtered.length === 0 ? <p className="empty">No Pokémon match “{query}”.</p> : null}
      <footer className="footer">
        <span>Data updated {data.generatedAt}</span>
        <span>Sources: PokeMiners via DialgaDex resources, PvPoke, Pokémon GO Hub</span>
      </footer>
    </main>
  )
}

export default function App() {
  const [data, setData] = useState<Pokedex | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [activeKey, setActiveKey] = useState<string | null>(() => routeKey())

  useEffect(() => {
    const onHash = () => setActiveKey(routeKey())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/pokedex.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.json() as Promise<Pokedex>
      })
      .then(setData)
      .catch((err: Error) => setError(err.message))
  }, [])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [activeKey])

  const activeCard = useMemo(
    () => (data && activeKey ? data.cards.find((card) => card.key === activeKey) ?? null : null),
    [data, activeKey],
  )

  if (error) {
    return (
      <main className="page state">
        <h1>Could not load data</h1>
        <p>{error}</p>
      </main>
    )
  }
  if (!data) {
    return (
      <main className="page state">
        <p>Loading Pokédex…</p>
      </main>
    )
  }
  if (activeKey) {
    if (!activeCard) {
      return (
        <main className="page state">
          <h1>Pokémon not found</h1>
          <a className="back-link" href="#/">
            ← All Pokémon
          </a>
        </main>
      )
    }
    return <Detail card={activeCard} data={data} />
  }
  return <ListView data={data} query={query} setQuery={setQuery} />
}
