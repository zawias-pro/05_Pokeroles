import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type { Card, League, Pokedex, Pvp, Raid, RaidBase } from './types'
import {
  isSearchActive,
  matchesQuery,
  PAGE_SIZE,
  SEARCH_MIN_LENGTH,
} from './list'
import {
  bestPvpLeague,
  isViable,
  maxAttackVerdict,
  pvpVerdict,
  raidTierVerdict,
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

const TREND_GRADES = ['S', 'A', 'B', 'C', 'D'] as const
const TREND_GRADE_Y: Record<string, number> = { S: 8, A: 18, B: 28, C: 38, D: 48 }
const TREND_GRADE_ORDER: Record<string, number> = { S: 0, A: 1, B: 2, C: 3, D: 4 }
const TREND_WIDTH = 320
const TREND_HEIGHT = 64
const TREND_LEFT = 16
const TREND_RIGHT = 312

function gradeFromLetter(letter: string): Grade {
  const tone = letter === 'S' ? 's' : letter === 'A' ? 'a' : letter === 'B' ? 'b' : letter === 'C' ? 'c' : 'd'
  return { letter: letter as Grade['letter'], tone }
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
  const [selectedIndex, setSelectedIndex] = useState(() => Math.max(months.length - 1, 0))
  if (!pvp || months.length === 0) return null
  const rows = LEAGUE_KEYS
    .map((key) => ({
      key,
      label: leagueLabel(key, leagues),
      short: key.charAt(0).toUpperCase() + key.slice(1),
      trend: pvp[key]?.trend ?? '',
      xl: pvp[key]?.xl ?? false,
    }))
    .filter((row) => /[SABCD]/.test(row.trend))
  if (rows.length === 0) return null

  const activeIndex = Math.min(Math.max(selectedIndex, 0), months.length - 1)
  const monthX = (index: number) =>
    TREND_LEFT + (index / Math.max(months.length - 1, 1)) * (TREND_RIGHT - TREND_LEFT)
  const yearTicks = months
    .map((month, index) => ({ month, index }))
    .filter(({ month }) => month.endsWith('-01'))

  const pathForTrend = (trend: string): string => {
    const parts: string[] = []
    let prevY: number | null = null
    for (let index = 0; index < months.length; index++) {
      const y = TREND_GRADE_Y[trend.charAt(index)]
      if (y === undefined) {
        prevY = null
        continue
      }
      const x = monthX(index).toFixed(1)
      if (prevY === null) parts.push(`M ${x} ${y}`)
      else parts.push(`L ${x} ${prevY}`, `L ${x} ${y}`)
      prevY = y
    }
    return parts.join(' ')
  }

  const pickMonth = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width === 0) return
    const x = ((event.clientX - rect.left) / rect.width) * TREND_WIDTH
    const ratio = Math.min(1, Math.max(0, (x - TREND_LEFT) / (TREND_RIGHT - TREND_LEFT)))
    setSelectedIndex(Math.round(ratio * (months.length - 1)))
  }

  const bestFor = (trend: string): { letter: string; index: number } | null => {
    let best: { letter: string; index: number } | null = null
    for (let index = 0; index < trend.length; index++) {
      const letter = trend.charAt(index)
      if (TREND_GRADE_ORDER[letter] === undefined) continue
      if (!best || TREND_GRADE_ORDER[letter] < TREND_GRADE_ORDER[best.letter]) {
        best = { letter, index }
      }
    }
    return best
  }

  return (
    <details className="trend-details">
      <summary>{title}</summary>
      <div className="trend-body">
        {rows.map((row, rowIndex) => {
          const best = bestFor(row.trend)
          const currentLetter = row.trend.charAt(months.length - 1)
          const current = TREND_GRADE_ORDER[currentLetter] !== undefined ? gradeFromLetter(currentLetter) : null
          const ariaLabel = `${row.label}: ${current ? `now ${current.letter}` : 'not ranked now'}${
            best ? `, best ${best.letter} in ${formatMonth(months[best.index])}` : ''
          }`
          return (
            <div className="trend-row" key={row.key}>
              <div className="trend-head">
                <span className="trend-label">{row.label}</span>
                <span className="trend-meta">
                  {row.xl ? (
                    <span className="xl-tag is-needed" title="Requires Candy XL">
                      XL candy needed
                    </span>
                  ) : null}
                  {current ? (
                    <GradeBadge grade={current} size="small" />
                  ) : (
                    <span className="trend-unranked">not ranked now</span>
                  )}
                </span>
              </div>
              <svg
                className="trend-chart"
                viewBox={`0 0 ${TREND_WIDTH} ${TREND_HEIGHT}`}
                role="img"
                aria-label={ariaLabel}
                onPointerDown={pickMonth}
                onPointerMove={(event) => {
                  if (event.pointerType === 'mouse') pickMonth(event)
                }}
              >
                {TREND_GRADES.map((letter) => (
                  <g key={letter}>
                    <line
                      className="trend-grid"
                      x1={TREND_LEFT}
                      x2={TREND_RIGHT}
                      y1={TREND_GRADE_Y[letter]}
                      y2={TREND_GRADE_Y[letter]}
                    />
                    <text className="trend-grade-label" x={0} y={TREND_GRADE_Y[letter] + 3}>
                      {letter}
                    </text>
                  </g>
                ))}
                {rowIndex === rows.length - 1
                  ? yearTicks.map(({ month, index }) => (
                      <g key={month}>
                        <line
                          className="trend-tick"
                          x1={monthX(index)}
                          x2={monthX(index)}
                          y1={TREND_GRADE_Y.D}
                          y2={TREND_GRADE_Y.D + 3}
                        />
                        <text
                          className="trend-year-label"
                          x={monthX(index)}
                          y={TREND_HEIGHT - 2}
                          textAnchor="middle"
                        >
                          {month.slice(0, 4)}
                        </text>
                      </g>
                    ))
                  : null}
                <path className="trend-line" d={pathForTrend(row.trend)} />
                <line
                  className="trend-cursor"
                  x1={monthX(activeIndex)}
                  x2={monthX(activeIndex)}
                  y1={TREND_GRADE_Y.S - 4}
                  y2={TREND_GRADE_Y.D + 4}
                />
              </svg>
            </div>
          )
        })}
        <div className="trend-axis" aria-hidden="true">
          <span>{formatMonth(months[0])}</span>
          <span>{formatMonth(months[months.length - 1])}</span>
        </div>
        <p className="trend-readout" aria-live="polite">
          <strong>{formatMonth(months[activeIndex])}:</strong>{' '}
          {rows
            .map((row) => {
              const letter = row.trend.charAt(activeIndex)
              return `${row.short} ${TREND_GRADE_ORDER[letter] !== undefined ? letter : 'not ranked'}`
            })
            .join(' / ')}
        </p>
        <p className="trend-note">
          PvPoke monthly grade, S best and D weakest. Gaps are months without a ranking. Tap or hover a chart to read a month.
        </p>
      </div>
    </details>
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

function BoardSection({
  title,
  link,
  children,
}: {
  title: string
  link?: { href: string; label: string }
  children: ReactNode
}) {
  return (
    <section className="board-section">
      <div className="section-head">
        <h2 className="section-title">{title}</h2>
        {link ? (
          <a
            className="section-link"
            href={link.href}
            target="_blank"
            rel="noopener"
            aria-label={`Open ${link.label} (external site)`}
          >
            {link.label} <span aria-hidden="true">↗</span>
          </a>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function VariantRow({ variant, children }: { variant: ReactNode; children: ReactNode }) {
  return (
    <div className="variant-row">
      <span className="variant-label">{variant}</span>
      <div className="variant-content">{children}</div>
    </div>
  )
}

function shortFormName(name: string, baseName: string): string {
  for (const prefix of ['Mega', 'Primal']) {
    const full = `${prefix} ${baseName}`
    if (name === full) return prefix
    if (name.startsWith(`${full} `)) return `${prefix} ${name.slice(full.length + 1)}`
  }
  return name
}

function MegaVariantLabel({ name, baseName }: { name: string; baseName: string }) {
  const short = shortFormName(name, baseName)
  const suffix = short.startsWith('Mega ') ? short.slice(5) : short === 'Mega' ? '' : short
  return (
    <span className="variant-icon-label" title={name}>
      <FormIcon name="mega" label="Mega" />
      {suffix ? <span>{suffix}</span> : null}
    </span>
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

function GradeSlot({
  label,
  verdict,
  title,
}: {
  label: string
  verdict: Verdict | null
  title?: string
}) {
  const description = verdict ? `${title ?? label}: ${verdict.label}` : `${title ?? label}: not ranked`
  return (
    <span className="grade-slot" title={description}>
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

function RaidModeLine({
  label,
  raid,
  projected,
}: {
  label: string
  raid: RaidBase
  projected: boolean
}) {
  return (
    <div className="raid-mode">
      <span className="raid-mode-label">{label}</span>
      <div className="raid-mode-body">
        {raid.entries.map((entry) => {
          const baseVerdict = raidTierVerdict(entry.tier, entry.type)
          const verdict = projected
            ? { ...baseVerdict, label: `Projected: ${baseVerdict.label}` }
            : baseVerdict
          return <BoardCombo key={entry.type} verdict={verdict} />
        })}
      </div>
    </div>
  )
}

function RaidModes({ raid, projected = false }: { raid: Raid; projected?: boolean }) {
  return (
    <div className="raid-modes">
      <RaidModeLine label="Solo" raid={raid} projected={projected} />
      <RaidModeLine label="Party Power (2)" raid={raid.party2} projected={projected} />
    </div>
  )
}

function ListGrades({ card }: { card: Card }) {
  const raidV = card.raid ? raidTierVerdict(card.raid.tier) : null
  const bestPvp = bestPvpLeague(card.pvp)
  const topMax = [...(card.max?.attack ?? [])].sort(
    (a, b) => a.rank - b.rank || a.type.localeCompare(b.type),
  )[0]
  const maxV = topMax ? maxAttackVerdict(topMax.rank, topMax.tier) : null
  return (
    <span className="grades">
      <GradeSlot label="RAID" verdict={raidV} title="Raid, solo" />
      <GradeSlot label="PvP" verdict={bestPvp?.verdict ?? null} title="PvP, base form" />
      <GradeSlot label="DMAX" verdict={maxV} title="DMAX" />
    </span>
  )
}

type AvailabilityFlag = 'shadow' | 'mega' | 'dynamax' | 'gigantamax'

function availabilityFlags(card: Card): AvailabilityFlag[] {
  const flags: AvailabilityFlag[] = []
  if (card.shadow?.available) flags.push('shadow')
  if (card.mega.length > 0) flags.push('mega')
  if (card.max?.dynamax) flags.push('dynamax')
  if (card.max?.gigantamax) flags.push('gigantamax')
  return flags
}

function FormIcon({ name, label }: { name: AvailabilityFlag; label: string }) {
  return (
    <img
      className="form-icon"
      src={`${import.meta.env.BASE_URL}icons/${name}.png`}
      alt={label}
      title={label}
      width={16}
      height={16}
    />
  )
}

function AvailabilityFlags({ flags }: { flags: AvailabilityFlag[] }) {
  return (
    <span className="availability-flags">
      {flags.map((flag) => (
        <FormIcon key={flag} name={flag} label={flag[0].toUpperCase() + flag.slice(1)} />
      ))}
    </span>
  )
}

function Detail({ card, data }: { card: Card; data: Pokedex }) {
  const bestPvp = bestPvpLeague(card.pvp)
  const shadowPvpBest = bestPvpLeague(card.shadow?.pvp ?? null)

  const dialgaDexLink = {
    href: `https://www.dialgadex.com/?p=${card.dex}&f=${encodeURIComponent(card.form)}`,
    label: 'DialgaDex',
  }
  const pvpCandidates = [bestPvp, shadowPvpBest].filter(
    (entry): entry is NonNullable<ReturnType<typeof bestPvpLeague>> => entry !== null,
  )
  let bestOverallPvp: (typeof pvpCandidates)[number] | null = null
  for (const candidate of pvpCandidates) {
    if (!bestOverallPvp || candidate.ratio < bestOverallPvp.ratio) {
      bestOverallPvp = candidate
    }
  }
  const bestPvpLeagueInfo = bestOverallPvp
    ? data.leagues.find((league) => league.id === bestOverallPvp.league)
    : null
  const pvpLink = bestPvpLeagueInfo
    ? {
        href: `https://pvpoke.com/rankings/all/${bestPvpLeagueInfo.cp}/overall/`,
        label: 'PvPoke',
      }
    : undefined
  const maxLink = card.max?.hubUrl
    ? { href: card.max.hubUrl, label: 'GO Hub' }
    : undefined

  const pvpRows: Array<{ label: string; pvp: Pvp }> = []
  if (bestPvp && card.pvp) pvpRows.push({ label: 'Base', pvp: card.pvp })
  if (shadowPvpBest && card.shadow?.pvp) {
    pvpRows.push({ label: 'Shadow', pvp: card.shadow.pvp })
  }

  const megaRows = card.mega.flatMap((mega) => (mega.raid ? [{ mega, raidData: mega.raid }] : []))

  const maxAttack = [...(card.max?.attack ?? [])].sort(
    (a, b) => a.rank - b.rank || a.type.localeCompare(b.type),
  )
  const maxTank = card.max?.tank ?? []
  const hasMaxRow = Boolean(card.max && (maxAttack.length > 0 || maxTank.length > 0 || card.max.dynamax || card.max.gigantamax))

  const cardByKey = new Map(data.cards.map((entry) => [entry.key, entry]))
  const ancestors: Card[] = []
  const seenAncestors = new Set([card.key])
  let parentKey = card.evolvesFromKey
  while (parentKey && !seenAncestors.has(parentKey)) {
    const parent = cardByKey.get(parentKey)
    if (!parent) break
    seenAncestors.add(parent.key)
    ancestors.unshift(parent)
    parentKey = parent.evolvesFromKey
  }
  const lineage = [...ancestors, card]
  const children = card.evolvesToKeys
    .map((key) => cardByKey.get(key))
    .filter((entry): entry is Card => Boolean(entry))
  const otherForms = card.otherForms
  const showEvolutionSection = ancestors.length > 0 || children.length > 0 || otherForms.length > 0

  const availability = availabilityFlags(card)
  const heroStyle = { '--type-color': typeColor(card.types[0] ?? 'Normal') } as CSSProperties

  return (
    <main className="page detail">
      <header className="detail-hero" style={heroStyle}>
        <span className="dex-number">#{String(card.dex).padStart(3, '0')}</span>
        <h1>{card.displayName}</h1>
        <TypeItems types={card.types} />
        {card.formLabel.length > 1 ? <p className="form-meta">{card.formLabel} form</p> : null}
        {availability.length > 0 ? (
          <p className="availability">
            <AvailabilityFlags flags={availability} />
          </p>
        ) : null}
      </header>

      <section className="verdict-board" aria-label="Verdicts">
        <BoardSection title="RAID" link={dialgaDexLink}>
          {card.raid ? (
            <VariantRow variant="Base">
              <RaidModes raid={card.raid} />
            </VariantRow>
          ) : null}
          {card.shadow?.raid ? (
            <VariantRow variant={<FormIcon name="shadow" label="Shadow" />}>
              <RaidModes raid={card.shadow.raid} />
            </VariantRow>
          ) : null}
          {megaRows.map(({ mega, raidData }) => (
            <VariantRow
              key={mega.name}
              variant={<MegaVariantLabel name={mega.name} baseName={card.displayName} />}
            >
              <RaidModes raid={raidData} projected={mega.announced} />
            </VariantRow>
          ))}
          {!card.raid && !card.shadow?.raid && megaRows.length === 0 ? (
            <p className="row-muted section-empty">No raid rating</p>
          ) : null}
        </BoardSection>

        <BoardSection title="PvP" link={pvpLink}>
          {pvpRows.length > 0 ? (
            pvpRows.map((row) => {
              const isShadow = row.label === 'Shadow'
              return (
                <VariantRow
                  key={row.label}
                  variant={isShadow ? <FormIcon name="shadow" label="Shadow" /> : row.label}
                >
                  <div className="pvp-leagues">
                    {LEAGUE_KEYS.map((key) => {
                      const entry = row.pvp[key]
                      return (
                        <div className="pvp-league" key={key}>
                          <span className="pvp-league-label">
                            {leagueLabel(key, data.leagues)}
                          </span>
                          <div className="raid-mode-body">
                            {entry?.rank ? (
                              <BoardCombo verdict={pvpVerdict(entry.rank, entry.total)}>
                                {entry.xl ? (
                                  <span className="xl-tag is-needed" title="Requires Candy XL">
                                    XL candy needed
                                  </span>
                                ) : null}
                              </BoardCombo>
                            ) : (
                              <p className="row-muted">Not ranked</p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                  <TrendDetails
                    pvp={row.pvp}
                    months={data.historyMonths}
                    leagues={data.leagues}
                    title={isShadow ? 'Shadow PvP grade history' : 'PvP (base) grade history'}
                  />
                </VariantRow>
              )
            })
          ) : (
            <p className="row-muted section-empty">Not ranked in PvP</p>
          )}
        </BoardSection>

        <BoardSection title="DMAX" link={maxLink}>
          {hasMaxRow ? (
            <div className="dmax-body">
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
            </div>
          ) : (
            <p className="row-muted section-empty">Not available in Max Battles</p>
          )}
        </BoardSection>

        {showEvolutionSection ? (
          <BoardSection title="Evolution">
            {ancestors.length > 0 ? (
              <div className="evolution-row">
                <div className="chip-row evolution-chain">
                  {lineage.map((entry, index) => (
                    <Fragment key={entry.key}>
                      {index > 0 ? (
                        <span className="evolution-arrow" aria-hidden="true">
                          →
                        </span>
                      ) : null}
                      {entry.key === card.key ? (
                        <span className="evolution-current" aria-current="page">
                          {entry.displayName}
                        </span>
                      ) : (
                        <a
                          className="form-chip"
                          href={`#/pokemon/${encodeURIComponent(entry.key)}`}
                        >
                          {entry.displayName}
                        </a>
                      )}
                    </Fragment>
                  ))}
                </div>
              </div>
            ) : null}
            {children.length > 0 ? (
              <div className="evolution-row">
                <div className="chip-row evolution-chain">
                  <span className="evolution-current" aria-current="page">
                    {card.displayName}
                  </span>
                  <span className="evolution-arrow" aria-hidden="true">
                    →
                  </span>
                  {children.map((child) => (
                    <a
                      key={child.key}
                      className="form-chip"
                      href={`#/pokemon/${encodeURIComponent(child.key)}`}
                    >
                      {child.displayName}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
            {otherForms.length > 0 ? (
              <div className="evolution-row forms-row">
                <span className="evolution-label">Forms</span>
                <div className="chip-row">
                  {otherForms.map((form) => (
                    <a
                      key={form.key}
                      className="form-chip"
                      href={`#/pokemon/${encodeURIComponent(form.key)}`}
                    >
                      {form.displayName}
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
          </BoardSection>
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

function SearchBox({
  query,
  setQuery,
  inputRef,
  onEnter,
}: {
  query: string
  setQuery: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  onEnter: () => void
}) {
  const clear = () => {
    setQuery('')
    inputRef.current?.focus()
  }
  return (
    <div className="search-box">
      <span aria-hidden="true">⌕</span>
      <input
        ref={inputRef}
        type="search"
        value={query}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            setQuery('')
          } else if (event.key === 'Enter') {
            event.preventDefault()
            onEnter()
          }
        }}
        placeholder="Search Pokémon"
        aria-label="Search Pokémon"
      />
      {query.length > 0 ? (
        <button
          type="button"
          className="search-clear"
          aria-label="Clear search"
          onClick={clear}
        >
          ×
        </button>
      ) : null}
    </div>
  )
}

function SearchResults({
  results,
  total,
  onOpenCard,
  onSeeAll,
}: {
  results: Card[]
  total: number
  onOpenCard: (event: ReactMouseEvent<HTMLAnchorElement>, key: string) => void
  onSeeAll: () => void
}) {
  return (
    <div className="search-results" aria-label="Search results">
      {results.length === 0 ? (
        <p className="search-empty">No Pokémon match this search.</p>
      ) : (
        results.map((card) => (
          <a
            key={card.key}
            className="search-result"
            href={`#/pokemon/${encodeURIComponent(card.key)}`}
            onClick={(event) => onOpenCard(event, card.key)}
          >
            <span className="search-result-main">
              <strong>{card.displayName}</strong>
              <TypeItems types={card.types} />
            </span>
            <ListGrades card={card} />
          </a>
        ))
      )}
      {results.length > 0 ? (
        <button type="button" className="search-all" onClick={onSeeAll}>
          See all {total} results
        </button>
      ) : null}
    </div>
  )
}

function AppHeader({
  isDetail,
  searchActive,
  query,
  setQuery,
  inputRef,
  theme,
  setTheme,
  onHome,
  onFirstResult,
  dropdownResults,
  totalResults,
  onOpenCard,
  onSeeAll,
}: {
  isDetail: boolean
  searchActive: boolean
  query: string
  setQuery: (value: string) => void
  inputRef: RefObject<HTMLInputElement | null>
  theme: Theme
  setTheme: (value: Theme) => void
  onHome: (event: ReactMouseEvent<HTMLAnchorElement>) => void
  onFirstResult: () => void
  dropdownResults: Card[]
  totalResults: number
  onOpenCard: (event: ReactMouseEvent<HTMLAnchorElement>, key: string) => void
  onSeeAll: () => void
}) {
  return (
    <header className={`app-header${isDetail ? ' is-detail' : ''}`}>
      <div className="app-header-inner">
        <div className="app-header-row">
          <div className="app-brand">
            {isDetail ? (
              <a className="back-link" href="#/" onClick={onHome}>
                ← All
              </a>
            ) : null}
            {isDetail ? (
              <a className="wordmark" href="#/" onClick={onHome}>
                Pokéroles
              </a>
            ) : (
              <h1 className="wordmark">
                <a href="#/" onClick={onHome}>
                  Pokéroles
                </a>
              </h1>
            )}
          </div>
          <div className="app-search">
            <SearchBox
              query={query}
              setQuery={setQuery}
              inputRef={inputRef}
              onEnter={onFirstResult}
            />
            {isDetail && searchActive ? (
              <SearchResults
                results={dropdownResults}
                total={totalResults}
                onOpenCard={onOpenCard}
                onSeeAll={onSeeAll}
              />
            ) : null}
          </div>
          <div className="top-controls">
            <ThemeToggle theme={theme} setTheme={setTheme} />
          </div>
        </div>
      </div>
    </header>
  )
}

function ListView({
  data,
  query,
  onOpenCard,
}: {
  data: Pokedex
  query: string
  onOpenCard: (event: ReactMouseEvent<HTMLAnchorElement>, key: string) => void
}) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const normalized = query.trim().toLowerCase()
  const searchActive = isSearchActive(query)
  const filtered = useMemo(
    () => (searchActive ? data.cards.filter((card) => matchesQuery(card, query)) : []),
    [data.cards, query, searchActive],
  )
  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [normalized])
  const shown = filtered.slice(0, visibleCount)
  const remaining = filtered.length - shown.length

  if (!searchActive) {
    return (
      <main className="page">
        <div className="search-idle">
          <p className="hero-copy">What is it good for? Quick raid and PvP verdicts.</p>
          <p className="search-hint">
            Type at least {SEARCH_MIN_LENGTH} characters to search.
          </p>
        </div>
        <Footer generatedAt={data.generatedAt} />
      </main>
    )
  }

  const countText = `${filtered.length} of ${data.cards.length} Pokémon`

  return (
    <main className="page">
      <div className="list-head">
        <span className="result-count">{countText}</span>
      </div>

      <div className="card-grid">
        {shown.map((card) => {
          const flags = availabilityFlags(card)
          return (
            <a
              key={card.key}
              className="list-card"
              href={`#/pokemon/${encodeURIComponent(card.key)}`}
              onClick={(event) => onOpenCard(event, card.key)}
            >
              <span className="list-main">
                <strong>{card.displayName}</strong>
                <span className="list-meta">
                  <TypeItems types={card.types} />
                  {flags.length > 0 ? (
                    <span className="list-flags">
                      <AvailabilityFlags flags={flags} />
                    </span>
                  ) : null}
                </span>
              </span>
              <ListGrades card={card} />
            </a>
          )
        })}
      </div>
      {filtered.length === 0 ? <p className="empty">No Pokémon match “{query}”.</p> : null}
      {remaining > 0 ? (
        <button
          type="button"
          className="load-more"
          onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
        >
          Load more ({remaining} more)
        </button>
      ) : null}
      <Footer generatedAt={data.generatedAt} />
    </main>
  )
}

export default function App() {
  const [data, setData] = useState<Pokedex | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState<Theme>(() => resolveInitialTheme())
  const [activeKey, setActiveKey] = useState<string | null>(() => routeKey())
  const inputRef = useRef<HTMLInputElement>(null)
  const searchActive = isSearchActive(query)

  useEffect(() => {
    const onHash = () => setActiveKey(routeKey())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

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
  const searchResults = useMemo(() => {
    if (!searchActive || !data) return []
    return data.cards.filter((card) => matchesQuery(card, query))
  }, [data, query, searchActive])

  const openCard = (event: ReactMouseEvent<HTMLAnchorElement> | null, key: string) => {
    if (event) {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return
      }
      event.preventDefault()
    }
    if (query.trim().length > 0) setQuery('')
    inputRef.current?.blur()
    window.location.hash = `#/pokemon/${encodeURIComponent(key)}`
  }

  const goHome = (event?: ReactMouseEvent<HTMLAnchorElement>) => {
    if (event) {
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return
      }
      event.preventDefault()
    }
    setQuery('')
    inputRef.current?.blur()
    window.location.hash = '#/'
  }

  const seeAllResults = () => {
    window.location.hash = '#/'
  }

  const openFirstResult = () => {
    if (searchResults.length > 0) openCard(null, searchResults[0].key)
  }

  const renderHeader = (isDetail: boolean) => (
    <AppHeader
      isDetail={isDetail}
      searchActive={searchActive}
      query={query}
      setQuery={setQuery}
      inputRef={inputRef}
      theme={theme}
      setTheme={setTheme}
      onHome={goHome}
      onFirstResult={openFirstResult}
      dropdownResults={searchResults.slice(0, 8)}
      totalResults={searchResults.length}
      onOpenCard={openCard}
      onSeeAll={seeAllResults}
    />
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
        <>
          {renderHeader(true)}
          <main className="page state">
            <h1>Pokémon not found</h1>
            <a className="back-link" href="#/" onClick={goHome}>
              ← All
            </a>
          </main>
        </>
      )
    }
    return (
      <>
        {renderHeader(true)}
        <Detail key={activeCard.key} card={activeCard} data={data} />
      </>
    )
  }
  return (
    <>
      {renderHeader(false)}
      <ListView data={data} query={query} onOpenCard={openCard} />
    </>
  )
}
