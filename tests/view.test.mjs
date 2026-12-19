// Tests for the pure functions of the view (node --test). Loads the source file in an isolated context.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../web/org-chart-view.js', import.meta.url), 'utf8')
const ctx = {}
vm.createContext(ctx)
vm.runInContext(source + '\nthis.api = { aocLang, aocT, aocInitials, aocAgo, aocState, aocLabel, aocAllIds, aocLines, aocTip, aocWarnings, aocProblem, aocErrors, aocClosePanel, aocTeamCounts, aocTeamTitle, createOrgChart, AOC_CSS, AOC_I18N }', ctx)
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

// Renders the component once with fixed state: [data, error, focus, ...] in useState order.
function renderWith(state, refs) {
  const elements = []
  const setters = []
  let i = 0
  let r = 0
  const React = {
    createElement: (type, props, ...children) => { const el = { type, props, children }; elements.push(el); return el },
    useState: (v) => { const k = i++; const set = (x) => setters.push([k, x]); return [k in state ? state[k] : v, set] },
    useEffect: () => {},
    useLayoutEffect: () => {},
    useRef: () => refs[r++] || { current: null },
  }
  const tree = api.createOrgChart(React)({ load: () => Promise.resolve({}) })
  return { tree, elements, setters }
}

const CHART = { owner: null, main: { id: 'default', name: 'Atlas', role: '' },
  teams: [{ id: 'all', kind: 'all', agents: [{ id: 'ada', name: 'Ada', role: '' }] }], warnings: null }

test('the close button gives focus back to the agent node, like Escape (WCAG 2.4.3)', () => {
  const focused = []
  const nodeEl = { focus: () => focused.push('ada') }
  const treeEl = { querySelector: (sel) => (sel === '[data-agent="ada"]' ? nodeEl : null) }
  // useState order: data, error, focus. useRef order: tree, panel.
  const { elements, setters } = renderWith({ 0: { chart: CHART, settings: {} }, 2: 'ada' }, [{ current: treeEl }, { current: null }])
  const panel = elements.find((el) => el.props && typeof el.props.onClose === 'function')
  assert.ok(panel, 'panel rendered for the selected agent')
  panel.props.onClose()
  assert.deepEqual(setters, [[2, null]])
  assert.deepEqual(focused, ['ada'])
})

test('closing the panel with no node to return to does not throw', () => {
  const calls = []
  api.aocClosePanel(null, 'ada', (x) => calls.push(x))
  api.aocClosePanel({ querySelector: () => null }, 'ada', (x) => calls.push(x))
  assert.deepEqual(calls, [null, null])
})

test('server problems arrive as codes and are written in the page language', () => {
  assert.equal(api.aocProblem({ code: 'board_not_found', board: 'nope' }, pt), 'Quadro "nope" não encontrado.')
  assert.equal(api.aocProblem({ code: 'board_not_found', board: 'nope' }, en), 'Board "nope" not found.')
  assert.equal(api.aocProblem({ code: 'language_invalid', value: 'es', allowed: ['en', 'pt-BR', 'auto'] }, pt),
    'O idioma "es" não é um de en, pt-BR, auto; usando en.')
  assert.equal(api.aocProblem({ code: 'team_invalid', index: 0 }, pt), 'A equipe 1 precisa de nome e de lista de membros; ignorada.')
  assert.equal(api.aocProblem('legacy text', pt), 'legacy text')
  assert.equal(api.aocProblem({ code: 'something_new' }, pt), 'something_new')
})

test('every problem code the server sends has a Portuguese text different from the English one', () => {
  const samples = [
    { code: 'board_not_found', board: 'b' }, { code: 'board_unreadable', board: 'b' },
    { code: 'sessions_unreadable', profiles: ['ada'] }, { code: 'main_agent_invalid', value: 'x', fallback: 'default' },
    { code: 'board_invalid', value: 'x' }, { code: 'language_invalid', value: 'es', allowed: ['en'] },
    { code: 'teams_not_list' }, { code: 'team_invalid', index: 0 }, { code: 'team_bad_members', index: 0, team: 'R' },
    { code: 'teams_truncated', max: 50 },
  ]
  for (const p of samples) {
    assert.notEqual(api.aocProblem(p, en), p.code, p.code + ' has an English text')
    assert.notEqual(api.aocProblem(p, pt), api.aocProblem(p, en), p.code + ' is translated')
  }
})

test('board and session errors of an answer are translated, old string answers still show', () => {
  assert.deepEqual([...api.aocErrors({ errors: [{ code: 'board_not_found', board: 'nope' }],
    sessions_error: { code: 'sessions_unreadable', profiles: ['ada', 'grace'] } }, pt)],
  ['Quadro "nope" não encontrado.', 'Não consegui ler as sessões de: ada, grace'])
  assert.deepEqual([...api.aocErrors({ error: 'board not found: x' }, pt)], ['board not found: x'])
  assert.deepEqual([...api.aocErrors({ errors: [], sessions_error: null }, pt)], [])
  assert.deepEqual([...api.aocErrors(null, pt)], [])
})

test('settings warnings translate the setting problems too', () => {
  const w = api.aocWarnings({ settings: [{ code: 'team_invalid', index: 1 }] }, pt)
  assert.deepEqual([...w], ['A equipe 2 precisa de nome e de lista de membros; ignorada.'])
})

test('team counts in the settings box count only who was placed in the tree', () => {
  const settings = { teams: [{ name: 'Research', members: ['ada', 'grace', 'ghost', 'ada'] }, { name: 'Ops', members: ['linus'] }] }
  const chart = { teams: [{ kind: 'team', agents: [{ id: 'ada' }, { id: 'grace' }] }, { kind: 'team', agents: [{ id: 'linus' }] },
    { kind: 'other', agents: [{ id: 'x' }] }] }
  assert.deepEqual([...api.aocTeamCounts(settings, chart)], ['Research (2)', 'Ops (1)'])
  assert.deepEqual([...api.aocTeamCounts(settings, null)], ['Research (4)', 'Ops (1)'])
})

test('node text keeps the theme text contrast: light lit tint, no opacity, no dimmed text (WCAG 1.4.3)', () => {
  const css = api.AOC_CSS
  const lit = css.match(/\.aoc-node\.aoc-lit\{[^}]*background:color-mix\(in srgb,var\(--aoc-accent\) (\d+)%/)
  assert.ok(lit, 'lit node has an accent tint')
  assert.ok(Number(lit[1]) <= 5, 'lit tint at most 5% (12% took Nous Blue text to 4.24:1)')
  assert.doesNotMatch(css, /\.aoc-node[^{]*\{[^}]*opacity:/, 'no opacity on nodes')
  for (const cls of ['aoc-name', 'aoc-role', 'aoc-task', 'aoc-badges']) {
    const rule = css.match(new RegExp('\\.' + cls + '\\{[^}]*\\}'))
    assert.ok(rule, cls + ' rule exists')
    assert.doesNotMatch(rule[0], /aoc-dim/, cls + ' uses the text color')
  }
})

test('header controls (board, interactions, settings) use the text color, not the dimmed one (WCAG 1.4.3)', () => {
  const rule = api.AOC_CSS.match(/\.aoc-controls\{[^}]*\}/)
  assert.ok(rule, 'aoc-controls rule exists')
  assert.doesNotMatch(rule[0], /aoc-dim/, 'Nous Blue grey gave 3.73:1')
  assert.doesNotMatch(api.AOC_CSS, /\.aoc-controls[^{]*\{[^}]*opacity:/, 'no opacity on the controls')
})
