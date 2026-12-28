import { readFileSync } from 'node:fs'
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

const POKEMON_TYPES = [
  'Normal', 'Fire', 'Water', 'Grass', 'Electric', 'Ice', 'Fighting', 'Poison',
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark',
  'Steel', 'Fairy',
]

// Attacking type -> [immune/resisted-0.39 types, resisted-0.625 types, super-effective types].
const TYPE_EFFECT = {
  Normal: [['Ghost'], ['Rock', 'Steel'], []],
  Fire: [[], ['Dragon', 'Fire', 'Rock', 'Water'], ['Bug', 'Grass', 'Ice', 'Steel']],
  Water: [[], ['Dragon', 'Grass', 'Water'], ['Fire', 'Ground', 'Rock']],
  Grass: [[], ['Bug', 'Dragon', 'Fire', 'Flying', 'Grass', 'Poison', 'Steel'], ['Ground', 'Rock', 'Water']],
  Electric: [['Ground'], ['Dragon', 'Electric', 'Grass'], ['Flying', 'Water']],
  Ice: [[], ['Fire', 'Ice', 'Steel', 'Water'], ['Dragon', 'Flying', 'Grass', 'Ground']],
  Fighting: [['Ghost'], ['Bug', 'Fairy', 'Flying', 'Poison', 'Psychic'], ['Dark', 'Ice', 'Normal', 'Rock', 'Steel']],
  Poison: [['Steel'], ['Ghost', 'Ground', 'Poison', 'Rock'], ['Fairy', 'Grass']],
  Ground: [['Flying'], ['Bug', 'Grass'], ['Electric', 'Fire', 'Poison', 'Rock', 'Steel']],
  Flying: [[], ['Electric', 'Rock', 'Steel'], ['Bug', 'Fighting', 'Grass']],
  Psychic: [['Dark'], ['Psychic', 'Steel'], ['Fighting', 'Poison']],
  Bug: [[], ['Fairy', 'Fighting', 'Fire', 'Flying', 'Ghost', 'Poison', 'Steel'], ['Dark', 'Grass', 'Psychic']],
  Rock: [[], ['Fighting', 'Ground', 'Steel'], ['Bug', 'Fire', 'Flying', 'Ice']],
  Ghost: [['Normal'], ['Dark'], ['Ghost', 'Psychic']],
  Dragon: [['Fairy'], ['Steel'], ['Dragon']],
  Dark: [[], ['Dark', 'Fairy', 'Fighting'], ['Ghost', 'Psychic']],
  Steel: [[], ['Electric', 'Fire', 'Steel', 'Water'], ['Fairy', 'Ice', 'Rock']],
  Fairy: [[], ['Fire', 'Poison', 'Steel'], ['Dark', 'Dragon', 'Fighting']],
}

// DialgaDex's active form list, used to keep ranking pools identical to DialgaDex.
const ACTIVE_FORM_OVERRIDES = JSON.parse(
  readFileSync(new URL('./dialga-active-forms.json', import.meta.url), 'utf8'),
)
const activeForms = (id) => ACTIVE_FORM_OVERRIDES[id] ?? ['Normal']
const LEVEL_40_CPM = Math.fround(0.7903)
const RAID_BOSS_CPM = [undefined, 0.6, 0.67, 0.73, 0.79, 0.79, 0.79, 1.0, 0.79, 0.79]
const RAID_BOSS_HP = [
  undefined, 600, undefined, 3600, 9000, 15000, 22500, 20000, 25000, 25000,
]

