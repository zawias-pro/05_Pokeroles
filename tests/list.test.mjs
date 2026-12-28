import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { filterCards, matchesQuery, viableFlags } from '../src/list.ts'

const data = JSON.parse(await readFile(new URL('../public/data/pokedex.json', import.meta.url), 'utf8'))
const byKey = new Map(data.cards.map((card) => [card.key, card]))

test('default Top picks hides irrelevant cards and sorts best grades first', () => {
  const top = filterCards(data.cards, 'top', true)
  assert.ok(top.length > 0)
  assert.ok(top.length < data.cards.length)
  assert.ok(top.some((card) => card.key === 'tangrowth'))
  assert.equal(top.some((card) => card.key === 'caterpie'), false)
  const flags = top.map((card) => viableFlags(card, true).scores.top)
  assert.equal(flags.every((score) => score !== null), true)
  assert.deepEqual(
    [...flags].sort((a, b) => a - b),
    flags,
  )
})

test('category chips include shadow viability and All keeps the full dex', () => {
  const shadow = filterCards(data.cards, 'shadow', true)
  assert.ok(shadow.some((card) => card.key === 'tangrowth'))
  assert.ok(shadow.every((card) => viableFlags(card, true).shadow))
  const all = filterCards(data.cards, 'all', true)
  assert.equal(all.length, data.cards.length)
  assert.deepEqual(
    all.map((card) => card.dex),
    data.cards.map((card) => card.dex),
  )
})

test('search matches every card regardless of the active filter', () => {
  const caterpie = byKey.get('caterpie')
  assert.ok(caterpie)
  assert.equal(matchesQuery(caterpie, 'caterpie'), true)
  assert.equal(matchesQuery(caterpie, 'BUG'), true)
  assert.equal(matchesQuery(caterpie, 'tangrowth'), false)
})
