import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Card, League, Moveset, Pokedex, Pvp, Raid, RaidBase } from './types'
import {
  bestPvpLeague,
  isViable,
  maxAttackVerdict,
  raidVerdict,
  type Grade,
  type Verdict,
} from './grades'
import { applyTheme, resolveInitialTheme, THEME_STORAGE_KEY, type Theme } from './theme'

const TYPE_COLORS: Record<string, string> = {
  Normal: '#7d8494',
  Fire: '#e15d2b',
  Water: '#2f78d8',
  Electric: '#d69a00',
  Grass: '#3d9b45',
  Ice: '#2d9bc0',
  Fighting: '#c53b4a',
  Poison: '#8b46b8',
  Ground: '#b7792f',
  Flying: '#6693e8',
  Psychic: '#df4b80',
  Bug: '#7b9a2e',
  Rock: '#9c8745',
  Ghost: '#6856b0',
  Dragon: '#2d51c9',
  Dark: '#555269',
  Steel: '#66879c',
  Fairy: '#d962ae',
}

const LEAGUE_FALLBACK: Record<'great' | 'ultra' | 'master', { label: string; cp: string }> = {
  great: { label: 'Great League', cp: '1500 CP' },
  ultra: { label: 'Ultra League', cp: '2500 CP' },
  master: { label: 'Master League', cp: 'No CP limit' },
}

function typeColor(type: string): string {
  return TYPE_COLORS[type] ?? '#7d8494'
}

function routeKey(): string | null {
  const hash = window.location.hash.replace(/^#\/?/, '')
  if (!hash.startsWith('pokemon/')) return null
  return decodeURIComponent(hash.slice('pokemon/'.length))
}

const LEAGUE_KEYS = ['great', 'ultra', 'master'] as const

function leagueLabel(id: 'great' | 'ultra' | 'master', leagues: League[]): string {
  const league = leagues.find((item) => item.id === id)
  if (league) return league.label
  return LEAGUE_FALLBACK[id].label
}

function formatMonth(month: string): string {
  const [year, monthNumber] = month.split('-')
  return new Date(Number(year), Number(monthNumber) - 1, 1).toLocaleString('en-US', {
    month: 'short',
    year: 'numeric',
  })
}

function TrendDetails({
  pvp,
  months,
  leagues,
  title,
}: {
  pvp: Pvp | null
  months: string[]
  leagues: League[]
  title: string
}) {
  if (!pvp || months.length === 0) return null
  const rows = LEAGUE_KEYS.map((key) => ({
    key,
    label: leagueLabel(key, leagues),
    trend: pvp[key]?.trend ?? '',
  })).filter((row) => row.trend.replaceAll('-', '').length > 0)
  if (rows.length === 0) return null
  return (
    <details className="trend-details">
      <summary>{title}</summary>
      <div className="trend-body">
        {rows.map((row) => (
          <div className="trend-row" key={row.key}>
            <span className="trend-label">{row.label}</span>
            <div
              className="trend-track"
              role="img"
              aria-label={`${row.label} grade history from ${formatMonth(months[0])} to ${formatMonth(months[months.length - 1])}`}
            >
              {months.map((month, index) => {
                const grade = row.trend[index] ?? '-'
                if (grade === '-') {
                  return <span key={month} className="trend-cell trend-empty" aria-hidden="true" />
                }
                return (
                  <span
                    key={month}
                    className={`trend-cell trend-${grade.toLowerCase()}`}
                    title={`${formatMonth(month)}: grade ${grade}`}
                    aria-hidden="true"
                  />
                )
              })}
            </div>
          </div>
        ))}
        <div className="trend-axis" aria-hidden="true">
          <span>{formatMonth(months[0])}</span>
          <span>{formatMonth(months[months.length - 1])}</span>
        </div>
        <p className="trend-note">
          Monthly PvPoke grade, S best and D weakest. Pale cells were not ranked.
        </p>
      </div>
    </details>
  )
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
    <label className="party-toggle" title="Raid verdicts use Party Power with 2 players when on">
      <input
        type="checkbox"
        checked={partyPower}
        onChange={(event) => setPartyPower(event.target.checked)}
      />
      <span className="switch" aria-hidden="true" />
      <span>Party Power (2)</span>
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
    </button>
  )
}

function TypeItems({ types }: { types: string[] }) {
  return (
    <span className="type-row">
      {types.map((type) => (
        <span key={type} className="type-item">
          <span className="type-dot" style={{ background: typeColor(type) }} aria-hidden="true" />
          {type}
        </span>
      ))}
    </span>
  )
}

function GradeBadge({ grade, size = 'normal' }: { grade: Grade; size?: 'small' | 'normal' }) {
  return (
    <span className={`grade grade-${grade.tone} grade-${size}`} aria-label={`Grade ${grade.letter}`}>
      {grade.letter}
    </span>
  )
}

