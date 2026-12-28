import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bestPvpLeague,
  gradeForRank,
  isViable,
  maxAttackVerdict,
  pvpVerdict,
  raidTierVerdict,
} from '../src/grades.ts'

test('grade thresholds cover top tier down to off-meta', () => {
  assert.equal(gradeForRank(1, 1000).letter, 'S')
  assert.equal(gradeForRank(30, 1000).letter, 'A')
  assert.equal(gradeForRank(100, 1000).letter, 'B')
  assert.equal(gradeForRank(250, 1000).letter, 'C')
  assert.equal(gradeForRank(500, 1000).letter, 'D')
})

test('raid tiers map to five UI grades', () => {
  assert.equal(raidTierVerdict('SSS').letter, 'S')
  assert.equal(raidTierVerdict('S').label, 'Top-tier raid attacker')
  assert.equal(raidTierVerdict('A').label, 'Strong raid attacker')
  assert.equal(raidTierVerdict('B').letter, 'B')
  assert.equal(raidTierVerdict('C').letter, 'C')
  assert.equal(raidTierVerdict('D').letter, 'D')
  assert.equal(raidTierVerdict('F').letter, 'D')
})

test('raid verdicts name the attack type when given', () => {
  assert.equal(raidTierVerdict('S', 'Grass').label, 'Top-tier Grass attacker')
  assert.equal(raidTierVerdict('A', 'Steel').label, 'Strong Steel attacker')
  assert.equal(raidTierVerdict('B', 'Bug').label, 'Good Bug attacker')
  assert.equal(raidTierVerdict('F', 'Normal').label, 'Not a raid pick for Normal')
})

test('raid and PvP verdicts read differently', () => {
  assert.equal(raidTierVerdict('A').label, 'Strong raid attacker')
  assert.equal(pvpVerdict(40, 1000).label, 'Strong meta')
  assert.equal(pvpVerdict(500, 1000).label, 'Off-meta')
})

test('best PvP league picks the lowest percentile', () => {
  const best = bestPvpLeague({
    great: { rank: 300, total: 1200 },
    ultra: { rank: 40, total: 800 },
    master: { rank: 100, total: 400 },
  })
  assert.equal(best?.league, 'ultra')
  assert.equal(best?.verdict.letter, 'A')
})

test('viable covers S, A and B only', () => {
  assert.equal(isViable(gradeForRank(1, 1000)), true)
  assert.equal(isViable(gradeForRank(100, 1000)), true)
  assert.equal(isViable(gradeForRank(250, 1000)), false)
  assert.equal(isViable(gradeForRank(900, 1000)), false)
})

test('max attacker verdicts use Hub tier when present and rank as fallback', () => {
  assert.equal(maxAttackVerdict(1, 'SS').letter, 'S')
  assert.equal(maxAttackVerdict(1, 'SS').label, 'Top Max attacker')
  assert.equal(maxAttackVerdict(1, 'S').letter, 'S')
  assert.equal(maxAttackVerdict(3, 'A').letter, 'A')
  assert.equal(maxAttackVerdict(3, 'A').label, 'Strong Max attacker')
  assert.equal(maxAttackVerdict(1).letter, 'S')
  assert.equal(maxAttackVerdict(9).letter, 'C')
})
