import { mkdir, readFile, writeFile, access } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE_DIR = resolve(ROOT, '.cache')
const OUT_FILE = resolve(ROOT, 'public/data/pokedex.json')

const DIALGA_BASE = 'https://raw.githubusercontent.com/mgrann03/pokemon-resources/main/'
const PVP_GAMEMASTER = 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/gamemaster.json'
const PVP_RANKINGS_BASE = 'https://raw.githubusercontent.com/pvpoke/pvpoke/master/src/data/rankings/all/overall/'
const HUB_BASE = 'https://db.pokemongohub.net'
const HUB_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

const LEAGUES = [
  { id: 'great', label: 'Great League', cp: 1500 },
  { id: 'ultra', label: 'Ultra League', cp: 2500 },
  { id: 'master', label: 'Master League', cp: 10000 },
]

const LEVEL_40_CPM = 0.7903
const SHADOW_ATTACK = 1.2
const SHADOW_DEFENSE = 0.8333333
const HIDDEN_POWER = 'Hidden Power'

const PVP_OVERRIDES = {
  '128:Paldea_aqua': 'tauros_aqua',
  '128:Paldea_blaze': 'tauros_blaze',
  '128:Paldea_combat': 'tauros_combat',
  '150:A': 'mewtwo_armored',
  '194:Paldea': 'wooper_paldean',
  '413:Normal': 'wormadam_plant',
  '421:Sunny': 'cherrim_sunny',
  '487:Normal': 'giratina_altered',
  '555:Normal': 'darmanitan_standard',
  '555:Galarian_standard': 'darmanitan_galarian_standard',
  '678:Normal': 'meowstic',
  '718:Normal': 'zygarde',
  '718:Complete': 'zygarde_complete',
  '718:Ten_percent': 'zygarde_10',
  '741:Normal': 'oricorio_baile',
  '745:Normal': 'lycanroc_midday',
  '849:Normal': 'toxtricity',
  '439:Normal': 'mime_jr',
}

const log = (...args) => console.log('[data]', ...args)

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

async function readCacheJson(name) {
  const path = resolve(CACHE_DIR, name)
  if (!(await exists(path))) return null
  return JSON.parse(await readFile(path, 'utf8'))
}

async function writeCacheJson(name, value) {
  await mkdir(CACHE_DIR, { recursive: true })
  await writeFile(resolve(CACHE_DIR, name), JSON.stringify(value))
}

