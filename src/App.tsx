import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Card, League, Moveset, Pokedex, Pvp, PvpLeague, Raid, RaidBase } from './types'
import {
  bestPvpLeague,
  isViable,
  maxAttackVerdict,
  pvpVerdict,
  raidVerdict,
  type Grade,
  type Verdict,
} from './grades'
import { applyTheme, resolveInitialTheme, THEME_STORAGE_KEY, type Theme } from './theme'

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

function activeRaid(raid: Raid | null, partyPower: boolean): RaidBase | null {
  if (!raid) return null
  return partyPower ? raid.party2 : raid
}

function PartyToggle({
  partyPower,
  setPartyPower,
}: {
  partyPower: boolean
  setPartyPower: (value: boolean) => void
}) {
  return (
    <label className="party-toggle" title="Raid grades use Party Power with 2 players when on">
      <input
        type="checkbox"
        checked={partyPower}
        onChange={(event) => setPartyPower(event.target.checked)}
      />
      <span className="switch" aria-hidden="true" />
      <span>Party Power (2 players)</span>
    </label>
  )
}

function ThemeToggle({ theme, setTheme }: { theme: Theme; setTheme: (value: Theme) => void }) {
  const next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
      <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  )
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
  raid: RaidBase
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

function ListGrades({ card, partyPower }: { card: Card; partyPower: boolean }) {
  const raid = activeRaid(card.raid, partyPower)
  const raidV = raid ? raidVerdict(raid.rank, raid.total) : null
  const bestPvp = bestPvpLeague(card.pvp)
  return (
    <div className="list-grades">
      {raidV ? (
        <span className="list-grade" title={raidV.label}>
          <GradeBadge grade={raidV} size="small" /> Raid
        </span>
      ) : null}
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

function Detail({
  card,
  data,
  partyPower,
  setPartyPower,
  theme,
  setTheme,
}: {
  card: Card
  data: Pokedex
  partyPower: boolean
  setPartyPower: (value: boolean) => void
  theme: Theme
  setTheme: (value: Theme) => void
}) {
  const cardRaid = activeRaid(card.raid, partyPower)
  const raid = cardRaid ? raidVerdict(cardRaid.rank, cardRaid.total) : null
  const shadowRaid = activeRaid(card.shadow?.raid ?? null, partyPower)
  const shadowRaidVerdict = shadowRaid ? raidVerdict(shadowRaid.rank, shadowRaid.total) : null
  const shadowPvpBest = bestPvpLeague(card.shadow?.pvp ?? null)
  const shadowRaidViable = Boolean(shadowRaidVerdict && isViable(shadowRaidVerdict))
  const shadowPvpViable = Boolean(shadowPvpBest && isViable(shadowPvpBest.verdict))
  const showShadowSummary = card.shadow?.available && (shadowRaidViable || shadowPvpViable)

  const megas = card.mega.map((mega) => {
    const raid = activeRaid(mega.raid, partyPower)
    return { mega, raid, verdict: raid ? raidVerdict(raid.rank, raid.total) : null }
  })
  const viableMegas = megas.filter((item) => item.verdict && isViable(item.verdict))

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
      <div className="detail-topline">
        <a className="back-link" href="#/">
          ← All Pokémon
        </a>
        <div className="top-controls">
          <PartyToggle partyPower={partyPower} setPartyPower={setPartyPower} />
          <ThemeToggle theme={theme} setTheme={setTheme} />
        </div>
      </div>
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
            {raid && cardRaid ? (
              <>
                <VerdictLine verdict={raid} />
                <span className="summary-detail">
                  <MovesetLine moveset={cardRaid.moveset} />
                </span>
              </>
            ) : (
              <span className="muted">No raid rating available</span>
            )}
          </div>
        </div>
        <div className="summary-row">
          <span className="summary-label">PvP</span>
          <div className="summary-value">
            {card.pvp && bestPvp ? (
              <>
                <VerdictLine verdict={bestPvp.verdict} />
                <span className="summary-detail">
                  Best in {leagueMeta(bestPvp.league, data.leagues).label}
                </span>
              </>
            ) : (
              <span className="muted">Not ranked in PvPoke leagues</span>
            )}
          </div>
        </div>
        {showShadowSummary ? (
          <div className="summary-row">
            <span className="summary-label">Shadow</span>
            <div className="summary-value">
              {shadowRaidViable && shadowRaidVerdict ? (
                <span className="summary-combo">
                  <VerdictLine verdict={shadowRaidVerdict} />
                  <span className="summary-detail">Raids</span>
                </span>
              ) : null}
              {shadowPvpViable && shadowPvpBest ? (
                <span className="summary-combo">
                  <VerdictLine verdict={shadowPvpBest.verdict} />
                  <span className="summary-detail">
                    PvP, {leagueMeta(shadowPvpBest.league, data.leagues).label}
                  </span>
                </span>
              ) : null}
            </div>
          </div>
        ) : null}
        {viableMegas.length > 0 ? (
          <div className="summary-row">
            <span className="summary-label">Mega</span>
            <div className="summary-value">
              {viableMegas.map(({ mega, verdict }) =>
                verdict ? (
                  <span key={mega.name} className="summary-combo">
                    <strong>{mega.name}</strong>
                    <GradeBadge grade={verdict} size="small" />
                    <span>{verdict.label}</span>
                    {mega.announced ? <span className="muted">(announced)</span> : null}
                  </span>
                ) : null,
              )}
            </div>
          </div>
        ) : null}
        {maxSummary ? (
          <div className="summary-row">
            <span className="summary-label">Max</span>
            <div className="summary-value">
              <span>{maxSummary}</span>
            </div>
          </div>
        ) : null}
      </section>

      {card.evolutions.length > 0 ? (
        <div className="other-forms">
          <span>Evolutions</span>
          <div className="chip-row">
            {card.evolutions.map((form) => (
              <a key={form.key} className="form-chip" href={`#/pokemon/${encodeURIComponent(form.key)}`}>
                {form.displayName}
              </a>
            ))}
          </div>
        </div>
      ) : null}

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

      <Section
        title="Raids"
        subtitle={
          partyPower
            ? 'Verdict from overall attacker ranking at level 40 with Party Power (2 players)'
            : 'Verdict from overall attacker ranking at level 40 solo'
        }
      >
        {cardRaid ? (
          <RaidVerdict raid={cardRaid} />
        ) : (
          <p className="muted">No raid rating available for this Pokémon.</p>
        )}
        {card.shadow?.available && shadowRaid ? (
          <div className="sub-block">
            <RaidVerdict raid={shadowRaid} shadow />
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
        {megas.length === 0 ? (
          <p className="muted">No Mega Evolution data for this Pokémon.</p>
        ) : (
          <div className="mega-list">
            {megas.map(({ mega, raid: megaRaid, verdict }) => (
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
                {megaRaid && verdict ? (
                  <div className="raid-verdict">
                    <div className="raid-verdict-main">
                      <GradeBadge grade={verdict} size="big" />
                      <div>
                        <strong>{mega.announced ? `Projected: ${verdict.label}` : verdict.label}</strong>
                        <p>
                          Rank #{megaRaid.rank} of {megaRaid.total} attackers
                        </p>
                      </div>
                    </div>
                    <div className="raid-moveset">
                      <span>Best moveset</span>
                      <strong>
                        <MovesetLine moveset={megaRaid.moveset} />
                      </strong>
                    </div>
                  </div>
                ) : null}
              </article>
            ))}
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
      <Footer generatedAt={data.generatedAt} />
    </main>
  )
}

function Footer({ generatedAt }: { generatedAt: string }) {
  return (
    <footer className="footer">
      <span>Pokéroles v{__APP_VERSION__} | Data updated {generatedAt}</span>
      <span>Sources: PokeMiners via DialgaDex resources, PvPoke, Pokémon GO Hub</span>
    </footer>
  )
}

function ListView({
  data,
  query,
  setQuery,
  partyPower,
  setPartyPower,
  theme,
  setTheme,
}: {
  data: Pokedex
  query: string
  setQuery: (value: string) => void
  partyPower: boolean
  setPartyPower: (value: boolean) => void
  theme: Theme
  setTheme: (value: Theme) => void
}) {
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
        <div className="top-controls">
          <PartyToggle partyPower={partyPower} setPartyPower={setPartyPower} />
          <ThemeToggle theme={theme} setTheme={setTheme} />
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
              <ListGrades card={card} partyPower={partyPower} />
              <CardBadges card={card} />
            </div>
          </a>
        ))}
      </div>
      {filtered.length === 0 ? <p className="empty">No Pokémon match “{query}”.</p> : null}
      <Footer generatedAt={data.generatedAt} />
    </main>
  )
}

export default function App() {
  const [data, setData] = useState<Pokedex | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [partyPower, setPartyPower] = useState(
    () => localStorage.getItem('pokeroles-party-power') !== 'off',
  )
  const [theme, setTheme] = useState<Theme>(() => resolveInitialTheme())
  const [activeKey, setActiveKey] = useState<string | null>(() => routeKey())

  useEffect(() => {
    localStorage.setItem('pokeroles-party-power', partyPower ? 'on' : 'off')
  }, [partyPower])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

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
    return (
      <Detail
        card={activeCard}
        data={data}
        partyPower={partyPower}
        setPartyPower={setPartyPower}
        theme={theme}
        setTheme={setTheme}
      />
    )
  }
  return (
    <ListView
      data={data}
      query={query}
      setQuery={setQuery}
      partyPower={partyPower}
      setPartyPower={setPartyPower}
      theme={theme}
      setTheme={setTheme}
    />
  )
}
