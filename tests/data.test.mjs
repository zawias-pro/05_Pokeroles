import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const data = JSON.parse(await readFile(new URL('../public/data/pokedex.json', import.meta.url), 'utf8'))
const byKey = new Map(data.cards.map((card) => [card.key, card]))

test('dataset has cards, three leagues and unique keys', () => {
  assert.ok(data.cards.length > 1000)
  assert.deepEqual(
    data.leagues.map((league) => league.id),
    ['great', 'ultra', 'master'],
  )
  assert.equal(byKey.size, data.cards.length)
})

test('Charizard has raid tiers, PvP history, megas and Max availability', () => {
  const card = byKey.get('charizard')
  assert.ok(card)
  assert.ok(card.raid.tier)
  assert.ok(card.raid.entries.length > 0)
  assert.ok(card.raid.entries.every((entry) => entry.type && entry.tier))
  assert.ok(card.raid.party2.tier)
  assert.ok(card.raid.party2.entries.length > 0)
  assert.ok(card.pvp.great.rank > 0)
  assert.ok(card.pvp.great.bestRank <= card.pvp.great.rank)
  assert.ok(/^\d{4}-\d{2}$/.test(card.pvp.great.bestMonth))
  assert.deepEqual(
    card.mega.map((mega) => mega.name),
    ['Mega Charizard X', 'Mega Charizard Y'],
  )
  assert.equal(card.max?.dynamax, true)
  assert.equal(card.max?.gigantamax, true)
})

test('Pokémon without damaging moves have no raid rating', () => {
  assert.equal(byKey.get('ditto').raid, null)
  assert.equal(byKey.get('smeargle').raid, null)
})

test('released PvPoke species missing from DialgaDex release flags are included', () => {
  const dudunsparce = byKey.get('dudunsparce')
  assert.ok(dudunsparce)
  assert.equal(dudunsparce.displayName, 'Dudunsparce (Two-Segment)')
  assert.equal(dudunsparce.form, 'Two')
  assert.ok(dudunsparce.pvp.great.rank > 0)
  assert.ok(dudunsparce.raid)
  assert.ok(byKey.get('dunsparce').evolvesToKeys.includes('dudunsparce'))
  const squawkabilly = byKey.get('squawkabilly')
  assert.ok(squawkabilly)
  assert.equal(squawkabilly.form, 'Green')
  assert.ok(squawkabilly.pvp.great.rank > 0)
})

test('announced megas are marked and projected in raid tiers', () => {
  const meganium = byKey.get('meganium')
  assert.ok(meganium)
  const mega = meganium.mega.find((item) => item.name === 'Mega Meganium')
  assert.ok(mega)
  assert.equal(mega.announced, true)
  assert.equal(mega.released, false)
  assert.ok(mega.raid.tier)
  assert.ok(mega.raid.entries.length > 0)
})

test('Max cards expose GO Hub URLs with Gigantamax preferred', () => {
  assert.equal(byKey.get('gengar')?.max?.hubUrl, 'https://db.pokemongohub.net/pokemon/94-Gigantamax')
  assert.equal(byKey.get('charizard')?.max?.hubUrl, 'https://db.pokemongohub.net/pokemon/6-Gigantamax')
  assert.equal(byKey.get('bulbasaur')?.max?.hubUrl, 'https://db.pokemongohub.net/pokemon/1-Dynamax')
  assert.equal(byKey.get('ditto')?.max, null)
})

test('raid tiers follow DialgaDex type-affinity ranking', () => {
  const tangrowth = byKey.get('tangrowth')
  assert.ok(tangrowth)
  assert.equal(tangrowth.raid.tier, 'B')
  assert.deepEqual(tangrowth.raid.entries, [{ type: 'Grass', tier: 'B' }])
  assert.match(tangrowth.shadow.raid.tier, /^S+$/)
  assert.deepEqual(tangrowth.shadow.raid.entries, [
    { type: 'Grass', tier: tangrowth.shadow.raid.tier },
  ])
  assert.equal(byKey.get('mewtwo').raid.entries.length, 1)
})

test('raid entries list every best-grade attack type separately', () => {
  const mega = byKey.get('mewtwo').mega.find((item) => item.name === 'Mega Mewtwo Y')
  assert.ok(mega)
  const types = mega.raid.entries.map((entry) => entry.type)
  assert.ok(types.length > 1)
  for (const type of ['Psychic', 'Ghost', 'Ice', 'Normal', 'Electric', 'Fighting']) {
    assert.ok(types.includes(type), `missing ${type} raid role`)
  }
  assert.ok(!types.includes('Fire'), 'lower-grade type should be omitted')
  assert.ok(mega.raid.entries.every((entry) => /^S+$/.test(entry.tier)))
})