async function fetchText(url, { headers = {}, retries = 2 } = {}) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, { headers })
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status} for ${url}`)
        error.status = response.status
        throw error
      }
      return await response.text()
    } catch (error) {
      lastError = error
      if (error.status && error.status < 500 && error.status !== 429) break
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)))
    }
  }
  throw lastError
}

async function fetchJson(url, options) {
  return JSON.parse(await fetchText(url, options))
}

async function mapLimit(items, limit, fn) {
  const results = Array.from({ length: items.length })
  let next = 0
  async function worker() {
    while (next < items.length) {
      const index = next++
      results[index] = await fn(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const norm = (value) =>
  String(value)
    .toLowerCase()
    .replaceAll('♀', 'f')
    .replaceAll('♂', 'm')
    .replace(/[^a-z0-9]/g, '')

const round = (value, digits = 2) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function prettyForm(form) {
  if (form === 'Normal') return ''
  const aliases = {
    Alola: 'Alolan',
    Paldea: 'Paldean',
    Paldea_aqua: 'Paldean Aqua',
    Paldea_blaze: 'Paldean Blaze',
    Paldea_combat: 'Paldean Combat',
    Low_key: 'Low Key',
    Rapid_strike: 'Rapid Strike',
    Single_strike: 'Single Strike',
    Dusk_mane: 'Dusk Mane',
    Dawn_wings: 'Dawn Wings',
    Crowned_sword: 'Crowned Sword',
    Crowned_shield: 'Crowned Shield',
    Galarian_standard: 'Galarian',
  }
  return aliases[form] ?? form.replaceAll('_', ' ')
}

function cardDisplayName(entry, formLabel) {
  if (!formLabel) return entry.name
  if (/^(Alolan|Galarian|Hisuian|Paldean)\b/.test(formLabel)) return `${formLabel} ${entry.name}`
  return `${entry.name} (${formLabel})`
}

function buildPvpLabelMaps(pvpGm) {
  const byDexLabel = new Map()
  const shadowByBase = new Map()
  for (const entry of pvpGm.pokemon) {
    let name = entry.speciesName
    let shadow = false
    if (name.endsWith(' (Shadow)')) {
      shadow = true
      name = name.slice(0, -' (Shadow)'.length)
    }
    const match = name.match(/^(.*?)(?: \((.*)\))?$/)
    const label = norm(match?.[2] ?? '')
    const key = `${entry.dex}:${label}`
    if (!shadow) {
      byDexLabel.set(key, entry.speciesId)
    } else {
      const baseId = byDexLabel.get(key)
      if (baseId) shadowByBase.set(baseId, entry.speciesId)
    }
  }
  // Second pass for shadow entries whose base was encountered later in the list.
  for (const entry of pvpGm.pokemon) {
    if (!entry.speciesName.endsWith(' (Shadow)')) continue
    const name = entry.speciesName.slice(0, -' (Shadow)'.length)
    const match = name.match(/^(.*?)(?: \((.*)\))?$/)
    const label = norm(match?.[2] ?? '')
    const baseId = byDexLabel.get(`${entry.dex}:${label}`)
    if (baseId) shadowByBase.set(baseId, entry.speciesId)
  }
  return { byDexLabel, shadowByBase }
}

function moveMap(list) {
  return new Map(list.map((move) => [move.name, move]))
}

// Pokémon GO PvE damage model, port of the GamePress/DialgaDex comprehensive DPS
// formulas at level 40, neutral target, level 1 party boost disabled.
function processDuration(ms) {
  return Math.round((ms / 1000) * 2) / 2
}

function processPower(move) {
  const duration = processDuration(move.duration)
  const modifier = (duration - move.duration / 1000) / duration
  if (Math.abs(modifier) >= 0.199) return move.power * (1 + modifier)
  return move.power
}

function partyBoost(fastToChargedRatio, partySize) {
  const fastMovesPerBoost = partySize === 2 ? 18 : partySize === 3 ? 9 : partySize === 4 ? 6 : null
  if (!fastMovesPerBoost) return 0
  return Math.max(0, Math.min(fastToChargedRatio / fastMovesPerBoost, 1))
}

function combatDps(types, atk, def, hp, fast, charged, partySize = 1) {
  const enemyDef = 180
  const y = 1340 / def
  const inCmDamage = 11670 / def
  const x = 0.5 * -charged.energy_delta + 0.5 * fast.energy_delta + 0.5 * inCmDamage
  const fastMult = types.includes(fast.type) && fast.name !== HIDDEN_POWER ? 1.2 : 1
  const fastDamage = 0.5 * processPower(fast) * (atk / enemyDef) * fastMult + 0.5
  const fastDps = fastDamage / processDuration(fast.duration)
  const fastEps = fast.energy_delta / processDuration(fast.duration)
  const chargedMult = types.includes(charged.type) ? 1.2 : 1
  const chargedDamage = 0.5 * processPower(charged) * (atk / enemyDef) * chargedMult + 0.5
  const chargedDps = chargedDamage / processDuration(charged.duration)
  let chargedEps = -charged.energy_delta / processDuration(charged.duration)
  if (charged.energy_delta === -100) {
    const damageWindow = charged.damage_window_start / 1000
    chargedEps =
      (-charged.energy_delta + 0.5 * fast.energy_delta + 0.5 * y * damageWindow) /
      processDuration(charged.duration)
  }
  if (fastDps > chargedDps) return fastDps
  const timeOnField = hp / y
  const fastToChargedRatio =
    (timeOnField * -charged.energy_delta +
      processDuration(charged.duration) * (x - 0.5 * hp)) /
    (timeOnField * fast.energy_delta - processDuration(fast.duration) * (x - 0.5 * hp))
  const chargedDpsAdjusted = chargedDps * (1 + partyBoost(fastToChargedRatio, partySize))
  const cycleDps =
    (fastDps * chargedEps + chargedDpsAdjusted * fastEps) / (chargedEps + fastEps)
  const dps =
    cycleDps +
    ((chargedDpsAdjusted - fastDps) / (chargedEps + fastEps)) * (0.5 - x / hp) * y
  return fastDps > dps ? fastDps : Math.max(dps, 0)
}

function combatTdo(dps, def, hp) {
  const y = 1340 / def
  return dps * (hp / y)
}

function equivalentDps(dps, tdo) {
  const partySize = 6
  const rejoinTime = 10
  const respawnTime = 1
  const enemyHp = 1_000_000_000
  const timeOnField = tdo / dps
  const lives = enemyHp / tdo
  const deaths = lives - 0.5
  const relobbies = deaths / partySize - 0.5
  const timeToWin =
    lives * timeOnField + (deaths - relobbies) * respawnTime + rejoinTime * relobbies
  return enemyHp / timeToWin
}

function buildRaidCalculator(fastMoves, chargedMoves) {
  function calculateRaid(entry, { shadow = false, partySize = 1 } = {}) {
    const atkBase = (entry.stats.baseAttack + 15) * LEVEL_40_CPM * (shadow ? SHADOW_ATTACK : 1)
    const defBase = (entry.stats.baseDefense + 15) * LEVEL_40_CPM * (shadow ? SHADOW_DEFENSE : 1)
    const hpBase = (entry.stats.baseStamina + 15) * LEVEL_40_CPM
    const fast = [
      ...(entry.fm ?? []).map((name) => ({ name, elite: false })),
      ...(entry.elite_fm ?? []).map((name) => ({ name, elite: true })),
    ]
    const charged = [
      ...(entry.cm ?? []).map((name) => ({ name, elite: false })),
      ...(entry.elite_cm ?? []).map((name) => ({ name, elite: true })),
    ]
    let best = null
    for (const fastSlot of fast) {
      const fastMove = fastMoves.get(fastSlot.name)
      if (!fastMove) continue
      for (const chargedSlot of charged) {
        const chargedMove = chargedMoves.get(chargedSlot.name)
        if (!chargedMove) continue
        const dps = combatDps(entry.types, atkBase, defBase, hpBase, fastMove, chargedMove, partySize)
        if (!Number.isFinite(dps) || dps <= 0) continue
        const tdo = combatTdo(dps, defBase, hpBase)
        const edps = equivalentDps(dps, tdo)
        if (!best || edps > best.edps) {
          best = {
            edps,
            dps,
            tdo,
            moveset: {
              fast: fastSlot.name,
              charged: chargedSlot.name,
              eliteFast: fastSlot.elite && !(entry.fm ?? []).includes(fastSlot.name),
              eliteCharged: chargedSlot.elite && !(entry.cm ?? []).includes(chargedSlot.name),
            },
          }
        }
      }
    }
    if (!best) return null
    return {
      edps: round(best.edps, 2),
      dps: round(best.dps, 2),
      tdo: round(best.tdo, 1),
      moveset: best.moveset,
    }
  }

  function calculateRaidVariants(entry, { shadow = false } = {}) {
    return {
      solo: calculateRaid(entry, { shadow, partySize: 1 }),
      party2: calculateRaid(entry, { shadow, partySize: 2 }),
    }
  }

  return { calculateRaid, calculateRaidVariants }
}

function parseCells(rowHtml) {
  const cells = [...rowHtml.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((m) => m[1])
  return cells.map((cell) =>
    cell
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

function parseHubMaxAttackers(html) {
  const result = new Map()
  const parts = html.split(/<h2[^>]*>(.*?)<\/h2>/gs)
  for (let i = 1; i < parts.length; i += 2) {
    const title = parts[i].replace(/<[^>]+>/g, '').trim()
    const titleMatch = title.match(/^Top \d+ ([A-Za-z]+)-type Max Battle attackers$/)
    if (!titleMatch) continue
    const type = titleMatch[1]
    const body = parts[i + 1]
    for (const rowMatch of body.matchAll(/<tr>(.*?)<\/tr>/gs)) {
      const row = rowMatch[1]
      const slugMatch = row.match(/href="\/pokemon\/([^"]+)"/)
      if (!slugMatch) continue
      const cells = parseCells(row)
      if (cells.length < 6 || cells[0].startsWith('Sort')) continue
      const rank = Number.parseInt(cells[1], 10)
      const damage = Number.parseInt(cells[5], 10)
      if (!Number.isFinite(rank) || !Number.isFinite(damage)) continue
      const slug = slugMatch[1]
      if (!result.has(slug)) result.set(slug, [])
      result.get(slug).push({
        type,
        rank,
        tier: cells[0],
        damage,
        fastMove: cells[3],
        maxMove: cells[4],
      })
    }
  }
  return result
}

function parseHubMaxTanks(html) {
  const result = new Map()
  for (const rowMatch of html.matchAll(/<tr>(.*?)<\/tr>/gs)) {
    const row = rowMatch[1]
    const slugMatch = row.match(/href="\/pokemon\/([^"]+)"/)
    if (!slugMatch) continue
    const cells = parseCells(row)
    if (cells.length !== 6 || cells[0].startsWith('Sort')) continue
    const hpLost = Number.parseFloat(cells[2].replace('%', ''))
    const maxHp = Number.parseInt(cells[4], 10)
    const score = Number.parseFloat(cells[5])
    if (!Number.isFinite(hpLost) || !Number.isFinite(maxHp) || !Number.isFinite(score)) continue
    const slug = slugMatch[1]
    if (!result.has(slug)) result.set(slug, [])
    result.get(slug).push({
      attackType: cells[0],
      hpLost,
      fastMove: cells[3],
      maxHp,
      score,
    })
  }
  return result
}

function parseMaxAvailability(html) {
  const slugs = new Set()
  for (const match of html.matchAll(/href="\/pokemon\/([^"]+)"/g)) {
    if (/(Dynamax|Gigantamax)/.test(match[1])) slugs.add(match[1])
  }
  return slugs
}

function slugTarget(slug) {
  const match = slug.match(/^(\d+)(.*)$/)
  if (!match) return null
  const dex = Number(match[1])
  let rest = match[2] ?? ''
  let kind = null
  if (rest.startsWith('-Dynamax')) {
    kind = 'Dynamax'
    rest = rest.slice('-Dynamax'.length)
  } else if (rest.startsWith('-Gigantamax')) {
    kind = 'Gigantamax'
    rest = rest.slice('-Gigantamax'.length)
  }
  let form = 'Normal'
  if (rest.startsWith('_') || rest.startsWith('-')) form = rest.slice(1) || 'Normal'
  return { dex, kind, form }
}

async function fetchPvpHistory(league) {
  const cacheName = `pvp-history-${league.cp}.json`
  const cached = (await readCacheJson(cacheName)) ?? { snapshots: {} }
  const path = `src/data/rankings/all/overall/rankings-${league.cp}.json`
  const commitsCacheName = `pvp-commits-${league.cp}.json`
  const cachedCommits = await readCacheJson(commitsCacheName)
  const firstPageUrl = `https://api.github.com/repos/pvpoke/pvpoke/commits?path=${encodeURIComponent(path)}&per_page=100&page=1`
  const firstPage = await fetchJson(firstPageUrl, { headers: { 'User-Agent': '05-Pokeroles-data' } })
  if (!Array.isArray(firstPage)) throw new Error(`Unexpected GitHub commits response for ${path}`)
  let commits
  if (cachedCommits?.length && cachedCommits[0]?.sha === firstPage[0]?.sha) {
    commits = cachedCommits
  } else {
    const linkHeader = (await fetch(firstPageUrl, { method: 'HEAD', headers: { 'User-Agent': '05-Pokeroles-data' } })).headers.get('link') ?? ''
    const lastMatch = linkHeader.match(/[?&]page=(\d+)>; rel="last"/)
    const pages = lastMatch ? Number(lastMatch[1]) : 1
    commits = [...firstPage]
    for (let page = 2; page <= pages; page++) {
      const pageUrl = `https://api.github.com/repos/pvpoke/pvpoke/commits?path=${encodeURIComponent(path)}&per_page=100&page=${page}`
      const pageCommits = await fetchJson(pageUrl, { headers: { 'User-Agent': '05-Pokeroles-data' } })
      commits.push(...pageCommits)
    }
    await writeCacheJson(commitsCacheName, commits)
  }
  if (process.env.SKIP_PVP_HISTORY === '1') {
    return { snapshots: cached.snapshots ?? {} }
  }
  const monthSnapshot = new Map()
  for (const commit of commits) {
    const month = commit.commit.author.date.slice(0, 7)
    if (!monthSnapshot.has(month)) monthSnapshot.set(month, commit.sha)
  }
  const missing = [...monthSnapshot.entries()].filter(([month]) => !cached.snapshots?.[month])
  log(`PvP ${league.label}: ${monthSnapshot.size} months, ${missing.length} new snapshots to fetch`)
  if (missing.length) {
    const fetched = await mapLimit(missing, 6, async ([month, sha]) => {
      const url = `https://raw.githubusercontent.com/pvpoke/pvpoke/${sha}/${path}`
      const ranking = await fetchJson(url)
      const ranks = {}
      ranking.forEach((item, index) => {
        ranks[item.speciesId] = index + 1
      })
      return [month, ranks]
    })
    cached.snapshots ??= {}
    for (const [month, ranks] of fetched) cached.snapshots[month] = ranks
    await writeCacheJson(cacheName, cached)
  }
  return { snapshots: cached.snapshots }
}

