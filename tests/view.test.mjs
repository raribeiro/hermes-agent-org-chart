// Tests for the pure functions of the view (node --test). Loads the source file in an isolated context.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../web/org-chart-view.js', import.meta.url), 'utf8')
const ctx = {}
vm.createContext(ctx)
vm.runInContext(source + '\nthis.api = { aocLang, aocT, aocInitials, aocAgo, aocState, aocLabel, aocAllIds, aocLines, aocTip, aocWarnings, aocTeamTitle, createOrgChart, AOC_CSS, AOC_I18N }', ctx)
const api = ctx.api
const en = api.aocT('en')
const pt = api.aocT('pt-BR')

test('language: setting wins, auto follows the browser, English otherwise', () => {
  assert.equal(api.aocLang('pt-BR', 'en-US'), 'pt-BR')
  assert.equal(api.aocLang('en', 'pt-BR'), 'en')
  assert.equal(api.aocLang('auto', 'pt-PT'), 'pt-BR')
  assert.equal(api.aocLang('auto', 'de-DE'), 'en')
  assert.equal(api.aocLang(undefined, 'pt-BR'), 'en')
})

test('every English key has a Portuguese translation and vice versa', () => {
  const a = Object.keys(api.AOC_I18N.en).sort()
  const b = Object.keys(api.AOC_I18N['pt-BR']).sort()
  assert.deepEqual(b, a)
})

test('translation falls back to English, then to the key', () => {
  assert.equal(api.aocT('xx')('title'), 'Agent Org Chart')
  assert.equal(en('no-such-key'), 'no-such-key')
  assert.equal(pt('working', 3), '3 trabalhando agora')
})

test('initials', () => {
  assert.equal(api.aocInitials('Ada'), 'AD')
  assert.equal(api.aocInitials('Grace Hopper'), 'GH')
  assert.equal(api.aocInitials(''), '?')
})

test('time ago', () => {
  assert.equal(api.aocAgo(1000, 1030, en), 'just now')
  assert.equal(api.aocAgo(1000, 1000 + 5 * 60, en), '5 min ago')
  assert.equal(api.aocAgo(1000, 1000 + 130 * 60, en), '2 h 10 min ago')
  assert.equal(api.aocAgo(1000, 1000 + 120 * 60, pt), 'há 2 h')
  assert.equal(api.aocAgo(null, 5, en), '')
})

test('lit with a running card or a turn in progress', () => {
  const st = api.aocState({
    working: { ada: [{ id: 't_1', title: 'X', since: 1 }] },
    sessions: { default: [{ channel: 'desktop', title: 'Plan', since: 2 }] },
    queued: { grace: 2 }, blocked: { linus: 1 },
  })
  assert.equal(st('ada').lit, true)
  assert.equal(st('default').lit, true)
  assert.equal(st('default').activities.length, 1)
  assert.equal(st('grace').lit, false)
  assert.equal(st('grace').queued, 2)
  assert.equal(st('linus').blocked, 1)
  assert.equal(api.aocState(null)('x').lit, false)
})

test('activity labels never show more than channel and title', () => {
  assert.equal(api.aocLabel({ id: 't_1', title: 'Card' }, en), 'Card')
  assert.equal(api.aocLabel({ channel: 'desktop', title: 'Plan' }, en), 'Chat on Desktop: Plan')
  assert.equal(api.aocLabel({ channel: 'telegram', title: null }, pt), 'Conversa no Telegram')
  assert.equal(api.aocLabel({ channel: 'cron', title: 'Daily' }, en), 'Scheduled routine: Daily')
  assert.equal(api.aocLabel({ channel: 'weird', title: null }, en), 'Session in progress')
})

test('ids of the tree', () => {
  const chart = { owner: { id: '@owner' }, main: { id: 'default' }, teams: [{ agents: [{ id: 'a' }, { id: 'b' }] }] }
  assert.deepEqual([...api.aocAllIds(chart)], ['@owner', 'default', 'a', 'b'])
  assert.deepEqual([...api.aocAllIds({ owner: null, main: { id: 'default' }, teams: [] })], ['default'])
})

test('interaction lines: none, the focused agent, or all', () => {
  const list = [{ from: 'a', to: 'b', n: 1 }, { from: 'c', to: 'd', n: 2 }]
  assert.equal(api.aocLines(list, null, false).length, 0)
  assert.deepEqual(api.aocLines(list, 'b', false).map((l) => l.from), ['a'])
  assert.equal(api.aocLines(list, null, true).length, 2)
})

test('tooltip', () => {
  const st = api.aocState({ working: { ada: [{ id: 't_1', title: 'Docs', since: 0 }] }, queued: { ada: 1 } })('ada')
  assert.equal(api.aocTip({ name: 'Ada', role: 'Data engineer' }, st, 60, en), 'Ada · Data engineer\nWorking on: Docs (t_1, 1 min ago)\nQueued: 1')
  const idle = api.aocState({})('x')
  assert.equal(api.aocTip({ name: 'X' }, idle, 0, en), 'X\nNo running card and no turn in progress')
})

test('warnings', () => {
  assert.deepEqual([...api.aocWarnings(null, en)], [])
  const w = api.aocWarnings({ main_missing: 'boss', unknown_members: ['x'], duplicates: ['y'], settings: ['bad'] }, en)
  assert.equal(w.length, 4)
  assert.match(w[0], /boss/)
})

test('team titles', () => {
  assert.equal(api.aocTeamTitle({ kind: 'other' }, en), 'Other agents')
  assert.equal(api.aocTeamTitle({ kind: 'other' }, pt), 'Outros agentes')
  assert.equal(api.aocTeamTitle({ kind: 'team', name: 'Research', icon: 'R' }, en), 'R Research')
})

test('the component renders without a DOM', () => {
  const calls = []
  const React = {
    createElement: (type, props, ...children) => { calls.push(type); return { type, props, children } },
    useState: (v) => [v, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: () => ({ current: null }),
  }
  const OrgChart = api.createOrgChart(React)
  const tree = OrgChart({ load: () => Promise.resolve({}) })
  assert.equal(tree.props.className, 'aoc-root')
  assert.ok(calls.includes('style'))
})

test('no hard-coded colors in the CSS', () => {
  assert.doesNotMatch(api.AOC_CSS, /#[0-9a-fA-F]{3,6}\b|rgb\(/)
})
