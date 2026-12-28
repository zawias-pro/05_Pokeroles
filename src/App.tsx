import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Card, League, Moveset, Pvp, PvpLeague, Pokedex, Raid, StatBlock } from './types'

const LEAGUE_KEYS = ['great', 'ultra', 'master'] as const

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

function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function TypeBadge({ type }: { type: string }) {
  return <span className={`type-badge type-${TYPE_CLASS[type] ?? 'unknown'}`}>{type}</span>
}

function StatGrid({ stats }: { stats: StatBlock }) {
  return (
    <div className="stat-grid">
      <div>
        <span>Attack</span>
        <strong>{stats.baseAttack}</strong>
      </div>
      <div>
        <span>Defense</span>
        <strong>{stats.baseDefense}</strong>
      </div>
      <div>
        <span>Stamina</span>
        <strong>{stats.baseStamina}</strong>
      </div>
    </div>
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

function RaidStats({ raid }: { raid: Raid }) {
  return (
    <div className="raid-grid">
      <div className="metric-main">
        <span>Raid rank</span>
        <strong>
          #{raid.rank}
          <small> / {raid.total}</small>
        </strong>
      </div>
      <div>
        <span>eDPS</span>
        <strong>{formatNumber(raid.edps, 2)}</strong>
      </div>
      <div>
        <span>DPS</span>
        <strong>{formatNumber(raid.dps, 2)}</strong>
      </div>
      <div>
        <span>TDO</span>
        <strong>{formatNumber(raid.tdo, 1)}</strong>
      </div>
      <div className="metric-wide">
        <span>Best moveset</span>
        <strong>
          <MovesetLine moveset={raid.moveset} />
        </strong>
      </div>
    </div>
  )
}

function PvpTable({
  pvp,
  leagues,
  title,
}: {
  pvp: Pvp | null
  leagues: League[]
  title?: string
}) {
  const hasAny = pvp && LEAGUE_KEYS.some((key) => pvp[key])
  if (!hasAny) return null
  return (
    <div className="pvp-block">
      {title ? <h3>{title}</h3> : null}
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>League</th>
              <th>Current rank</th>
              <th>Rating</th>
              <th>Best historical</th>
              <th>Top moveset</th>
            </tr>
          </thead>
          <tbody>
            {LEAGUE_KEYS.map((key) => {
              const league = leagues.find((item) => item.id === key)
              const entry: PvpLeague | undefined = pvp?.[key]
              return (
                <tr key={key}>
                  <td>
                    <strong>{league?.label ?? key}</strong>
                    <small>{league?.cp === 10000 ? 'No CP limit' : `${league?.cp} CP`}</small>
                  </td>
                  <td>
                    {entry?.rank ? (
                      <>
                        <strong>#{entry.rank}</strong>
                        <small> / {entry.total}</small>
                      </>
                    ) : (
                      <span className="muted">Not ranked</span>
                    )}
                  </td>
                  <td>
                    {entry?.rating != null ? (
                      <>
                        <strong>{entry.rating}</strong>
                        <small> score {entry.score}</small>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {entry?.bestRank ? (
                      <>
                        <strong>#{entry.bestRank}</strong>
                        <small> {formatMonth(entry.bestMonth)}</small>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                  <td>
                    {entry?.moveset ? (
                      <span className="moveset">
                        {entry.moveset.fast}
                        <span className="slash">/</span>
                        {entry.moveset.charged.join(' / ')}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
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

function Detail({ card, data }: { card: Card; data: Pokedex }) {
  const hasMax =
    card.max &&
    (card.max.dynamax || card.max.gigantamax || card.max.attack.length > 0 || card.max.tank.length > 0)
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

      <div className="base-stats">
        <StatGrid stats={card.stats} />
      </div>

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

      <Section title="Raids" subtitle="Level 40, neutral target, best moveset (eDPS ranking)">
        <RaidStats raid={card.raid} />
        {card.shadow?.available && card.shadow.raid ? (
          <div className="sub-block">
            <h3>Shadow</h3>
            <RaidStats raid={card.shadow.raid} />
          </div>
        ) : null}
      </Section>

      <Section
        title="PvP"
        subtitle="PvPoke Great / Ultra / Master rankings with best historical rank from monthly snapshots"
      >
        {card.pvp ? (
          <PvpTable pvp={card.pvp} leagues={data.leagues} />
        ) : (
          <p className="muted">Not ranked in PvPoke leagues.</p>
        )}
        {card.shadow?.available && card.shadow.pvp ? (
          <div className="sub-block">
            <PvpTable pvp={card.shadow.pvp} leagues={data.leagues} title="Shadow" />
          </div>
        ) : null}
      </Section>

      <Section title="Mega Evolutions">
        {card.mega.length === 0 ? (
          <p className="muted">No Mega Evolution data for this Pokémon.</p>
        ) : (
          <div className="mega-list">
            {card.mega.map((mega) => (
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
                <StatGrid stats={mega.stats} />
                {mega.raid ? (
                  <>
                    <RaidStats raid={mega.raid} />
                    {mega.announced ? (
                      <p className="note">Projected raid rank from Game Master stats and moves.</p>
                    ) : null}
                  </>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </Section>

      <Section title="Max Battles" subtitle="Pokémon GO Hub availability and Max Battle rankings">
        {!hasMax ? (
          <p className="muted">Not available in Dynamax or Gigantamax battles.</p>
        ) : (
          <>
            <div className="max-flags">
              <span className={`flag ${card.max?.dynamax ? 'flag-on' : 'flag-off'}`}>
                Dynamax {card.max?.dynamax ? 'available' : 'not available'}
              </span>
              <span className={`flag ${card.max?.gigantamax ? 'flag-on' : 'flag-off'}`}>
                Gigantamax {card.max?.gigantamax ? 'available' : 'not available'}
              </span>
            </div>
            {card.max!.attack.length > 0 ? (
              <div className="max-block">
                <h3>Max attack rankings</h3>
                <ul className="rank-list">
                  {[...card.max!.attack]
                    .sort((a, b) => a.rank - b.rank || a.type.localeCompare(b.type))
                    .map((item) => (
                      <li key={`${item.type}-${item.rank}-${item.maxMove}`}>
                        <span className="rank-tag">{item.type}</span>
                        <span>
                          <strong>#{item.rank}</strong> | Tier {item.tier} | {item.damage} DMG
                        </span>
                        <span className="moveset">
                          {item.fastMove} → {item.maxMove}
                        </span>
                      </li>
                    ))}
                </ul>
              </div>
            ) : null}
            {card.max!.tank.length > 0 ? (
              <div className="max-block">
                <h3>Max tank rankings</h3>
                <ul className="rank-list">
                  {card.max!.tank.map((item) => (
                    <li key={`${item.attackType}-${item.score}`}>
                      <span className="rank-tag">vs {item.attackType}</span>
                      <span>
                        {item.hpLost}% HP lost / hit | score {item.score}
                      </span>
                      <span className="moveset">{item.fastMove}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {card.max!.attack.length === 0 && card.max!.tank.length === 0 ? (
              <p className="muted">Not in Hub top-10 attack or tank rankings.</p>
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
            Raids, PvP leagues, Mega Evolutions and Max Battles for every Pokémon.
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
            <CardBadges card={card} />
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
