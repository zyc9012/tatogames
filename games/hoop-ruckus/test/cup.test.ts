import assert from 'node:assert/strict'
import { test } from 'node:test'

import { award, captain, enter, fixture, friends, offers, restore, todays, week, win, type Cup } from '../src/cup.ts'
import { Match } from '../src/simulation/match.ts'
import { homes, teams, type TeamId } from '../src/simulation/roster.ts'

const all = Object.keys(teams) as TeamId[]

test('every team can play a whole week against the other seven, ending at home', () => {
  for (const team of all) {
    for (const pick of [0, 1] as const) {
      let cup = enter(team, pick, 'scrappy', 5)
      const met: TeamId[] = []
      for (let day = 0; day < week; day++) {
        const { rival, court, level } = fixture(cup)
        met.push(rival)
        assert.equal(court, homes[day === week - 1 ? team : rival])
        assert.equal(level, day < week - 2 ? 'scrappy' : 'ruthless')

        // Whoever they play beside, the person keeps the same player and their own gear.
        cup = { ...cup, mate: friends(cup).at(-1)! }
        const match = new Match(todays(cup))
        const me = match.players[match.people[0]!]!
        assert.equal(me.traits.id, captain(cup))
        assert.deepEqual([me.gear, match.mate(me).gear], cup.gear)
        assert.equal(match.mate(me).traits.id, cup.mate)
        assert.equal(new Set(match.players.map(player => player.traits.id)).size, 4)

        cup = win(cup)
        if (day === week - 1) break
        assert.deepEqual(restore(JSON.parse(JSON.stringify(cup))), cup)
        const choice = offers(cup)
        assert.equal(new Set([...choice, ...cup.gear.flat()]).size, 3 + day)
        assert.deepEqual(offers(restore(JSON.parse(JSON.stringify(cup)))!), choice)
        cup = award(cup, choice[0]!, day < 3 ? 0 : 1)
        assert.deepEqual(restore(JSON.parse(JSON.stringify(cup))), cup)
      }
      assert.deepEqual([...met, team].sort(), [...all].sort())
      assert.deepEqual([cup.gear[0].length, cup.gear[1].length, cup.prize], [3, 3, false])
    }
  }
})

test('one win hands out one piece of gear, and nobody wears more than three', () => {
  let cup: Cup = enter('deep', 1, 'chill', 9)
  assert.equal(award(cup, 'kite', 0), cup)
  for (const id of ['kite', 'mitts', 'boots'] as const) cup = award(win(cup), id, 0)
  cup = win(cup)
  assert.equal(award(cup, 'socks', 0), cup)
  assert.deepEqual(award(cup, 'socks', 1).gear, [['kite', 'mitts', 'boots'], ['socks']])
})

test('a saved cup that could not have happened is refused', () => {
  const cup = award(win(win(enter('puddle', 0, 'chill', 3))), 'kite', 0)
  const good = { ...cup, gear: [['kite'], ['radio']] }
  assert.ok(restore(good))
  for (const bad of [
    null, 'cup', [], { ...good, team: 'toString' }, { ...good, pick: 2 }, { ...good, level: 'easy' }, { ...good, day: 7 }, { ...good, day: 1.5 },
    { ...good, seed: 'x' }, { ...good, prize: 1 }, { ...good, gear: [['kite']] }, { ...good, gear: [['kite'], ['kite']] },
    { ...good, gear: [['kite'], ['sword']] }, { ...good, gear: [['kite'], []] }, { ...good, gear: 'ab' }, { ...good, mate: 'otto' }, { ...good, mate: 'juno' },
  ]) assert.equal(restore(bad), null, JSON.stringify(bad))
})