function pvpGradeLetter(rank, total) {
  const ratio = rank / Math.max(total, 1)
  if (ratio <= 0.01) return 'S'
  if (ratio <= 0.05) return 'A'
  if (ratio <= 0.15) return 'B'
  if (ratio <= 0.35) return 'C'
  return 'D'
}

function pvpHistoryBest(snapshots) {
  const best = new Map()
  for (const [month, ranks] of Object.entries(snapshots)) {
    for (const [speciesId, rank] of Object.entries(ranks)) {
      const current = best.get(speciesId)
      if (!current || rank < current.rank || (rank === current.rank && month > current.month)) {
        best.set(speciesId, { rank, month })
      }
    }
  }
  return best
}

async function main() {
  log('Fetching source data')
  const [dialgaPkm, dialgaFm, dialgaCm, announcedMegas, pvpGm] = await Promise.all([
    fetchJson(`${DIALGA_BASE}pogo_pkm.json`),
    fetchJson(`${DIALGA_BASE}pogo_fm.json`),
    fetchJson(`${DIALGA_BASE}pogo_cm.json`),
    fetchJson(`${DIALGA_BASE}pogo_pkm_manual_announced.json`),
    fetchJson(PVP_GAMEMASTER),
  ])

  log('Fetching Pokémon GO Hub Max Battle data')
  const [hubDynamaxHtml, hubGigantamaxHtml, hubAttackersHtml, hubTanksHtml] = await Promise.all([
    fetchText(`${HUB_BASE}/pokemon-list/category/dynamax`, { headers: { 'User-Agent': HUB_UA } }),
    fetchText(`${HUB_BASE}/pokemon-list/category/gigantamax`, { headers: { 'User-Agent': HUB_UA } }),
    fetchText(`${HUB_BASE}/best/dynamax-attackers-per-type`, { headers: { 'User-Agent': HUB_UA } }),
    fetchText(`${HUB_BASE}/best/dynamax-tanks-per-type`, { headers: { 'User-Agent': HUB_UA } }),
  ])
  const dynamaxSlugs = parseMaxAvailability(hubDynamaxHtml)
  const gigantamaxSlugs = parseMaxAvailability(hubGigantamaxHtml)
  const hubAttackers = parseHubMaxAttackers(hubAttackersHtml)
  const hubTanks = parseHubMaxTanks(hubTanksHtml)
  log(`Hub Max: ${dynamaxSlugs.size} Dynamax, ${gigantamaxSlugs.size} Gigantamax, ${hubAttackers.size} ranked attackers, ${hubTanks.size} ranked tanks`)

  log('Fetching PvPoke rankings')
  const leagueData = {}
  for (const league of LEAGUES) {
    const ranking = await fetchJson(`${PVP_RANKINGS_BASE}rankings-${league.cp}.json`)
    const map = new Map()
    ranking.forEach((item, index) => {
      map.set(item.speciesId, {
        rank: index + 1,
        rating: item.rating,
        score: item.score,
        moveset: item.moveset ?? [],
      })
    })
    leagueData[league.id] = { ...league, total: ranking.length, map }
  }

  const pvpMoveNames = new Map(pvpGm.moves.map((move) => [move.moveId, move.name]))
  const pvpMoveLabel = (moveId) => pvpMoveNames.get(moveId) ?? moveId.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())

  log('Fetching PvPoke historical rankings (monthly snapshots)')
  const historyBest = {}
  const historySnapshots = {}
  const historyTotals = {}
  for (const league of LEAGUES) {
    const { snapshots } = await fetchPvpHistory(league)
    historySnapshots[league.id] = snapshots
    historyTotals[league.id] = Object.fromEntries(
      Object.entries(snapshots).map(([month, ranks]) => [month, Object.keys(ranks).length]),
    )
    historyBest[league.id] = pvpHistoryBest(snapshots)
  }
  const historyMonths = [
    ...new Set(LEAGUES.flatMap((league) => Object.keys(historySnapshots[league.id] ?? {}))),
  ].sort()

  const { shadowByBase } = buildPvpLabelMaps(pvpGm)
  const pvpNonShadowNonMega = pvpGm.pokemon.filter(
    (entry) =>
      !entry.speciesName.endsWith(' (Shadow)') &&
      !entry.speciesId.includes('_mega') &&
      !entry.speciesId.includes('_primal') &&
      !entry.speciesId.endsWith('_mega'),
  )
  const maxAvailableTargets = new Set(
    [...dynamaxSlugs, ...gigantamaxSlugs]
      .map((slug) => slugTarget(slug))
      .filter(Boolean)
      .map((target) => `${target.dex}:${norm(target.form)}`),
  )

  const dialgaByDex = new Map()
  for (const entry of dialgaPkm) {
    if (!dialgaByDex.has(entry.id)) dialgaByDex.set(entry.id, [])
    dialgaByDex.get(entry.id).push(entry)
  }

  // Build the card roster from PvPoke's canonical battle forms, joined to DialgaDex
  // data for stats, moves, release state and raid calculations.
  const cards = []
  const unmatchedPvp = []
  for (const pvpEntry of pvpNonShadowNonMega) {
    let dialgaEntry = null
    for (const candidate of dialgaByDex.get(pvpEntry.dex) ?? []) {
      if (PVP_OVERRIDES[`${candidate.id}:${candidate.form}`] === pvpEntry.speciesId) {
        dialgaEntry = candidate
        break
      }
    }
    if (!dialgaEntry) {
      const name = pvpEntry.speciesName
      const match = name.match(/^(.*?)(?: \((.*)\))?$/)
      const label = norm(match?.[2] ?? '')
      for (const candidate of dialgaByDex.get(pvpEntry.dex) ?? []) {
        const candidateLabel = candidate.form === 'Normal' ? '' : norm(prettyForm(candidate.form))
        if (candidateLabel !== label) continue
        if (
          candidate.form === 'Normal' &&
          [413, 487, 555, 678, 718, 741, 745, 849].includes(candidate.id)
        ) {
          continue
        }
        dialgaEntry = candidate
        break
      }
    }
    if (!dialgaEntry) {
      unmatchedPvp.push(pvpEntry.speciesId)
      continue
    }
    const isMaxAvailable = maxAvailableTargets.has(`${dialgaEntry.id}:${norm(dialgaEntry.form)}`)
    if (!dialgaEntry.released && !isMaxAvailable) continue
    cards.push({
      pvpId: pvpEntry.speciesId,
      dialga: dialgaEntry,
      pvpName: pvpEntry.speciesName,
      dex: dialgaEntry.id,
      form: dialgaEntry.form,
      formLabel: prettyForm(dialgaEntry.form),
    })
  }

  log(`Cards: ${cards.length}, unmatched PvPoke species: ${unmatchedPvp.length}`)
  if (unmatchedPvp.length) log('Unmatched PvPoke species:', unmatchedPvp.join(', '))

  const fastMoveMap = moveMap(dialgaFm)
  const chargedMoveMap = moveMap(dialgaCm)
  const { calculateRaidVariants } = buildRaidCalculator(fastMoveMap, chargedMoveMap)

  function matchCardForSlug(slug) {
    const target = slugTarget(slug)
    if (!target) return null
    if (target.form === 'Normal') {
      for (const card of cards) {
        if (card.dialga.id === target.dex && card.dialga.form === 'Normal') return card
      }
      return null
    }
    const wanted = norm(target.form)
    for (const card of cards) {
      if (card.dialga.id === target.dex && norm(card.dialga.form) === wanted) return card
    }
    return null
  }

  const maxByCardKey = new Map()
  const unmatchedMaxSlugs = []
  for (const slug of new Set([...dynamaxSlugs, ...gigantamaxSlugs, ...hubAttackers.keys(), ...hubTanks.keys()])) {
    const card = matchCardForSlug(slug)
    if (!card) {
      unmatchedMaxSlugs.push(slug)
      continue
    }
    const key = `${card.dialga.id}:${card.dialga.form}`
    const state = maxByCardKey.get(key) ?? {
      dynamax: false,
      gigantamax: false,
      attack: [],
      tank: [],
    }
    if (dynamaxSlugs.has(slug)) state.dynamax = true
    if (gigantamaxSlugs.has(slug)) state.gigantamax = true
    if (!state.dynamax && !state.gigantamax) continue
    for (const item of hubAttackers.get(slug) ?? []) state.attack.push(item)
    for (const item of hubTanks.get(slug) ?? []) state.tank.push(item)
    maxByCardKey.set(key, state)
  }
  log(`Max mappings: ${maxByCardKey.size} cards, unmatched slugs: ${unmatchedMaxSlugs.length}`)
  if (unmatchedMaxSlugs.length) log('Unmatched Max slugs:', unmatchedMaxSlugs.join(', '))

  // Mega evolutions (released + announced by DialgaDex/pokemon-resources).
  const cardDexes = new Set(cards.filter((card) => card.dialga.form === 'Normal').map((card) => card.dialga.id))
  const megaByDex = new Map()
  const megaSeen = new Set()
  const addMega = (entry, announced) => {
    if (!cardDexes.has(entry.id)) return
    if (!entry.name.startsWith('Mega ') && !entry.name.startsWith('Primal ')) return
    if (entry.form !== 'Mega' && !entry.form.startsWith('Mega')) return
    const key = `${entry.id}:${entry.name}:${entry.form}`
    if (megaSeen.has(key)) return
    megaSeen.add(key)
    const item = {
      name: entry.name,
      types: entry.types,
      stats: entry.stats,
      released: Boolean(entry.released),
      announced: Boolean(announced || !entry.released),
      raid: null,
      _raidVariants: calculateRaidVariants(entry),
    }
    if (!megaByDex.has(entry.id)) megaByDex.set(entry.id, [])
    megaByDex.get(entry.id).push(item)
  }
  for (const entry of dialgaPkm) addMega(entry, false)
  for (const entry of announcedMegas) addMega(entry, true)
  for (const list of megaByDex.values()) {
    list.sort((a, b) => Number(a.announced) - Number(b.announced) || a.name.localeCompare(b.name))
  }

  // Raid ranking pool: cards, shadows, released and announced megas.
  const raidVariantsByRef = new Map()
  for (const card of cards) {
    const baseVariants = calculateRaidVariants(card.dialga)
    if (baseVariants.solo) raidVariantsByRef.set(`card:${card.pvpId}`, baseVariants)
    if (card.dialga.shadow) {
      const shadowVariants = calculateRaidVariants(card.dialga, { shadow: true })
      if (shadowVariants.solo) raidVariantsByRef.set(`shadow:${card.pvpId}`, shadowVariants)
    }
  }
  for (const [dex, list] of megaByDex) {
    list.forEach((mega, index) => {
      if (mega._raidVariants?.solo) raidVariantsByRef.set(`mega:${dex}:${index}`, mega._raidVariants)
    })
  }
  function rankVariant(key) {
    const entries = []
    for (const [ref, variants] of raidVariantsByRef) {
      if (variants[key]) entries.push({ ref, value: variants[key].edps })
    }
    entries.sort((a, b) => b.value - a.value)
    return {
      ranks: new Map(entries.map((item, index) => [item.ref, index + 1])),
      total: entries.length,
    }
  }
  const soloRanks = rankVariant('solo')
  const party2Ranks = rankVariant('party2')
  function finalizeRaid(ref) {
    const variants = raidVariantsByRef.get(ref)
    if (!variants?.solo) return null
    const result = {
      ...variants.solo,
      rank: soloRanks.ranks.get(ref),
      total: soloRanks.total,
    }
    if (variants.party2) {
      result.party2 = {
        ...variants.party2,
        rank: party2Ranks.ranks.get(ref),
        total: party2Ranks.total,
      }
    }
    return result
  }
  for (const [dex, list] of megaByDex) {
    list.forEach((mega, index) => {
      mega.raid = finalizeRaid(`mega:${dex}:${index}`)
      delete mega._raidVariants
    })
  }

  // PvP payload helper.
  function pvpPayload(pvpId) {
    if (!pvpId) return null
    const result = {}
    for (const league of LEAGUES) {
      const current = leagueData[league.id].map.get(pvpId)
      const best = historyBest[league.id]?.get(pvpId) ?? null
      if (!current && !best) continue
      const snapshots = historySnapshots[league.id] ?? {}
      const totals = historyTotals[league.id] ?? {}
      const trend = historyMonths
        .map((month) => {
          const rank = snapshots[month]?.[pvpId]
          if (!rank) return '-'
          return pvpGradeLetter(rank, totals[month] ?? 1)
        })
        .join('')
      result[league.id] = {
        rank: current?.rank ?? null,
        total: leagueData[league.id].total,
        rating: current?.rating ?? null,
        score: current?.score ?? null,
        bestRank: best?.rank ?? null,
        bestMonth: best?.month ?? null,
        trend,
        moveset: current
          ? {
              fast: pvpMoveLabel(current.moveset[0]),
              charged: current.moveset.slice(1).map(pvpMoveLabel),
            }
          : null,
      }
    }
    return Object.keys(result).length ? result : null
  }

  const outputCards = cards.map((card) => {
    const key = card.pvpId
    const raid = finalizeRaid(`card:${card.pvpId}`)
    const shadowPvpId = shadowByBase.get(card.pvpId) ?? null
    const shadowRaid = card.dialga.shadow ? finalizeRaid(`shadow:${card.pvpId}`) : null
    const megas = card.dialga.form === 'Normal' ? (megaByDex.get(card.dialga.id) ?? []) : []
    const max = maxByCardKey.get(`${card.dialga.id}:${card.dialga.form}`) ?? null
    return {
      key,
      dex: card.dex,
      name: card.dialga.name,
      displayName: cardDisplayName(card.dialga, card.formLabel),
      form: card.form,
      formLabel: card.formLabel,
      types: card.dialga.types,
      stats: card.dialga.stats,
      raid,
      pvp: pvpPayload(card.pvpId),
      shadow: card.dialga.shadow
        ? {
            available: true,
            raid: shadowRaid,
            pvp: shadowPvpId ? pvpPayload(shadowPvpId) : null,
          }
        : null,
      mega: megas,
      max,
      otherForms: [],
    }
  })

  // Other battle forms of the same species, for cards with regional/alternate forms.
  const byDex = new Map()
  for (const card of outputCards) {
    if (!byDex.has(card.dex)) byDex.set(card.dex, [])
    byDex.get(card.dex).push({
      key: card.key,
      displayName: card.displayName,
      formLabel: card.formLabel,
    })
  }
  for (const card of outputCards) {
    card.otherForms = (byDex.get(card.dex) ?? []).filter((entry) => entry.key !== card.key)
  }

  // Evolution family links from PvPoke's family graph, excluding same-dex forms.
  const familyByPvpId = new Map()
  for (const entry of pvpGm.pokemon) {
    if (entry.family?.id) familyByPvpId.set(entry.speciesId, entry.family.id)
  }
  const cardsByFamily = new Map()
  for (const card of outputCards) {
    const family = familyByPvpId.get(card.key)
    if (!family) continue
    if (!cardsByFamily.has(family)) cardsByFamily.set(family, [])
    cardsByFamily.get(family).push(card)
  }
  for (const card of outputCards) {
    const family = familyByPvpId.get(card.key)
    const members = family ? cardsByFamily.get(family) ?? [] : []
    card.evolutions = members
      .filter((member) => member.key !== card.key && member.dex !== card.dex && member.form === 'Normal')
      .map((member) => ({
        key: member.key,
        displayName: member.displayName,
        formLabel: member.formLabel,
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  }

  // Strip null/empty fields lightly to keep the payload compact.
  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    historyMonths,
    leagues: LEAGUES.map((league) => ({
      id: league.id,
      label: league.label,
      cp: league.cp,
      total: leagueData[league.id].total,
    })),
    cards: outputCards.sort((a, b) => a.dex - b.dex || a.displayName.localeCompare(b.displayName)),
    credits: {
      pokeMiners: 'PokeMiners Game Master via mgrann03/pokemon-resources',
      pvpoke: 'PvPoke rankings (MIT)',
      dialgaDex: 'DialgaDex / pokemon-resources announced Mega data',
      pokemonGoHub: 'Pokémon GO Hub database for Max Battle data',
    },
  }

  await mkdir(dirname(OUT_FILE), { recursive: true })
  await writeFile(OUT_FILE, JSON.stringify(payload))
  log(`Wrote ${OUT_FILE} (${outputCards.length} cards, ${(JSON.stringify(payload).length / 1024).toFixed(0)} KiB)`)
}

main().catch((error) => {
  console.error('[data] build failed:', error)
  process.exitCode = 1
})
