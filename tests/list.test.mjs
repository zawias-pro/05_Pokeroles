import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { isSearchActive, matchesQuery } from '../src/list.ts'

const data = JSON.parse(await readFile(new URL('../public/data/pokedex.json', import.meta.url), 'utf8'))
const byKey = new Map(data.cards.map((card) => [card.key, card]))

test('search needs at least two typed characters', () => {
  assert.equal(isSearchActive(''), false)
  assert.equal(isSearchActive('t'), false)
  assert.equal(isSearchActive('  t  '), false)
  assert.equal(isSearchActive('ta'), true)
  assert.equal(isSearchActive('caterpie'), true)
})

test('search matches by name, compact name and type across all cards', () => {
  const caterpie = byKey.get('caterpie')
  const tangrowth = byKey.get('tangrowth')
  assert.ok(caterpie)
  assert.ok(tangrowth)
  assert.equal(matchesQuery(caterpie, 'caterpie'), true)
  assert.equal(matchesQuery(caterpie, 'BUG'), true)
  assert.equal(matchesQuery(caterpie, 'tangrowth'), false)
  assert.equal(matchesQuery(tangrowth, 'tang'), true)
  assert.equal(data.cards.filter((card) => matchesQuery(card, 'caterpie')).length, 1)
})