function VerdictLine({ verdict }: { verdict: Verdict }) {
  return (
    <span className="verdict-line">
      <GradeBadge grade={verdict} />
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

function BoardRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="verdict-row">
      <span className="row-label">{label}</span>
      <div className="row-content">{children}</div>
    </div>
  )
}

function BoardCombo({ verdict, children }: { verdict: Verdict; children?: ReactNode }) {
  return (
    <div className={`row-combo ${isViable(verdict) ? '' : 'is-muted'}`}>
      <VerdictLine verdict={verdict} />
      {children}
    </div>
  )
}

function GradeSlot({ label, verdict }: { label: string; verdict: Verdict | null }) {
  return (
    <span
      className="grade-slot"
      title={verdict ? `${label}: ${verdict.label}` : `${label}: not ranked`}
    >
      {verdict ? (
        <GradeBadge grade={verdict} size="small" />
      ) : (
        <span className="grade grade-d grade-small grade-empty" aria-hidden="true">
          –
        </span>
      )}
      <span className="grade-label">{label}</span>
    </span>
  )
}

function ListGrades({ card, partyPower }: { card: Card; partyPower: boolean }) {
  const raid = activeRaid(card.raid, partyPower)
  const raidV = raid ? raidVerdict(raid.rank, raid.total) : null
  const bestPvp = bestPvpLeague(card.pvp)
  const topMax = [...(card.max?.attack ?? [])].sort(
    (a, b) => a.rank - b.rank || a.type.localeCompare(b.type),
  )[0]
  const maxV = topMax ? maxAttackVerdict(topMax.rank, topMax.tier) : null
  return (
    <span className="grades">
      <GradeSlot label="Raid" verdict={raidV} />
      <GradeSlot label="PvP" verdict={bestPvp?.verdict ?? null} />
      <GradeSlot label="Max" verdict={maxV} />
    </span>
  )
}