test('shadow and regional forms carry separate PvP rankings and other form links', () => {
  const raichu = byKey.get('raichu')
  const alolan = byKey.get('raichu_alolan')
  assert.ok(raichu)
  assert.ok(alolan)
  assert.ok(raichu.otherForms.some((form) => form.key === 'raichu_alolan'))
  assert.ok(alolan.otherForms.some((form) => form.key === 'raichu'))

  const charizard = byKey.get('charizard')
  assert.ok(charizard.shadow?.raid?.tier)
  assert.ok(charizard.shadow?.pvp?.great?.rank > 0)
})

test('evolution links connect family species without duplicating same-dex forms', () => {
  const charizard = byKey.get('charizard')
  assert.deepEqual(
    charizard.evolutions.map((entry) => entry.displayName),
    ['Charmander', 'Charmeleon'],
  )
  const eevee = byKey.get('eevee')
  const eeveeNames = eevee.evolutions.map((entry) => entry.displayName)
  assert.ok(eeveeNames.includes('Vaporeon'))
  assert.ok(eeveeNames.includes('Sylveon'))
  const raichu = byKey.get('raichu')
  const raichuEvolutionNames = raichu.evolutions.map((entry) => entry.displayName)
  assert.ok(raichuEvolutionNames.includes('Pikachu'))
  assert.ok(raichuEvolutionNames.includes('Pichu'))
  assert.equal(raichuEvolutionNames.includes('Alolan Raichu'), false)
  const alolan = byKey.get('raichu_alolan')
  assert.ok(alolan.evolutions.some((entry) => entry.displayName === 'Pikachu'))
  assert.equal(raichu.evolvesFromKey, 'pikachu')
  assert.equal(alolan.evolvesFromKey, 'pikachu')
  assert.equal(alolan.formLabel, 'Alolan')
  assert.equal(charizard.evolvesFromKey, 'charmeleon')
  const vaporeon = byKey.get('vaporeon')
  assert.equal(eevee.evolvesFromKey, null)
  assert.equal(eevee.evolvesToKeys.length, 8)
  assert.ok(eevee.evolvesToKeys.includes('vaporeon'))
  assert.equal(vaporeon.evolvesFromKey, 'eevee')
  assert.deepEqual(vaporeon.evolvesToKeys, [])
  assert.equal(byKey.get('raticate').evolvesFromKey, 'rattata')
  assert.equal(byKey.get('carkol').evolvesFromKey, 'rolycoly')
  assert.equal(byKey.get('gastrodon').evolvesFromKey, 'shellos')
  assert.equal(byKey.get('goodra_hisuian').evolvesFromKey, 'sliggoo_hisuian')
  assert.ok(byKey.get('pikachu').evolvesToKeys.includes('raichu_alolan'))
})

test('evolution parent and child links are reciprocal', () => {
  for (const card of data.cards) {
    if (card.evolvesFromKey) {
      const parent = byKey.get(card.evolvesFromKey)
      assert.ok(parent, `missing parent ${card.evolvesFromKey}`)
      assert.ok(parent.evolvesToKeys.includes(card.key), `missing child ${card.key} on ${parent.key}`)
    }
    for (const childKey of card.evolvesToKeys) {
      const child = byKey.get(childKey)
      assert.ok(child, `missing child ${childKey}`)
      assert.equal(child.evolvesFromKey, card.key, `wrong parent ${child.evolvesFromKey} for ${childKey}`)
    }
  }
})

test('PvP history trends align with months and use valid grades', () => {
  assert.ok(Array.isArray(data.historyMonths))
  assert.ok(data.historyMonths.length > 60)
  const charizard = byKey.get('charizard')
  for (const league of ['great', 'ultra', 'master']) {
    const trend = charizard.pvp[league].trend
    assert.equal(trend.length, data.historyMonths.length)
    assert.match(trend, /^[SABCD-]+$/)
  }
  assert.match(charizard.shadow.pvp.great.trend, /^[SABCD-]+$/)
})

test('PvP leagues mark whether XL candy is needed', () => {
  assert.equal(byKey.get('azumarill').pvp.great.xl, true)
  const charizard = byKey.get('charizard')
  assert.equal(charizard.pvp.great.xl, false)
  assert.equal(charizard.pvp.ultra.xl, false)
  assert.equal(charizard.pvp.master.xl, true)
  assert.equal(charizard.shadow.pvp.master.xl, true)
})

test('no gym defender data is present', () => {
  const sample = JSON.stringify(byKey.get('blissey'))
  assert.equal(sample.includes('gym'), false)
})