const PVP_OVERRIDES = {
  '128:Paldea_aqua': 'tauros_aqua',
  '128:Paldea_blaze': 'tauros_blaze',
  '128:Paldea_combat': 'tauros_combat',
  '150:A': 'mewtwo_armored',
  '931:Green': 'squawkabilly',
  '982:Two': 'dudunsparce',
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
    Two: 'Two-Segment',
    Three: 'Three-Segment',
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

// Pokémon GO raid attacker model ported from DialgaDex calc.js and rankings.js:
// type-affinity eDPS at level 40 with IV 15, mixed movesets, elite/shadow/mega,
// and Jenks natural-breaks tiering per attack type and party size.
function getEffectivenessMultAgainst(attackType, enemyTypes) {
  const typeEffect = TYPE_EFFECT[attackType]
  let mult = 1
  for (const type of enemyTypes) {
    if (typeEffect[0].includes(type)) mult *= 0.390625
    else if (typeEffect[1].includes(type)) mult *= 0.625
    else if (typeEffect[2].includes(type)) mult *= Math.fround(1.6)
  }
  return mult
}

function effectivenessAgainstTypes(types) {
  const map = new Map()
  for (const attackType of POKEMON_TYPES) {
    map.set(attackType, getEffectivenessMultAgainst(attackType, types))
  }
  return map
}

function processDuration(ms) {
  return Math.round((ms / 1000) * 2) / 2
}

function processPower(move) {
  const newDuration = processDuration(move.duration)
  const modifier = (newDuration - move.duration / 1000) / newDuration
  if (Math.abs(modifier) >= 0.199) return move.power * (1 + modifier)
  return move.power
}

function calcDamage(atk, def, power, modifiers) {
  return 0.5 * power * (atk / def) * modifiers + 0.5
}

function getPartyBoost(fastToChargedRatio, partySize) {
  if (partySize === 1) return 0
  const fastMovesPerBoost = partySize === 2 ? 18 : partySize === 3 ? 9 : partySize === 4 ? 6 : null
  if (!fastMovesPerBoost) return 0
  return Math.max(0, Math.min(fastToChargedRatio / fastMovesPerBoost, 1))
}

function getDps(
  types,
  atk,
  def,
  hp,
  fm,
  cm,
  fmMult = 1,
  cmMult = 1,
  enemyDef = 180,
  enemyY = null,
  partySize = 1,
) {
  if (!fm || !cm) return 0
  if (!enemyY) enemyY = { y_num: null, cm_num: null }
  if (!enemyDef) enemyDef = 180
  const y = (enemyY.y_num ? enemyY.y_num : 1340) / def
  const inCmDmg = (enemyY.cm_num ? enemyY.cm_num : 11670) / def
  const x = 0.5 * -cm.energy_delta + 0.5 * fm.energy_delta + 0.5 * inCmDmg

  const fmDmgMult =
    fmMult * (types.includes(fm.type) && fm.name !== 'Hidden Power' ? Math.fround(1.2) : 1)
  const fmDmg = calcDamage(atk, enemyDef, processPower(fm), fmDmgMult)
  const fmDps = fmDmg / processDuration(fm.duration)
  const fmEps = fm.energy_delta / processDuration(fm.duration)

  const fToCRatio =
    ((hp / y) * -cm.energy_delta + processDuration(cm.duration) * (x - 0.5 * hp)) /
    ((hp / y) * fm.energy_delta - processDuration(fm.duration) * (x - 0.5 * hp))
  const ppBoost = getPartyBoost(fToCRatio, partySize)

  const cmDmgMult = cmMult * (types.includes(cm.type) ? Math.fround(1.2) : 1)
  const cmDmg = calcDamage(atk, enemyDef, processPower(cm), cmDmgMult)
  const cmDps = cmDmg / processDuration(cm.duration)
  const cmDpsAdjusted = cmDps * (1 + ppBoost)
  let cmEps = -cm.energy_delta / processDuration(cm.duration)
  if (cm.energy_delta === -100) {
    cmEps = (-cm.energy_delta + 0.5 * fm.energy_delta) / processDuration(cm.duration)
  }

  if (fmDps > cmDps) return fmDps
  const cycleDps = (fmDps * cmEps + cmDpsAdjusted * fmEps) / (cmEps + fmEps)
  const dps = cycleDps + ((cmDpsAdjusted - fmDps) / (cmEps + fmEps)) * (0.5 - x / hp) * y
  return fmDps > dps ? fmDps : dps > 0 ? dps : 0
}

function getTdo(dps, hp, def, enemyY) {
  const y = (enemyY && enemyY.y_num ? enemyY.y_num : 1340) / def
  return dps * (hp / y)
}

function getSpecificY(types, atk, fm, cm, totalIncomingDps) {
  if (!fm || !cm) return 0
  const CHARGED_MOVE_CHANCE = 0.3
  const ENERGY_PER_HP = 0.5
  const FM_DELAY = 1.75
  const CM_DELAY = 0.5
  const fmStab = types.includes(fm.type) && fm.name !== 'Hidden Power' ? Math.fround(1.2) : 1
  const fmNum = 0.5 * processPower(fm) * fmStab * atk
  const fmDuration = processDuration(fm.duration) + FM_DELAY
  const cmStab = types.includes(cm.type) ? Math.fround(1.2) : 1
  const cmNum = 0.5 * processPower(cm) * cmStab * atk
  const cmDuration = processDuration(cm.duration) + CM_DELAY
  const epsForDamage = ENERGY_PER_HP * totalIncomingDps
  let fmsPerCm =
    (-cm.energy_delta - epsForDamage * cmDuration) / (fm.energy_delta + epsForDamage * fmDuration)
  if (fmsPerCm < 0) fmsPerCm = 0
  fmsPerCm = fmsPerCm + 1 / CHARGED_MOVE_CHANCE - 1
  const cycleDuration = fmsPerCm * fmDuration + cmDuration
  const typeYs = {
    Any: { y_num: (fmsPerCm * fmNum + cmNum) / cycleDuration, cm_num: cmNum },
  }
  if (fm.type === cm.type) {
    typeYs[fm.type] = typeYs.Any
  } else {
    typeYs[fm.type] = { y_num: (fmsPerCm * fmNum) / cycleDuration, cm_num: 0 }
    typeYs[cm.type] = { y_num: cmNum / cycleDuration, cm_num: cmNum }
  }
  return typeYs
}

function getAvgY(allYs) {
  const avgYs = {}
  for (const thisY of allYs) {
    for (const type of Object.keys(thisY)) {
      if (!(type in avgYs)) avgYs[type] = { y_num: 0, cm_num: 0 }
      avgYs[type].y_num += thisY[type].y_num
      avgYs[type].cm_num += thisY[type].cm_num
    }
  }
  for (const type of Object.keys(avgYs)) {
    avgYs[type].y_num /= allYs.length
    avgYs[type].cm_num /= allYs.length
  }
  return avgYs
}

function avgYAgainst(enemyY, effectiveness) {
  const y = { y_num: 0, cm_num: 0 }
  for (const type of Object.keys(enemyY)) {
    if (type === 'Any') continue
    let mult = effectiveness.get(type)
    if (mult === undefined || Number.isNaN(mult)) mult = 1
    y.y_num += enemyY[type].y_num * mult
    y.cm_num += enemyY[type].cm_num * mult
  }
  return y
}

function jenksMatrices(data, nClasses) {
  const lowerClassLimits = []
  const varianceCombinations = []
  let variance = 0
  for (let i = 0; i < data.length + 1; i++) {
    const tmp1 = []
    const tmp2 = []
    for (let j = 0; j < nClasses + 1; j++) {
      tmp1.push(0)
      tmp2.push(0)
    }
    lowerClassLimits.push(tmp1)
    varianceCombinations.push(tmp2)
  }
  for (let i = 1; i < nClasses + 1; i++) {
    lowerClassLimits[1][i] = 1
    varianceCombinations[1][i] = 0
    for (let j = 2; j < data.length + 1; j++) varianceCombinations[j][i] = Infinity
  }
  for (let l = 2; l < data.length + 1; l++) {
    let sum = 0
    let sumSquares = 0
    let w = 0
    for (let m = 1; m < l + 1; m++) {
      const lowerClassLimit = l - m + 1
      const val = data[lowerClassLimit - 1]
      w++
      sum += val
      sumSquares += val * val
      variance = sumSquares - (sum * sum) / w
      const i4 = lowerClassLimit - 1
      if (i4 !== 0) {
        for (let j = 2; j < nClasses + 1; j++) {
          if (varianceCombinations[l][j] >= variance + varianceCombinations[i4][j - 1]) {
            lowerClassLimits[l][j] = lowerClassLimit
            varianceCombinations[l][j] = variance + varianceCombinations[i4][j - 1]
          }
        }
      }
    }
    lowerClassLimits[l][1] = 1
    varianceCombinations[l][1] = variance
  }
  return { lower_class_limits: lowerClassLimits }
}

function jenks(dataInput, nClasses) {
  const data = dataInput.slice().sort((a, b) => a - b)
  const { lower_class_limits } = jenksMatrices(data, nClasses)
  let k = data.length - 1
  const kclass = []
  let countNum = nClasses
  kclass[nClasses] = data[data.length - 1]
  kclass[0] = data[0]
  while (countNum > 1) {
    kclass[countNum - 1] = data[lower_class_limits[k][countNum] - 2]
    k = lower_class_limits[k][countNum] - 1
    countNum--
  }
  return kclass
}

function jenksWrapper(data, nClasses) {
  const dataCopy = data.slice()
  dataCopy.unshift(data[0])
  dataCopy.push(data[data.length - 1])
  return jenks(dataCopy, nClasses + 1).reverse().slice(1, nClasses + 1)
}

function tierForPosition(strPokemon, tierBreaks, tierIdx, tier, bestName) {
  if (tier <= 0) {
    if (tierIdx === 0 && bestName === 'Mega Rayquaza' && strPokemon.name === 'Mega Rayquaza') {
      return 'MRay'
    }
    let numS = 1 - tier
    if (strPokemon.rat > 1.15 * tierBreaks[tierIdx]) {
      numS += Math.floor((strPokemon.rat - tierBreaks[tierIdx]) / tierBreaks[tierIdx] / 0.15)
    }
    if (numS > 5) numS = 5
    return 'S'.repeat(numS)
  }
  return String.fromCharCode(
    'A'.charCodeAt(0) + tier + (tier >= 5 ? 5 - tier : -1),
  )
}

function buildTierBreaks(strPokemons, topCompare) {
  const bestMon = strPokemons[0].rat
  let n = strPokemons.findIndex((entry) => entry.rat <= topCompare * 0.5) - 1
  if (n < 0) n = strPokemons.length
  if (n > 250) n = 250
  let tierBreaks = jenksWrapper(strPokemons.map((entry) => entry.rat).slice(0, n), 5)
  let compareTier = tierBreaks.findIndex((entry) => entry < topCompare)
  let extraTiers = Math.max(
    compareTier,
    Math.floor((bestMon - topCompare) / topCompare / 0.1),
  )
  if (strPokemons[0].name === 'Mega Rayquaza') extraTiers += 1
  if (extraTiers >= 2) {
    if (compareTier !== -1) {
      n = strPokemons.findIndex((entry) => entry.rat <= tierBreaks[Math.min(compareTier + 2, 4)])
    }
    if (strPokemons[n].rat > topCompare * 0.75) {
      n = strPokemons.findIndex((entry) => entry.rat <= topCompare * 0.75)
    }
    if (n < 0) n = strPokemons.length
    tierBreaks = jenksWrapper(strPokemons.map((entry) => entry.rat).slice(0, n), 5 + extraTiers)
    compareTier = tierBreaks.findIndex((entry) => entry < topCompare)
  }

  let thisTierIdx = 0
  let thisTier = compareTier >= 2 ? 1 - compareTier : 0
  for (const strPokemon of strPokemons) {
    if (strPokemon.rat <= tierBreaks[thisTierIdx]) {
      thisTierIdx++
      thisTier++
    }
    strPokemon.tier = tierForPosition(
      strPokemon,
      tierBreaks,
      thisTierIdx,
      thisTier,
      strPokemons[0].name,
    )
  }
  return { tierBreaks, compareTier, bestMonName: strPokemons[0].name }
}

function tierForRating(rat, sortedEntries, tierBreaks, compareTier, bestMonName) {
  let thisTierIdx = 0
  let thisTier = compareTier >= 2 ? 1 - compareTier : 0
  const virtualPokemon = { rat, name: null }
  for (const entry of sortedEntries) {
    if (entry.rat <= rat) break
    if (entry.rat <= tierBreaks[thisTierIdx]) {
      thisTierIdx++
      thisTier++
    }
  }
  if (rat <= tierBreaks[thisTierIdx]) {
    thisTierIdx++
    thisTier++
  }
  return tierForPosition(virtualPokemon, tierBreaks, thisTierIdx, thisTier, bestMonName)
}

function getComparisonMon(strPokemons, type) {
  if (!Array.isArray(strPokemons) || strPokemons.length === 0) return 0
  const isMega = (form) => form === 'Mega' || form === 'MegaY' || form === 'MegaZ'
  const budget = strPokemons.find(
    (entry) =>
      entry.class === undefined &&
      !entry.shadow &&
      !isMega(entry.form) &&
      (entry.fm_type === type || entry.cm_type === type || type === 'Any' || !type),
  )
  return budget?.rat ?? strPokemons[strPokemons.length - 1].rat
}

function hiddenPowerTypes(filter) {
  if (filter === 'None') return []
  if (filter === 'Raid Boss') return ['Fighting']
  return POKEMON_TYPES.filter((type) => type !== 'Fairy' && type !== 'Normal')
}

function getRaidStats(pkmObj, tier = null) {
  if (!tier) {
    if (pkmObj.raid_tier) tier = pkmObj.raid_tier
    else {
      tier = 3
      if (pkmObj.class) tier = 5
      if (pkmObj.form === 'Mega' || pkmObj.form === 'MegaY' || pkmObj.form === 'MegaZ') tier = 4
      if (pkmObj.class && pkmObj.form === 'Mega') tier = 6
    }
  }
  const cpm = RAID_BOSS_CPM[tier]
  return {
    atk: (pkmObj.stats.baseAttack + 15) * Math.fround(cpm),
    def: (pkmObj.stats.baseDefense + 15) * Math.fround(cpm),
    hp: RAID_BOSS_HP[tier],
  }
}

function getPokemonStats(pkmObj) {
  return {
    atk: (pkmObj.stats.baseAttack + 15) * LEVEL_40_CPM,
    def: (pkmObj.stats.baseDefense + 15) * LEVEL_40_CPM,
    hp: Math.floor((pkmObj.stats.baseStamina + 15) * LEVEL_40_CPM),
  }
}

function getPokemonMoves(pkmObj, hiddenPowerFilter = 'Type-Match', shadowBaseIds = null) {
  if (!pkmObj.fm && !pkmObj.cm) return []
  let fast = pkmObj.fm.slice()
  let eliteFast = pkmObj.elite_fm ? pkmObj.elite_fm.slice() : []
  let charged = pkmObj.cm.slice()
  let eliteCharged = pkmObj.elite_cm ? pkmObj.elite_cm.slice() : []
  if (fast.includes('Hidden Power') || eliteFast.includes('Hidden Power')) {
    for (const type of hiddenPowerTypes(hiddenPowerFilter)) {
      if (fast.includes('Hidden Power')) fast.push(`Hidden Power ${type}`)
      if (eliteFast.includes('Hidden Power')) eliteFast.push(`Hidden Power ${type}`)
    }
  }
  const shadowOnlyCharged = []
  const pureOnlyCharged = []
  if (pkmObj.shadow) {
    pureOnlyCharged.push('Return')
  } else if (
    shadowBaseIds?.has(pkmObj.id) &&
    (pkmObj.form === 'Mega' || pkmObj.form === 'MegaY' || pkmObj.form === 'MegaZ')
  ) {
    pureOnlyCharged.push('Return')
  }
  if (pkmObj.form === 'S') {
    if (pkmObj.id === 249) {
      shadowOnlyCharged.push('Aeroblast Plus')
      pureOnlyCharged.push('Aeroblast Plus Plus')
    }
    if (pkmObj.id === 250) {
      shadowOnlyCharged.push('Sacred Fire Plus')
      pureOnlyCharged.push('Sacred Fire Plus Plus')
    }
  }
  if (Array.isArray(pkmObj.temp_cm)) for (const move of pkmObj.temp_cm) eliteCharged.push(move)
  if (Array.isArray(pkmObj.fm_add)) for (const move of pkmObj.fm_add) eliteFast.push(move)
  if (Array.isArray(pkmObj.cm_add)) for (const move of pkmObj.cm_add) eliteCharged.push(move)
  if (Array.isArray(pkmObj.fm_rem)) {
    fast = fast.filter((move) => !pkmObj.fm_rem.includes(move))
    eliteFast = eliteFast.filter((move) => !pkmObj.fm_rem.includes(move))
  }
  if (Array.isArray(pkmObj.cm_rem)) {
    charged = charged.filter((move) => !pkmObj.cm_rem.includes(move))
    eliteCharged = eliteCharged.filter((move) => !pkmObj.cm_rem.includes(move))
  }
  return [fast, charged, eliteFast, eliteCharged, pureOnlyCharged, shadowOnlyCharged]
}

function tierScore(tier) {
  if (tier === 'MRay') return 100
  if (/^S+$/.test(tier)) return 90 + tier.length
  if (tier === 'A') return 80
  if (tier === 'B') return 70
  if (tier === 'C') return 60
  if (tier === 'D') return 50
  if (tier === 'F') return 40
  throw new Error(`Unknown DialgaDex tier: ${tier}`)
}

function raidGradeLetter(tier) {
  const normalized = tier.toUpperCase()
  if (/^S+$/.test(normalized) || normalized === 'S+' || normalized === 'MRAY') return 'S'
  return { A: 'A', B: 'B', C: 'C', D: 'D', F: 'D' }[normalized]
}

function pvpNeedsXlCandy(stats, cp) {
  const cpAtLevel41 = Math.floor(
    ((stats.atk + 15) *
      Math.sqrt(stats.def + 15) *
      Math.sqrt(stats.hp + 15) *
      Math.pow(0.795300006866455, 2)) /
      10,
  )
  return cpAtLevel41 < cp + 150
}

function buildRaidTierModel(fastMoves, chargedMoves, jbPkm) {
  const shadowBaseIds = new Set()
  for (const entry of jbPkm) {
    if (entry.shadow && entry.form === activeForms(entry.id)[0]) shadowBaseIds.add(entry.id)
  }
  const pokemonMoves = (pkmObj, filter) => getPokemonMoves(pkmObj, filter, shadowBaseIds)

  function getMovesetYs(types, atk, fastMovesNames, chargedMovesNames, totalIncomingDps) {
    const allYs = []
    for (const fastName of fastMovesNames) {
      const fast = fastMoves.get(fastName)
      if (!fast) continue
      for (const chargedName of chargedMovesNames) {
        const charged = chargedMoves.get(chargedName)
        if (!charged) continue
        allYs.push(getSpecificY(types, atk, fast, charged, totalIncomingDps))
      }
    }
    return allYs
  }

  function getRaidBosses(hasType = null, weakToType = null) {
    const bosses = []
    for (const pkmObj of jbPkm) {
      if (!pkmObj.raid_tier || pkmObj.raid_tier < 4) continue
      if (hasType && !pkmObj.types.includes(hasType)) continue
      if (weakToType && getEffectivenessMultAgainst(weakToType, pkmObj.types) <= 1.01) continue
      bosses.push(pkmObj)
    }
    return bosses
  }

  function getTypeAffinity(type, versus = false) {
    let bosses
    if (type === 'Any') bosses = getRaidBosses()
    else if (versus) bosses = getRaidBosses(null, type)
    else bosses = getRaidBosses(type, null)
    if (bosses.length === 0) bosses = getRaidBosses()

    const avgEffectiveness = new Map()
    const avgYs = {}
    const avgStats = { atk: 0, def: 0, hp: 0 }
    for (const typeName of POKEMON_TYPES) {
      avgEffectiveness.set(typeName, 0)
      avgYs[typeName] = { y_num: 0, cm_num: 0 }
    }
    avgYs.Any = { y_num: 0, cm_num: 0 }
    avgYs.None = { y_num: 0, cm_num: 0 }

    for (const boss of bosses) {
      const effectiveness = effectivenessAgainstTypes(boss.types)
      for (const typeName of POKEMON_TYPES) {
        avgEffectiveness.set(
          typeName,
          avgEffectiveness.get(typeName) + effectiveness.get(typeName),
        )
      }
      const stats = getRaidStats(boss)
      avgStats.atk += stats.atk
      avgStats.def += stats.def
      avgStats.hp += stats.hp
      const moves = pokemonMoves(boss, 'Raid Boss')
      const winDps = stats.hp / (boss.raid_tier >= 4 ? 300 : 180)
      const bossYs = getMovesetYs(boss.types, stats.atk, moves[0], moves[1], winDps)
      const bossAvgY = getAvgY(bossYs)
      for (const typeName of Object.keys(bossAvgY)) {
        avgYs[typeName].y_num += bossAvgY[typeName].y_num
        avgYs[typeName].cm_num += bossAvgY[typeName].cm_num
      }
    }
    for (const typeName of POKEMON_TYPES) {
      avgEffectiveness.set(typeName, avgEffectiveness.get(typeName) / bosses.length)
    }
    for (const typeName of Object.keys(avgYs)) {
      avgYs[typeName].y_num /= bosses.length
      avgYs[typeName].cm_num /= bosses.length
    }
    avgStats.atk /= bosses.length
    avgStats.def /= bosses.length
    avgStats.hp /= bosses.length
    return { weakness: avgEffectiveness, enemy_ys: [avgYs], stats: avgStats }
  }

  function getEdps(dps, tdo, pkmObj, enemyParams) {
    const RESPAWN_TIME = 1
    const REJOIN_TIME = 10
    const RAID_PARTY_SIZE = 6
    const hp =
      enemyParams && enemyParams.stats && enemyParams.stats.hp
        ? enemyParams.stats.hp
        : 1_000_000_000
    const tof = tdo / dps
    const lives = hp / tdo
    const deaths = lives - 0.5
    const relobbies = deaths / RAID_PARTY_SIZE - 0.5
    const ttw =
      lives * tof + (deaths - relobbies) * RESPAWN_TIME + REJOIN_TIME * relobbies
    return hp / ttw
  }

  function bestForType(candidate, type, enemyParams) {
    const pkmObj = candidate.pkm
    const shadow = candidate.shadow
    const stats = getPokemonStats(pkmObj)
    const atk = shadow ? stats.atk * Math.fround(1.2) : stats.atk
    const def = shadow ? stats.def * Math.fround(0.8333333) : stats.def
    const hp = stats.hp
    const moves = pokemonMoves(pkmObj, 'All')
    if (moves.length !== 6) return { solo: null, party2: null }
    const [fast, charged, eliteFast, eliteChargedBase, pureOnlyCharged, shadowOnlyCharged] = moves
    let eliteCharged = eliteChargedBase.slice()
    if (shadow) eliteCharged = eliteCharged.concat(shadowOnlyCharged)
    else eliteCharged = eliteCharged.concat(pureOnlyCharged)
    const allFast = fast.concat(eliteFast)
    const allCharged = charged.concat(eliteCharged)
    const enemyDef = enemyParams.stats.def
    const enemyEffectiveness = enemyParams.weakness
    const effectiveness = effectivenessAgainstTypes(pkmObj.types)
    const enemyMovesetYs = enemyParams.enemy_ys

    const best = { solo: null, party2: null }
    for (const fastName of allFast) {
      const fastObj = fastMoves.get(fastName)
      if (!fastObj) continue
      const fastMult = enemyEffectiveness.get(fastObj.type)
      for (const chargedName of allCharged) {
        const chargedObj = chargedMoves.get(chargedName)
        if (!chargedObj) continue
        if (!(fastObj.type === type || chargedObj.type === type)) continue
        const chargedMult = enemyEffectiveness.get(chargedObj.type)
        const rating = {
          solo: { rat: 0, dps: 0, tdo: 0 },
          party2: { rat: 0, dps: 0, tdo: 0 },
        }
        for (const enemyYRaw of enemyMovesetYs) {
          const enemyY = avgYAgainst(enemyYRaw, effectiveness)
          for (const partySize of [1, 2]) {
            const dps = getDps(
              pkmObj.types,
              atk,
              def,
              hp,
              fastObj,
              chargedObj,
              fastMult,
              chargedMult,
              enemyDef,
              enemyY,
              partySize,
            )
            const tdo = getTdo(dps, hp, def, enemyY)
            const rat = getEdps(dps, tdo, pkmObj, enemyParams)
            const target = partySize === 1 ? rating.solo : rating.party2
            target.rat += rat
            target.dps += dps
            target.tdo += tdo
          }
        }
        const move = {
          fm: fastName,
          cm: chargedName,
          fm_is_elite: eliteFast.includes(fastName),
          cm_is_elite: eliteCharged.includes(chargedName),
          fm_type: fastObj.type,
          cm_type: chargedObj.type,
        }
        for (const partyKey of ['solo', 'party2']) {
          const target = rating[partyKey]
          const avg = {
            rat: target.rat / enemyMovesetYs.length,
            dps: target.dps / enemyMovesetYs.length,
            tdo: target.tdo / enemyMovesetYs.length,
            ...move,
          }
          if (!best[partyKey] || avg.rat > best[partyKey].rat) best[partyKey] = avg
        }
      }
    }
    return best
  }

  function buildCandidates() {
    const maxId = Math.max(...jbPkm.map((entry) => entry.id))
    const candidates = []
    for (let id = 1; id <= maxId; id++) {
      const forms = activeForms(id)
      const base = jbPkm.find((entry) => entry.id === id && entry.form === forms[0])
      if (!base || !base.released) continue
      candidates.push({ pkm: base, shadow: false })
      if (base.shadow) candidates.push({ pkm: base, shadow: true })
      for (let index = 1; index < forms.length; index++) {
        const form = jbPkm.find((entry) => entry.id === id && entry.form === forms[index])
        if (!form || !form.released) continue
        candidates.push({ pkm: form, shadow: false })
        if (form.shadow) candidates.push({ pkm: form, shadow: true })
      }
    }
    return candidates
  }

  function pickBestType(typeEntries) {
    if (!typeEntries || typeEntries.length === 0) return null
    const sorted = [...typeEntries].sort(
      (a, b) =>
        tierScore(b.tier) - tierScore(a.tier) ||
        b.rat - a.rat ||
        POKEMON_TYPES.indexOf(a.type) - POKEMON_TYPES.indexOf(b.type),
    )
    const winner = sorted[0]
    const bestGrade = raidGradeLetter(winner.tier)
    const sameGrade = sorted.filter((entry) => raidGradeLetter(entry.tier) === bestGrade)
    const entries = (['S', 'A', 'B'].includes(bestGrade) ? sameGrade : [winner]).map((entry) => ({
      type: entry.type,
      tier: entry.tier,
    }))
    return { tier: winner.tier, entries }
  }

  function rankRaidTiers(announcedCandidates) {
    const candidates = buildCandidates()
    log(`Raid tiers: ${candidates.length} released candidates, ${announcedCandidates.length} announced`)
    const releasedByParty = new Map()
    const announcedByParty = new Map()
    const partyKeys = ['solo', 'party2']

    for (const [searchIndex, type] of POKEMON_TYPES.entries()) {
      const enemyParams = getTypeAffinity(type, true)
      const entriesByParty = { solo: [], party2: [] }

      for (const candidate of candidates) {
        const result = bestForType(candidate, type, enemyParams)
        for (const partyKey of partyKeys) {
          const best = result[partyKey]
          if (!best || !(best.rat > 0)) continue
          entriesByParty[partyKey].push({
            id: candidate.pkm.id,
            name: candidate.pkm.name,
            form: candidate.pkm.form,
            shadow: candidate.shadow,
            class: candidate.pkm.class,
            rat: best.rat,
            dps: best.dps,
            tdo: best.tdo,
            fm: best.fm,
            cm: best.cm,
            fm_is_elite: best.fm_is_elite,
            cm_is_elite: best.cm_is_elite,
            fm_type: best.fm_type,
            cm_type: best.cm_type,
          })
        }
      }

      const breakInfoByParty = {}
      for (const partyKey of partyKeys) {
        const entries = entriesByParty[partyKey]
        entries.sort((a, b) => (a.rat > b.rat ? 1 : a.rat < b.rat ? -1 : 0))
        entries.reverse()
        if (entries.length === 0) {
          breakInfoByParty[partyKey] = { hasPool: false }
          continue
        }
        const topCompare = getComparisonMon(entries, type)
        const breaks = buildTierBreaks(entries, topCompare)
        breakInfoByParty[partyKey] = {
          hasPool: true,
          sortedEntries: entries,
          tierBreaks: breaks.tierBreaks,
          compareTier: breaks.compareTier,
          bestMonName: breaks.bestMonName,
        }
        for (const entry of entries) {
          const key = `${entry.id}|${entry.form}|${entry.shadow ? 'shadow' : 'normal'}`
          if (!releasedByParty.has(key)) releasedByParty.set(key, { solo: [], party2: [] })
          releasedByParty.get(key)[partyKey].push({
            type,
            tier: entry.tier,
            rat: entry.rat,
            fm: entry.fm,
            cm: entry.cm,
            fm_is_elite: entry.fm_is_elite,
            cm_is_elite: entry.cm_is_elite,
          })
        }
      }

      for (const candidate of announcedCandidates) {
        const result = bestForType(candidate, type, enemyParams)
        for (const partyKey of partyKeys) {
          const best = result[partyKey]
          const info = breakInfoByParty[partyKey]
          if (!best || !(best.rat > 0) || !info.hasPool) continue
          const tier = tierForRating(
            best.rat,
            info.sortedEntries,
            info.tierBreaks,
            info.compareTier,
            info.bestMonName,
          )
          const key = `${candidate.pkm.id}|${candidate.pkm.form}`
          if (!announcedByParty.has(key)) announcedByParty.set(key, { solo: [], party2: [] })
          announcedByParty.get(key)[partyKey].push({
            type,
            tier,
            rat: best.rat,
            fm: best.fm,
            cm: best.cm,
            fm_is_elite: best.fm_is_elite,
            cm_is_elite: best.cm_is_elite,
          })
        }
      }
      if ((searchIndex + 1) % 6 === 0) {
        log(`Raid tiers: ${searchIndex + 1}/${POKEMON_TYPES.length} types`)
      }
    }

    const summarize = (sourceMap) => {
      const result = new Map()
      for (const [key, byParty] of sourceMap) {
        const solo = pickBestType(byParty.solo)
        const party2 = pickBestType(byParty.party2)
        if (solo || party2) result.set(key, { solo, party2 })
      }
      return result
    }
    return {
      released: summarize(releasedByParty),
      announced: summarize(announcedByParty),
    }
  }

  return { rankRaidTiers }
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

  const pvpStatsById = new Map(
    pvpGm.pokemon.filter((entry) => entry.baseStats).map((entry) => [entry.speciesId, entry.baseStats]),
  )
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
  const releasedByPvpoke = new Set()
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
    if (pvpEntry.released && !dialgaEntry.released) {
      releasedByPvpoke.add(`${dialgaEntry.id}:${dialgaEntry.form}`)
    }
    if (!dialgaEntry.released && !pvpEntry.released && !isMaxAvailable) continue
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

  const hiddenPowerMove = dialgaFm.find((move) => move.name === 'Hidden Power')
  if (hiddenPowerMove) hiddenPowerMove.type = 'None'
  const fastMoveMap = moveMap(dialgaFm)
  const chargedMoveMap = moveMap(dialgaCm)
  const jbPkm = dialgaPkm
    .filter((entry) => activeForms(entry.id).includes(entry.form))
    .map((entry) =>
      releasedByPvpoke.has(`${entry.id}:${entry.form}`) ? { ...entry, released: true } : entry,
    )
  for (const entry of announcedMegas) {
    if (!jbPkm.some((existing) => existing.id === entry.id && existing.form === entry.form)) {
      jbPkm.push(entry)
    }
  }
  const { rankRaidTiers } = buildRaidTierModel(fastMoveMap, chargedMoveMap, jbPkm)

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
      dynamaxSlug: null,
      gigantamaxSlug: null,
    }
    if (dynamaxSlugs.has(slug)) {
      state.dynamax = true
      state.dynamaxSlug ??= slug
    }
    if (gigantamaxSlugs.has(slug)) {
      state.gigantamax = true
      state.gigantamaxSlug ??= slug
    }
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
      _dialgaId: entry.id,
      _dialgaForm: entry.form,
    }
    if (!megaByDex.has(entry.id)) megaByDex.set(entry.id, [])
    megaByDex.get(entry.id).push(item)
  }
  for (const entry of dialgaPkm) addMega(entry, false)
  for (const entry of announcedMegas) addMega(entry, true)
  for (const list of megaByDex.values()) {
    list.sort((a, b) => Number(a.announced) - Number(b.announced) || a.name.localeCompare(b.name))
  }

  // Raid tiers per attack type and party size, ported from DialgaDex.
  const announcedCandidates = []
  for (const list of megaByDex.values()) {
    for (const mega of list) {
      if (!mega.announced) continue
      const entry = jbPkm.find(
        (candidate) =>
          candidate.id === mega._dialgaId && candidate.form === mega._dialgaForm,
      )
      if (entry) announcedCandidates.push({ pkm: entry, shadow: false })
    }
  }
  const raidRanking = rankRaidTiers(announcedCandidates)
  function finalizeRaid(source, key) {
    const result = source.get(key)
    if (!result?.solo || !result.party2) return null
    return { ...result.solo, party2: result.party2 }
  }
  for (const list of megaByDex.values()) {
    for (const mega of list) {
      const key = `${mega._dialgaId}|${mega._dialgaForm}`
      mega.raid = mega.announced
        ? finalizeRaid(raidRanking.announced, key)
        : finalizeRaid(raidRanking.released, `${key}|normal`)
      delete mega._dialgaId
      delete mega._dialgaForm
    }
  }

  // PvP payload helper.
  function pvpPayload(pvpId) {
    if (!pvpId) return null
    const stats = pvpStatsById.get(pvpId)
    if (!stats) throw new Error(`Missing PvP base stats for ${pvpId}`)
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
        xl: pvpNeedsXlCandy(stats, league.cp),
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
    const raidKey = `${card.dialga.id}|${card.dialga.form}`
    const raid = finalizeRaid(raidRanking.released, `${raidKey}|normal`)
    const shadowPvpId = shadowByBase.get(card.pvpId) ?? null
    const shadowRaid = card.dialga.shadow
      ? finalizeRaid(raidRanking.released, `${raidKey}|shadow`)
      : null
    const megas = card.dialga.form === 'Normal' ? (megaByDex.get(card.dialga.id) ?? []) : []
    const maxState = maxByCardKey.get(`${card.dialga.id}:${card.dialga.form}`) ?? null
    const max = maxState
      ? {
          dynamax: maxState.dynamax,
          gigantamax: maxState.gigantamax,
          attack: maxState.attack,
          tank: maxState.tank,
          hubUrl: maxState.gigantamaxSlug
            ? `${HUB_BASE}/pokemon/${maxState.gigantamaxSlug}`
            : maxState.dynamaxSlug
              ? `${HUB_BASE}/pokemon/${maxState.dynamaxSlug}`
              : null,
        }
      : null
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
      evolvesFromKey: null,
      evolvesToKeys: [],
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

  // Evolution direction from PvPoke's family graph.
  const familyByPvpId = new Map()
  for (const entry of pvpGm.pokemon) {
    if (entry.family?.id) familyByPvpId.set(entry.speciesId, entry.family)
  }
  const outputByPvpId = new Map(outputCards.map((card) => [card.key, card]))
  const familyIdByKey = new Map()
  const originalParentByKey = new Map()
  const originalChildrenByKey = new Map()
  const cardsByFamily = new Map()
  for (const card of outputCards) {
    const family = familyByPvpId.get(card.key)
    if (!family?.id) continue
    if (!cardsByFamily.has(family.id)) cardsByFamily.set(family.id, [])
    cardsByFamily.get(family.id).push(card)
    familyIdByKey.set(card.key, family.id)
    originalParentByKey.set(
      card.key,
      family.parent && outputByPvpId.has(family.parent) ? family.parent : null,
    )
    originalChildrenByKey.set(
      card.key,
      [...new Set((family.evolutions ?? []).filter((key) => key !== card.key && outputByPvpId.has(key)))],
    )
  }

  // PvPoke's parent field is occasionally stale; prefer a reciprocal parent
  // from the same family so evolution chains never point into another species.
  const reverseParents = new Map()
  for (const card of outputCards) {
    for (const childKey of originalChildrenByKey.get(card.key) ?? []) {
      if (!reverseParents.has(childKey)) reverseParents.set(childKey, [])
      reverseParents.get(childKey).push(card.key)
    }
  }
  for (const card of outputCards) {
    const originalParent = originalParentByKey.get(card.key) ?? null
    let parent = originalParent
    const parentListsCard = originalParent
      ? (originalChildrenByKey.get(originalParent) ?? []).includes(card.key)
      : false
    const parentFormMismatch = originalParent
      ? outputByPvpId.get(originalParent)?.formLabel !== card.formLabel
      : false
    const familyId = familyIdByKey.get(card.key)
    const candidates = (reverseParents.get(card.key) ?? []).filter(
      (key) =>
        key !== card.key &&
        (familyId === undefined || familyIdByKey.get(key) === familyId),
    )
    const matchingForm = candidates.find(
      (key) => outputByPvpId.get(key)?.formLabel === card.formLabel,
    )
    const siblingFormParent =
      originalParent && parentFormMismatch
        ? outputCards.find(
            (entry) =>
              entry.key !== card.key &&
              entry.dex === outputByPvpId.get(originalParent)?.dex &&
              entry.formLabel === card.formLabel &&
              familyIdByKey.get(entry.key) === familyId,
          )?.key ?? null
        : null
    if (!parentListsCard) {
      parent = matchingForm ?? siblingFormParent ?? candidates[0] ?? parent
    } else if (parentFormMismatch) {
      parent = matchingForm ?? siblingFormParent ?? parent
    }
    card.evolvesFromKey = parent
  }
  const derivedChildren = new Map()
  for (const card of outputCards) {
    if (!card.evolvesFromKey) continue
    if (!derivedChildren.has(card.evolvesFromKey)) derivedChildren.set(card.evolvesFromKey, [])
    derivedChildren.get(card.evolvesFromKey).push(card.key)
  }
  for (const card of outputCards) {
    card.evolvesToKeys = [
      ...new Set([
        ...(originalChildrenByKey.get(card.key) ?? []),
        ...(derivedChildren.get(card.key) ?? []),
      ]),
    ].filter(
      (key) =>
        key !== card.key &&
        outputByPvpId.has(key) &&
        outputByPvpId.get(key)?.evolvesFromKey === card.key,
    )
  }
  for (const card of outputCards) {
    const family = familyByPvpId.get(card.key)
    const members = family?.id ? cardsByFamily.get(family.id) ?? [] : []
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