function availabilityText(card: Card): string {
  const flags: string[] = []
  if (card.shadow?.available) flags.push('Shadow')
  if (card.mega.length > 0) flags.push('Mega')
  if (card.max?.dynamax) flags.push('Dynamax')
  if (card.max?.gigantamax) flags.push('Gigantamax')
  return flags.join(' / ')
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

  const bestPvp = bestPvpLeague(card.pvp)

  const shadowRaid = activeRaid(card.shadow?.raid ?? null, partyPower)
  const shadowRaidVerdict = shadowRaid ? raidVerdict(shadowRaid.rank, shadowRaid.total) : null
  const shadowPvpBest = bestPvpLeague(card.shadow?.pvp ?? null)
  const shadowRaidViable = Boolean(shadowRaidVerdict && isViable(shadowRaidVerdict))
  const shadowPvpViable = Boolean(shadowPvpBest && isViable(shadowPvpBest.verdict))
  const showShadowRow = Boolean(card.shadow?.available && (shadowRaidViable || shadowPvpViable))

  const viableMegas = card.mega
    .map((mega) => {
      const raidData = activeRaid(mega.raid, partyPower)
      return { mega, verdict: raidData ? raidVerdict(raidData.rank, raidData.total) : null }
    })
    .filter((item) => item.verdict && isViable(item.verdict))

  const maxAttack = [...(card.max?.attack ?? [])].sort(
    (a, b) => a.rank - b.rank || a.type.localeCompare(b.type),
  )
  const maxTank = card.max?.tank ?? []
  const hasMaxRow = Boolean(card.max && (maxAttack.length > 0 || maxTank.length > 0 || card.max.dynamax || card.max.gigantamax))

  const familyMap = new Map<string, { key: string; displayName: string }>()
  for (const entry of [...card.evolutions, ...card.otherForms]) {
    familyMap.set(entry.key, { key: entry.key, displayName: entry.displayName })
  }
  const family = [...familyMap.values()]

  const availability = availabilityText(card)
  const heroStyle = { '--type-color': typeColor(card.types[0] ?? 'Normal') } as CSSProperties

  return (
    <main className="page detail">
      <div className="detail-topbar">
        <a className="back-link" href="#/">
          ← All
        </a>
        <div className="top-controls">
          <PartyToggle partyPower={partyPower} setPartyPower={setPartyPower} />
          <ThemeToggle theme={theme} setTheme={setTheme} />
        </div>
      </div>

      <header className="detail-hero" style={heroStyle}>
        <span className="dex-number">#{String(card.dex).padStart(3, '0')}</span>
        <h1>{card.displayName}</h1>
        <TypeItems types={card.types} />
        {availability ? <p className="availability">{availability}</p> : null}
      </header>

      <section className="verdict-board" aria-label="Verdicts">
        <BoardRow label="Raids">
          {raid && cardRaid ? (
            <BoardCombo verdict={raid}>
              <span className="row-detail">
                <MovesetLine moveset={cardRaid.moveset} />
              </span>
            </BoardCombo>
          ) : (
            <p className="row-muted">No raid rating</p>
          )}
        </BoardRow>

        <BoardRow label="PvP">
          {bestPvp ? (
            <BoardCombo verdict={bestPvp.verdict}>
              <span className="row-detail">Best in {leagueLabel(bestPvp.league, data.leagues)}</span>
            </BoardCombo>
          ) : (
            <p className="row-muted">Not ranked in PvP</p>
          )}
          <TrendDetails
            pvp={card.pvp}
            months={data.historyMonths}
            leagues={data.leagues}
            title="PvP grade over time"
          />
        </BoardRow>

        {showShadowRow ? (
          <BoardRow label="Shadow">
            {shadowRaidViable && shadowRaidVerdict ? (
              <BoardCombo verdict={shadowRaidVerdict}>
                <span className="row-detail">Raids</span>
              </BoardCombo>
            ) : null}
            {shadowPvpViable && shadowPvpBest ? (
              <BoardCombo verdict={shadowPvpBest.verdict}>
                <span className="row-detail">PvP, {leagueLabel(shadowPvpBest.league, data.leagues)}</span>
              </BoardCombo>
            ) : null}
            <TrendDetails
              pvp={card.shadow?.pvp ?? null}
              months={data.historyMonths}
              leagues={data.leagues}
              title="Shadow PvP grade over time"
            />
          </BoardRow>
        ) : null}

        {viableMegas.length > 0 ? (
          <BoardRow label="Mega">
            {viableMegas.map(({ mega, verdict }) =>
              verdict ? (
                <div key={mega.name} className="row-combo">
                  <GradeBadge grade={verdict} />
                  <strong>{mega.name}</strong>
                  <span className="row-detail">
                    {verdict.label}
                    {mega.announced ? ' (announced)' : ''}
                  </span>
                </div>
              ) : null,
            )}
          </BoardRow>
        ) : null}

        {hasMaxRow ? (
          <BoardRow label="Max">
            {maxAttack.map((item) => {
              const verdict = maxAttackVerdict(item.rank, item.tier)
              const typedVerdict = { ...verdict, label: `${verdict.label} for ${item.type}` }
              return (
                <BoardCombo key={`${item.type}-${item.rank}-${item.maxMove}`} verdict={typedVerdict} />
              )
            })}
            {maxTank.map((item) => (
              <div key={`${item.attackType}-${item.score}`} className="row-combo">
                <span className="row-detail">Best Max tank vs {item.attackType}</span>
              </div>
            ))}
            {maxAttack.length === 0 && maxTank.length === 0 ? (
              <p className="row-muted">Available, no top Max ranking</p>
            ) : null}
          </BoardRow>
        ) : null}

        {family.length > 0 ? (
          <div className="verdict-row family-row">
            <span className="row-label">Family</span>
            <div className="chip-row">
              {family.map((entry) => (
                <a
                  key={entry.key}
                  className="form-chip"
                  href={`#/pokemon/${encodeURIComponent(entry.key)}`}
                >
                  {entry.displayName}
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <Footer generatedAt={data.generatedAt} />
    </main>
  )
}

function Footer({ generatedAt }: { generatedAt: string }) {
  return (
    <footer className="footer">
      <span>Pokéroles v{__APP_VERSION__} | Data updated {generatedAt}</span>
      <span>PokeMiners via DialgaDex resources, PvPoke, Pokémon GO Hub</span>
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
        <div className="hero-main">
          <h1>Pokéroles</h1>
          <p className="hero-copy">What is it good for? Quick raid and PvP verdicts.</p>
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
            placeholder="Search Pokémon"
            aria-label="Search Pokémon"
          />
        </label>
        <span className="result-count">
          {filtered.length === data.cards.length
            ? `${data.cards.length} Pokémon`
            : `${filtered.length} of ${data.cards.length} Pokémon`}
        </span>
      </div>

      <div className="card-grid">
        {filtered.map((card) => {
          const flags = availabilityText(card)
          return (
            <a key={card.key} className="list-card" href={`#/pokemon/${encodeURIComponent(card.key)}`}>
              <span
                className="avatar"
                style={{ '--type-color': typeColor(card.types[0] ?? 'Normal') } as CSSProperties}
                aria-hidden="true"
              >
                {card.displayName.charAt(0)}
              </span>
              <span className="list-main">
                <strong>{card.displayName}</strong>
                <span className="list-meta">
                  <TypeItems types={card.types} />
                  {flags ? <span className="list-flags">{flags}</span> : null}
                </span>
              </span>
              <ListGrades card={card} partyPower={partyPower} />
            </a>
          )
        })}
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
    const onHash = () => setActiveKey(routeKey())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    localStorage.setItem('pokeroles-party-power', partyPower ? 'on' : 'off')
  }, [partyPower])

  useEffect(() => {
    applyTheme(theme)
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  }, [theme])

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
        <p>Loading…</p>
      </main>
    )
  }
  if (activeKey) {
    if (!activeCard) {
      return (
        <main className="page state">
          <h1>Pokémon not found</h1>
          <a className="back-link" href="#/">
            ← All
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
