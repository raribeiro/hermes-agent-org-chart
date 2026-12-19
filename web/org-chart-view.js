// Agent Org Chart: the view shared by the web dashboard and Hermes Desktop.
// Single source; build.py wraps this file into dashboard/dist/index.js and desktop/plugin.js.
// No JSX and no imports: the host's React comes in through createOrgChart(React).

const AOC_POLL_MS = 10000

const AOC_I18N = {
  en: {
    title: 'Agent Org Chart',
    loading: 'Loading…',
    working: function (n) { return n + ' working now' },
    allQuiet: 'Everyone is idle right now',
    refresh: function (s) { return 'refreshes every ' + s + ' s' },
    board: 'Board',
    allBoards: 'All boards',
    showAll: 'Show all interactions (30 days)',
    settings: 'Settings',
    owner: 'Owner',
    mainAgent: 'Main agent',
    other: 'Other agents',
    agents: 'Agents',
    nOfWorking: function (n, total) { return n + ' of ' + total + ' working' },
    justNow: 'just now',
    minAgo: function (m) { return m + ' min ago' },
    hAgo: function (h, m) { return h + ' h' + (m ? ' ' + m + ' min' : '') + ' ago' },
    doing: 'Working on',
    idle: 'No running card and no turn in progress',
    queued: 'Queued',
    blocked: 'Blocked',
    nActive: function (n) { return n + ' in progress' },
    queuedShort: function (n) { return 'queue ' + n },
    blockedShort: function (n) { return 'blocked ' + n },
    workingNow: 'Working now: ',
    nothingNow: 'nothing right now',
    askedOf: 'Asked (30 days): ',
    askedBy: 'Asked by (30 days): ',
    nobody: 'nobody',
    details: function (name) { return 'Details for ' + name },
    close: 'Close',
    apiError: function (e) { return 'Could not read the org chart API: ' + e },
    boardNotFound: function (b) { return 'Board "' + b + '" not found.' },
    boardUnreadable: function (b) { return 'Could not read board "' + b + '".' },
    sessionsUnreadable: function (ids) { return 'Could not read the sessions of: ' + ids },
    badMainAgent: function (v, f) { return 'Main agent "' + v + '" is not a profile name; using "' + f + '".' },
    badBoard: function (v) { return 'Kanban board "' + v + '" is not a board name; using the active board.' },
    badLanguage: function (v, allowed) { return 'Language "' + v + '" is not one of ' + allowed + '; using en.' },
    badTeams: 'Teams must be a list of {name, members}; ignored.',
    badTeam: function (i) { return 'Team ' + i + ' needs a name and a members list; ignored.' },
    badMembers: function (name) { return 'Team "' + name + '": members that are not profile names were ignored.' },
    tooManyTeams: function (n) { return 'Only the first ' + n + ' teams are shown.' },
    chat: function (c) { return 'Chat on ' + c },
    cron: 'Scheduled routine',
    session: 'Session in progress',
    legend: 'Lights up whoever has a running Kanban card or a turn in progress in a session. Hover an agent to see what it is doing; click for details.',
    setupTitle: 'How this chart is set up',
    setupHow: 'Change these in Hermes Desktop (Capabilities, Plugins, Agent Org Chart, Settings) or in a terminal with: hermes plugins config agent-org-chart',
    setupOwner: 'Owner',
    setupMain: 'Main agent',
    setupBoard: 'Kanban board',
    setupTeams: 'Teams',
    setupLanguage: 'Language',
    none: 'none',
    activeBoard: 'active board',
    teamsNone: 'none (everyone under the main agent)',
    warnMain: function (id) { return 'Main agent "' + id + '" is not a profile; showing the default profile instead.' },
    warnUnknown: function (ids) { return 'Team members without a profile: ' + ids },
    warnDup: function (ids) { return 'Listed in more than one team (kept in the first): ' + ids },
  },
  'pt-BR': {
    title: 'Organograma dos agentes',
    loading: 'Carregando…',
    working: function (n) { return n + ' trabalhando agora' },
    allQuiet: 'Todos em silêncio agora',
    refresh: function (s) { return 'atualiza a cada ' + s + ' s' },
    board: 'Quadro',
    allBoards: 'Todos os quadros',
    showAll: 'Mostrar todas as interações (30 dias)',
    settings: 'Configuração',
    owner: 'Dono',
    mainAgent: 'Agente principal',
    other: 'Outros agentes',
    agents: 'Agentes',
    nOfWorking: function (n, total) { return n + ' de ' + total + ' trabalhando' },
    justNow: 'agora há pouco',
    minAgo: function (m) { return 'há ' + m + ' min' },
    hAgo: function (h, m) { return 'há ' + h + ' h' + (m ? ' ' + m + ' min' : '') },
    doing: 'Trabalhando',
    idle: 'Sem cartão em execução nem conversa em andamento',
    queued: 'Na fila',
    blocked: 'Bloqueados',
    nActive: function (n) { return n + ' em andamento' },
    queuedShort: function (n) { return 'fila ' + n },
    blockedShort: function (n) { return 'bloqueado ' + n },
    workingNow: 'Trabalhando agora: ',
    nothingNow: 'nada agora',
    askedOf: 'Pediu a (30 dias): ',
    askedBy: 'Recebeu de (30 dias): ',
    nobody: 'ninguém',
    details: function (name) { return 'Detalhes de ' + name },
    close: 'Fechar',
    apiError: function (e) { return 'Não consegui ler a API do organograma: ' + e },
    boardNotFound: function (b) { return 'Quadro "' + b + '" não encontrado.' },
    boardUnreadable: function (b) { return 'Não consegui ler o quadro "' + b + '".' },
    sessionsUnreadable: function (ids) { return 'Não consegui ler as sessões de: ' + ids },
    badMainAgent: function (v, f) { return 'O agente principal "' + v + '" não é um nome de perfil; usando "' + f + '".' },
    badBoard: function (v) { return 'O quadro "' + v + '" não é um nome de quadro; usando o quadro ativo.' },
    badLanguage: function (v, allowed) { return 'O idioma "' + v + '" não é um de ' + allowed + '; usando en.' },
    badTeams: 'Equipes precisa ser uma lista de {name, members}; ignorado.',
    badTeam: function (i) { return 'A equipe ' + i + ' precisa de nome e de lista de membros; ignorada.' },
    badMembers: function (name) { return 'Equipe "' + name + '": membros que não são nomes de perfil foram ignorados.' },
    tooManyTeams: function (n) { return 'Só as primeiras ' + n + ' equipes aparecem.' },
    chat: function (c) { return 'Conversa no ' + c },
    cron: 'Rotina agendada',
    session: 'Sessão em andamento',
    legend: 'Acende quem tem cartão em execução no Kanban ou turno em andamento numa sessão. Passe o mouse num agente para ver o que ele está fazendo; clique para os detalhes.',
    setupTitle: 'Como este organograma está configurado',
    setupHow: 'Mude no Hermes Desktop (Capabilities, Plugins, Agent Org Chart, Settings) ou no terminal com: hermes plugins config agent-org-chart',
    setupOwner: 'Dono',
    setupMain: 'Agente principal',
    setupBoard: 'Quadro do Kanban',
    setupTeams: 'Equipes',
    setupLanguage: 'Idioma',
    none: 'nenhum',
    activeBoard: 'quadro ativo',
    teamsNone: 'nenhuma (todos sob o agente principal)',
    warnMain: function (id) { return 'O agente principal "' + id + '" não é um perfil; mostrando o perfil default.' },
    warnUnknown: function (ids) { return 'Membros de equipe sem perfil: ' + ids },
    warnDup: function (ids) { return 'Em mais de uma equipe (ficou na primeira): ' + ids },
  },
}

// Language of the page: the setting, or with "auto" the browser/app language (pt* -> pt-BR), else English.
function aocLang(setting, navLang) {
  if (setting === 'pt-BR' || setting === 'en') return setting
  if (setting === 'auto' && /^pt\b/i.test(String(navLang || ''))) return 'pt-BR'
  return 'en'
}

function aocT(lang) {
  const dict = AOC_I18N[lang] || AOC_I18N.en
  return function t(key) {
    const v = dict[key] !== undefined ? dict[key] : AOC_I18N.en[key]
    if (typeof v === 'function') return v.apply(null, Array.prototype.slice.call(arguments, 1))
    return v === undefined ? key : v
  }
}

function aocInitials(name) {
  const parts = String(name || '?').trim().split(/\s+/)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)
  return (letters || '?').toUpperCase()
}

function aocAgo(since, now, t) {
  if (since == null || now == null) return ''
  const min = Math.max(0, Math.floor((now - since) / 60))
  if (min < 1) return t('justNow')
  if (min < 60) return t('minAgo', min)
  return t('hAgo', Math.floor(min / 60), min % 60)
}

// Per-agent state from the API answer: lit (running card or turn in progress), activities, queue, blocked.
function aocState(data) {
  const working = (data && data.working) || {}
  const sessions = (data && data.sessions) || {}
  const queued = (data && data.queued) || {}
  const blocked = (data && data.blocked) || {}
  return function stateOf(id) {
    const cards = working[id] || []
    const turns = sessions[id] || []
    const activities = cards.concat(turns)
    return { lit: activities.length > 0, cards: cards, turns: turns, activities: activities, queued: queued[id] || 0, blocked: blocked[id] || 0 }
  }
}

// The owner (a person) asks, it does not run: never lit and no bulb.
const AOC_NO_STATE = { lit: false, cards: [], turns: [], activities: [], queued: 0, blocked: 0 }

const AOC_CHANNELS = { desktop: 'Desktop', local: 'Desktop', gui: 'Desktop', webapp: 'Desktop', tui: 'terminal', cli: 'terminal', oneshot: 'terminal',
  telegram: 'Telegram', discord: 'Discord', slack: 'Slack', whatsapp: 'WhatsApp', signal: 'Signal', matrix: 'Matrix', email: 'email',
  teams: 'Teams', imessage: 'iMessage', api_server: 'API' }

// Text for one activity: the card title, or the channel and the session title (never message content).
function aocLabel(a, t) {
  if (!a.channel) return a.title
  const title = a.title ? ': ' + a.title : ''
  if (a.channel === 'cron') return t('cron') + title
  const name = AOC_CHANNELS[a.channel]
  return (name ? t('chat', name) : t('session')) + title
}

function aocAllIds(chart) {
  if (!chart || !chart.teams) return []
  const ids = [chart.owner && chart.owner.id, chart.main && chart.main.id]
  chart.teams.forEach(function (team) { team.agents.forEach(function (ag) { ids.push(ag.id) }) })
  return ids.filter(Boolean)
}

// Interaction lines to draw: all of them, or only those touching the focused agent.
function aocLines(interactions, focus, all) {
  const list = interactions || []
  if (all) return list
  if (!focus) return []
  return list.filter(function (l) { return l.from === focus || l.to === focus })
}

function aocTip(ag, st, now, t) {
  const lines = [ag.name + (ag.role ? ' · ' + ag.role : '')]
  if (st.lit) {
    st.cards.forEach(function (c) { lines.push(t('doing') + ': ' + c.title + ' (' + c.id + ', ' + aocAgo(c.since, now, t) + ')') })
    st.turns.forEach(function (s) { lines.push(t('doing') + ': ' + aocLabel(s, t) + ' (' + aocAgo(s.since, now, t) + ')') })
  } else {
    lines.push(t('idle'))
  }
  if (st.queued) lines.push(t('queued') + ': ' + st.queued)
  if (st.blocked) lines.push(t('blocked') + ': ' + st.blocked)
  return lines.join('\n')
}

// The server sends problems as {code, ...params}; the text is written here, in the page language.
// A plain string (an older server) is shown as it came; an unknown code shows the code itself.
function aocProblem(p, t) {
  if (p == null) return ''
  if (typeof p !== 'object') return String(p)
  switch (p.code) {
    case 'board_not_found': return t('boardNotFound', p.board)
    case 'board_unreadable': return t('boardUnreadable', p.board)
    case 'sessions_unreadable': return t('sessionsUnreadable', (p.profiles || []).join(', '))
    case 'main_agent_invalid': return t('badMainAgent', p.value, p.fallback || 'default')
    case 'board_invalid': return t('badBoard', p.value)
    case 'language_invalid': return t('badLanguage', p.value, (p.allowed || []).join(', '))
    case 'teams_not_list': return t('badTeams')
    case 'team_invalid': return t('badTeam', Number(p.index) + 1)
    case 'team_bad_members': return t('badMembers', p.team)
    case 'teams_truncated': return t('tooManyTeams', p.max)
    default: return String(p.code || '')
  }
}

// Board and session errors of one API answer, translated; empty when there is none.
function aocErrors(data, t) {
  if (!data) return []
  const list = Array.isArray(data.errors) ? data.errors : (data.error ? [data.error] : [])
  const out = list.map(function (e) { return aocProblem(e, t) })
  if (data.sessions_error) out.push(aocProblem(data.sessions_error, t))
  return out.filter(Boolean)
}

// Warnings about the settings, one line each; empty when there is nothing to point out.
function aocWarnings(w, t) {
  if (!w) return []
  const out = []
  if (w.main_missing) out.push(t('warnMain', w.main_missing))
  if (w.unknown_members && w.unknown_members.length) out.push(t('warnUnknown', w.unknown_members.join(', ')))
  if (w.duplicates && w.duplicates.length) out.push(t('warnDup', w.duplicates.join(', ')))
  ;(w.settings || []).forEach(function (s) { out.push(aocProblem(s, t)) })
  return out
}

// Closes the panel and gives focus back to the agent node it was opened from (WCAG 2.4.3).
// Shared by Escape and the close button, so both leave focus in the same place.
function aocClosePanel(tree, id, setFocus) {
  const target = tree && id ? tree.querySelector('[data-agent="' + id + '"]') : null
  setFocus(null)
  if (target && target.focus) target.focus()
}

// "Research (3)" per configured team: only the agents actually placed in the tree, so a
// member without a profile or listed twice is not counted (the warnings name them).
function aocTeamCounts(settings, chart) {
  const placed = chart && chart.teams ? chart.teams.filter(function (x) { return x.kind === 'team' }) : null
  return ((settings && settings.teams) || []).map(function (x, i) {
    const n = placed && placed[i] ? placed[i].agents.length : x.members.length
    return x.name + ' (' + n + ')'
  })
}

function aocTeamTitle(team, t) {
  if (team.kind === 'other') return t('other')
  if (team.kind === 'all') return t('agents')
  return (team.icon ? team.icon + ' ' : '') + team.name
}

const AOC_CSS = `
.aoc-root{--aoc-line:var(--ui-stroke-secondary,var(--color-border,color-mix(in srgb,currentColor 28%,transparent)));
  --aoc-accent:var(--ui-accent,var(--color-primary,currentColor));
  --aoc-dim:var(--ui-text-tertiary,var(--color-muted-foreground,color-mix(in srgb,currentColor 62%,transparent)));
  container:aoc/inline-size;height:100%;min-height:0;overflow:auto;padding:16px 20px 32px;box-sizing:border-box;position:relative;font-size:13px;line-height:1.35}
.aoc-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px 18px;margin-bottom:14px}
.aoc-title{font-size:18px;font-weight:700}
.aoc-sub{color:var(--aoc-dim)}
.aoc-controls{margin-left:auto;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;color:inherit}
.aoc-controls label{display:flex;gap:6px;align-items:center;cursor:pointer;min-height:44px}
.aoc-controls input[type=checkbox]{width:18px;height:18px;margin:0}
.aoc-controls select{min-height:44px;font:inherit;color:inherit;background:transparent;border:1px solid var(--aoc-line);border-radius:8px;padding:4px 8px;max-width:220px}
.aoc-controls select option{color:initial}
.aoc-btn{all:unset;box-sizing:border-box;cursor:pointer;min-height:44px;padding:0 12px;border:1px solid var(--aoc-line);border-radius:10px;display:inline-flex;align-items:center;gap:6px}
.aoc-btn:focus-visible{outline:2px solid var(--aoc-accent);outline-offset:2px}
.aoc-btn[aria-expanded=true]{border-color:var(--aoc-accent)}
.aoc-error{border:1px solid var(--aoc-line);border-left:4px solid var(--aoc-accent);padding:8px 10px;border-radius:8px;margin-bottom:12px}
.aoc-setup{border:1px solid var(--aoc-line);border-radius:12px;padding:10px 14px;margin-bottom:14px}
.aoc-setup h3{margin:0 0 6px;font-size:14px}
.aoc-setup dl{display:grid;grid-template-columns:max-content 1fr;gap:3px 14px;margin:0 0 8px}
.aoc-setup dt{color:var(--aoc-dim)}.aoc-setup dd{margin:0;overflow-wrap:anywhere}
.aoc-setup p{margin:4px 0 0;color:var(--aoc-dim);overflow-wrap:anywhere}
.aoc-setup code{font-size:12px}
.aoc-tree{position:relative;display:flex;flex-direction:column;align-items:center;min-width:max-content;padding:4px 8px}
.aoc-v{width:2px;height:18px;background:var(--aoc-line)}
.aoc-teams{display:flex;gap:18px;align-items:flex-start;padding-top:18px;position:relative}
.aoc-team{position:relative;display:flex;flex-direction:column;align-items:flex-start}
.aoc-team::before{content:'';position:absolute;top:-18px;left:50%;height:18px;border-left:2px solid var(--aoc-line)}
.aoc-team::after{content:'';position:absolute;top:-18px;left:-9px;right:-9px;border-top:2px solid var(--aoc-line)}
.aoc-team:first-child::after{left:50%}
.aoc-team:last-child::after{right:50%}
.aoc-team:only-child::after{display:none}
.aoc-team-head{align-self:center;border:2px solid var(--aoc-line);border-radius:12px;padding:6px 12px;text-align:center;min-width:180px}
.aoc-team-head b{font-size:14px}
.aoc-team-head small{display:block;color:var(--aoc-dim);font-size:12px}
.aoc-list{margin:10px 0 0 18px;padding:4px 0 4px 12px;border-left:2px solid var(--aoc-line);display:grid;gap:6px;grid-template-columns:repeat(var(--aoc-cols,1),208px)}
.aoc-flat{margin:10px 0 0;padding:0;border-left:0;justify-content:center}
.aoc-node{all:unset;box-sizing:border-box;display:flex;gap:9px;align-items:center;width:208px;min-height:52px;padding:6px 9px;border:1px solid var(--aoc-line);border-radius:12px;cursor:pointer;position:relative;transition:transform .15s ease}
.aoc-node:hover{transform:translateY(-1px)}
.aoc-node:focus-visible{outline:2px solid var(--aoc-accent);outline-offset:2px}
.aoc-node.aoc-big{width:280px;border-width:2px}
.aoc-node.aoc-sel{outline:2px solid var(--aoc-accent);outline-offset:2px}
/* Contrast (WCAG 1.4.3): a light tint on the lit node and no opacity on idle ones keep the node text
   at the theme's own text contrast; a themed accent used as text (Nous Blue) leaves little headroom. */
.aoc-node.aoc-lit{border-color:var(--aoc-accent);background:color-mix(in srgb,var(--aoc-accent) 5%,transparent);animation:aoc-pulse 2.4s ease-in-out infinite}
@keyframes aoc-pulse{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--aoc-accent) 45%,transparent)}50%{box-shadow:0 0 14px 3px color-mix(in srgb,var(--aoc-accent) 55%,transparent)}}
.aoc-avatar{flex:0 0 auto;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:12px;border:2px solid var(--aoc-line);position:relative}
.aoc-lit .aoc-avatar{border-color:var(--aoc-accent)}
.aoc-bulb{position:absolute;right:-8px;bottom:-7px;width:16px;height:18px;overflow:visible}
.aoc-bulb .aoc-glass{fill:none;stroke:var(--aoc-dim);stroke-width:1.5}
.aoc-bulb .aoc-rays{display:none;stroke:var(--aoc-accent);stroke-width:1.5;stroke-linecap:round}
.aoc-lit .aoc-bulb .aoc-glass{fill:var(--aoc-accent);stroke:var(--aoc-accent)}
.aoc-lit .aoc-bulb .aoc-rays{display:inline}
.aoc-text{min-width:0;flex:1}
.aoc-name{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aoc-role{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12px}
.aoc-task{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aoc-badges{font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.aoc-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.aoc-svg path{fill:none;stroke:var(--aoc-accent);stroke-dasharray:5 4;opacity:.6}
.aoc-panel{position:fixed;right:18px;bottom:18px;width:330px;max-width:calc(100vw - 36px);max-height:calc(100vh - 60px);overflow:auto;border:1px solid var(--aoc-line);border-radius:14px;padding:12px 14px;background:var(--ui-bg-elevated,var(--color-card,var(--color-background,Canvas)));box-shadow:0 8px 30px color-mix(in srgb,currentColor 18%,transparent);z-index:20}
.aoc-panel h3{margin:0 0 2px;padding-right:40px;font-size:16px}
.aoc-panel:focus{outline:none}.aoc-panel:focus-visible{outline:2px solid var(--aoc-accent)}
.aoc-panel ul{margin:4px 0 10px;padding-left:18px}
.aoc-panel small{font-size:12px}
.aoc-panel .aoc-close{all:unset;box-sizing:border-box;cursor:pointer;position:absolute;right:4px;top:2px;min-width:44px;min-height:44px;display:grid;place-items:center;font-size:20px;border-radius:10px}
.aoc-panel .aoc-close:focus-visible{outline:2px solid var(--aoc-accent)}
.aoc-foot{margin-top:22px;color:var(--aoc-dim);font-size:12px}
@container aoc (max-width:1000px){.aoc-tree{min-width:0;align-items:stretch}.aoc-tree>.aoc-node{align-self:center}
  .aoc-v{align-self:center}.aoc-teams{flex-direction:column;align-items:stretch;gap:14px}.aoc-team{align-items:stretch}.aoc-team-head{align-self:stretch}.aoc-team::before,.aoc-team::after{display:none}
  .aoc-list{grid-template-columns:repeat(auto-fill,minmax(200px,1fr));margin-left:8px}.aoc-flat{margin-left:0}.aoc-node{width:100%}.aoc-node.aoc-big{width:min(280px,100%)}
  .aoc-controls{margin-left:0}}
@media (prefers-reduced-motion:reduce){.aoc-node.aoc-lit{animation:none;box-shadow:0 0 10px 2px color-mix(in srgb,var(--aoc-accent) 50%,transparent)}.aoc-node{transition:none}}
`

function createOrgChart(React) {
  const h = React.createElement
  const { useState, useEffect, useLayoutEffect, useRef } = React

  // Drawn bulb (no emoji font needed): outline when off, filled with rays when lit.
  function Bulb() {
    return h('svg', { className: 'aoc-bulb', viewBox: '-8 -9 16 18', 'aria-hidden': 'true' },
      h('g', { className: 'aoc-rays' },
        h('line', { x1: -7, y1: -6, x2: -5, y2: -4.5 }), h('line', { x1: 7, y1: -6, x2: 5, y2: -4.5 }), h('line', { x1: 0, y1: -9, x2: 0, y2: -7 })),
      h('path', { className: 'aoc-glass', d: 'M-3.2,3 C-3.2,0.5 -5,-0.5 -5,-2.6 A5,5 0 1 1 5,-2.6 C5,-0.5 3.2,0.5 3.2,3 Z' }),
      h('rect', { className: 'aoc-glass', x: -2.6, y: 4.2, width: 5.2, height: 2.6, rx: 1 }))
  }

  function Node(props) {
    const ag = props.ag
    const st = props.st
    const t = props.t
    const noBulb = props.noBulb
    const cls = ['aoc-node']
    if (!noBulb) cls.push(st.lit ? 'aoc-lit' : 'aoc-off')
    if (props.big) cls.push('aoc-big')
    if (props.selected) cls.push('aoc-sel')
    const first = st.activities[0]
    const badges = []
    if (st.activities.length > 1) badges.push(t('nActive', st.activities.length))
    if (st.queued) badges.push(t('queuedShort', st.queued))
    if (st.blocked) badges.push(t('blockedShort', st.blocked))
    return h('button', {
      type: 'button',
      className: cls.join(' '),
      'data-agent': ag.id,
      title: noBulb ? ag.name + (ag.role ? ' · ' + ag.role : '') : aocTip(ag, st, props.now, t),
      'aria-pressed': props.selected ? 'true' : 'false',
      onClick: function () { props.onSelect(ag.id) },
      onMouseEnter: function () { props.onHover(ag.id) },
      onMouseLeave: function () { props.onHover(null) },
    },
    h('span', { className: 'aoc-avatar', 'aria-hidden': 'true' }, aocInitials(ag.name), noBulb ? null : h(Bulb, null)),
    h('span', { className: 'aoc-text' },
      h('div', { className: 'aoc-name' }, ag.name),
      h('div', { className: 'aoc-role' }, ag.role || ''),
      st.lit ? h('div', { className: 'aoc-task' }, '▶ ' + aocLabel(first, t)) : null,
      badges.length ? h('div', { className: 'aoc-badges' }, badges.join(' · ')) : null))
  }

  function Panel(props) {
    const ag = props.ag
    const st = props.st
    const t = props.t
    const asked = props.interactions.filter(function (l) { return l.from === ag.id })
    const askedBy = props.interactions.filter(function (l) { return l.to === ag.id })
    const nameOf = props.nameOf
    return h('aside', { className: 'aoc-panel', role: 'dialog', 'aria-label': t('details', ag.name), tabIndex: -1, ref: props.panelRef },
      h('button', { type: 'button', className: 'aoc-close', onClick: props.onClose, 'aria-label': t('close') }, '×'),
      h('h3', null, (st.lit ? '● ' : '') + ag.name),
      h('div', { className: 'aoc-sub' }, [ag.role, props.team].filter(Boolean).join(' · ')),
      props.noBulb ? null : h('p', null, h('b', null, t('workingNow')), st.lit ? '' : t('nothingNow')),
      st.lit ? h('ul', null, st.activities.map(function (c, i) {
        const when = aocAgo(c.since, props.now, t)
        return h('li', { key: c.id || 's' + i }, aocLabel(c, t), ' ', h('small', { className: 'aoc-sub' }, '(' + (c.id ? c.id + ', ' : '') + when + ')'))
      })) : null,
      props.noBulb ? null : h('p', null, h('b', null, t('queued') + ': '), String(st.queued), ' · ', h('b', null, t('blocked') + ': '), String(st.blocked)),
      h('p', null, h('b', null, t('askedOf')), asked.length ? asked.map(function (l) { return nameOf(l.to) + ' (' + l.n + ')' }).join(', ') : t('nobody')),
      h('p', null, h('b', null, t('askedBy')), askedBy.length ? askedBy.map(function (l) { return nameOf(l.from) + ' (' + l.n + ')' }).join(', ') : t('nobody')))
  }

  function Setup(props) {
    const s = props.settings || {}
    const t = props.t
    const teams = aocTeamCounts(s, props.chart)
    const warnings = aocWarnings(props.chart && props.chart.warnings, t)
    return h('section', { className: 'aoc-setup', id: 'aoc-setup' },
      h('h3', null, t('setupTitle')),
      h('dl', null,
        h('dt', null, t('setupOwner')), h('dd', null, s.owner_name ? s.owner_name + (s.owner_role ? ' · ' + s.owner_role : '') : t('none')),
        h('dt', null, t('setupMain')), h('dd', null, s.main_agent || 'default'),
        h('dt', null, t('setupBoard')), h('dd', null, s.board ? (s.board === 'all' ? t('allBoards') : s.board) : t('activeBoard')),
        h('dt', null, t('setupTeams')), h('dd', null, teams.length ? teams.join(', ') : t('teamsNone')),
        h('dt', null, t('setupLanguage')), h('dd', null, s.language || 'en')),
      warnings.map(function (w, i) { return h('p', { key: 'w' + i }, '⚠ ' + w) }),
      h('p', null, t('setupHow')))
  }

  function Lines(props) {
    const points = props.points
    const lines = props.lines.filter(function (l) { return points[l.from] && points[l.to] })
    if (!lines.length) return null
    // No fixed width/height: the SVG follows the tree box through CSS, so it never pins an old width.
    return h('svg', { className: 'aoc-svg', 'aria-hidden': 'true' },
      h('defs', null, h('marker', { id: 'aoc-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' },
        h('path', { d: 'M0,0 L10,5 L0,10 z', style: { fill: 'var(--aoc-accent)', stroke: 'none', opacity: 0.8 } }))),
      lines.map(function (l) {
        const a = points[l.from]
        const b = points[l.to]
        const bend = Math.max(40, Math.abs(a.x - b.x) / 3)
        const d = 'M' + a.x + ',' + a.y + ' C' + (a.x + bend) + ',' + (a.y - bend) + ' ' + (b.x - bend) + ',' + (b.y - bend) + ' ' + b.x + ',' + b.y
        return h('path', { key: l.from + '>' + l.to, d: d, strokeWidth: 1 + Math.log2(1 + l.n), markerEnd: 'url(#aoc-arrow)' })
      }))
  }

  return function OrgChart(props) {
    const [data, setData] = useState(null)
    const [error, setError] = useState(null)
    const [focus, setFocus] = useState(null)
    const [hover, setHover] = useState(null)
    const [all, setAll] = useState(false)
    const [board, setBoard] = useState('')
    const [showSetup, setShowSetup] = useState(false)
    const [points, setPoints] = useState({})
    const treeRef = useRef(null)
    const panelRef = useRef(null)
    const load = props.load

    useEffect(function () {
      let alive = true
      const doc = typeof document !== 'undefined' ? document : null
      // The first load always runs (a page opened in a background tab still gets its data);
      // later polls pause while the page is hidden.
      function pull(first) {
        if (first !== true && doc && doc.hidden) return
        Promise.resolve(board).then(load).then(function (r) {
          if (!alive) return
          setData(r)
          setError(null)
        }).catch(function (e) {
          if (alive) setError(String((e && e.message) || e))
        })
      }
      pull(true)
      const timer = setInterval(pull, AOC_POLL_MS)
      if (doc) doc.addEventListener('visibilitychange', pull)
      return function () { alive = false; clearInterval(timer); if (doc) doc.removeEventListener('visibilitychange', pull) }
    }, [load, board])

    // Panel open: focus moves to it; Escape closes it and gives focus back to the agent.
    useEffect(function () {
      if (!focus) return undefined
      if (panelRef.current && panelRef.current.focus) panelRef.current.focus()
      function key(e) {
        if (e.key === 'Escape') aocClosePanel(treeRef.current, focus, setFocus)
      }
      document.addEventListener('keydown', key)
      return function () { document.removeEventListener('keydown', key) }
    }, [focus])

    // Measures each node to draw the interactions on top of the tree.
    useLayoutEffect(function () {
      const el = treeRef.current
      if (!el) return undefined
      function measure() {
        const base = el.getBoundingClientRect()
        const next = {}
        el.querySelectorAll('[data-agent]').forEach(function (n) {
          const r = n.getBoundingClientRect()
          next[n.getAttribute('data-agent')] = { x: Math.round(r.left - base.left + r.width / 2), y: Math.round(r.top - base.top + r.height / 2) }
        })
        setPoints(function (old) { return JSON.stringify(old) === JSON.stringify(next) ? old : next })
      }
      measure()
      if (typeof ResizeObserver === 'undefined') return undefined
      const ro = new ResizeObserver(measure)
      ro.observe(el)
      return function () { ro.disconnect() }
    }, [data])

    const settings = (data && data.settings) || {}
    const lang = aocLang(settings.language, typeof navigator !== 'undefined' ? navigator.language : '')
    const t = aocT(lang)
    const chart = data && data.chart
    const now = (data && data.now) || Math.floor(Date.now() / 1000)
    const stateOf = aocState(data)
    const names = {}
    const teamOf = {}
    if (chart && chart.teams) {
      if (chart.owner) names[chart.owner.id] = chart.owner.name
      names[chart.main.id] = chart.main.name
      chart.teams.forEach(function (team) { team.agents.forEach(function (ag) { names[ag.id] = ag.name; teamOf[ag.id] = team.kind === 'all' ? '' : aocTeamTitle(team, t) }) })
    }
    function nameOf(id) { return names[id] || id }
    const ownerId = chart && chart.owner ? chart.owner.id : null
    const ids = aocAllIds(chart).filter(function (id) { return id !== ownerId })
    const lit = ids.filter(function (id) { return stateOf(id).lit })
    const interactions = ((data && data.interactions) || []).filter(function (l) { return names[l.from] && names[l.to] })
    const boards = (data && data.boards) || []

    function toggle(id) { setFocus(function (f) { return f === id ? null : id }) }
    function node(ag, big, noBulb) {
      return h(Node, { key: ag.id, ag: ag, st: noBulb ? AOC_NO_STATE : stateOf(ag.id), now: now, t: t, big: big, noBulb: noBulb, selected: focus === ag.id, onSelect: toggle, onHover: setHover })
    }

    const boardValue = board || (data && data.board) || ''
    const boardOptions = boards.indexOf(boardValue) < 0 && boardValue && boardValue !== 'all' ? boards.concat([boardValue]) : boards
    const head = h('div', { className: 'aoc-head' },
      h('div', { className: 'aoc-title' }, t('title')),
      h('div', { className: 'aoc-sub' },
        data ? (lit.length ? t('working', lit.length) : t('allQuiet')) : t('loading'),
        data ? ' · ' + t('refresh', AOC_POLL_MS / 1000) : ''),
      h('div', { className: 'aoc-controls' },
        !data ? null : h('label', null, t('board'),
          h('select', { value: boardValue, onChange: function (e) { setBoard(e.target.value) } },
            boardOptions.map(function (b) { return h('option', { key: b, value: b }, b) }),
            h('option', { key: '__all', value: 'all' }, t('allBoards')))),
        h('label', null, h('input', { type: 'checkbox', checked: all, onChange: function (e) { setAll(e.target.checked) } }), t('showAll')),
        h('button', { type: 'button', className: 'aoc-btn', 'aria-expanded': showSetup ? 'true' : 'false', 'aria-controls': 'aoc-setup', onClick: function () { setShowSetup(!showSetup) } }, '⚙ ' + t('settings'))))

    const alerts = []
    if (error) alerts.push(h('div', { key: 'e', className: 'aoc-error' }, t('apiError', error)))
    aocErrors(data, t).forEach(function (msg, i) { alerts.push(h('div', { key: 'b' + i, className: 'aoc-error' }, msg)) })
    const warnings = chart ? aocWarnings(chart.warnings, t) : []
    if (warnings.length && !showSetup) alerts.push(h('div', { key: 'w', className: 'aoc-error' }, warnings.join(' ')))

    let tree = null
    if (chart && chart.teams) {
      const main = { id: chart.main.id, name: chart.main.name, role: chart.main.role || t('mainAgent') }
      const flat = chart.teams.length === 1 && chart.teams[0].kind === 'all'
      const teams = flat
        ? h('div', { className: 'aoc-list aoc-flat', style: { '--aoc-cols': Math.min(5, Math.max(1, Math.ceil(chart.teams[0].agents.length / 4))) } },
          chart.teams[0].agents.map(function (ag) { return node(ag, false) }))
        : h('div', { className: 'aoc-teams' }, chart.teams.map(function (team) {
          const n = team.agents.filter(function (ag) { return stateOf(ag.id).lit }).length
          return h('div', { key: team.id, className: 'aoc-team' },
            h('div', { className: 'aoc-team-head' }, h('b', null, aocTeamTitle(team, t)),
              h('small', null, [team.note, t('nOfWorking', n, team.agents.length)].filter(Boolean).join(' · '))),
            h('div', { className: 'aoc-list', style: { '--aoc-cols': team.agents.length > 12 ? 2 : 1 } }, team.agents.map(function (ag) { return node(ag, false) })))
        }))
      tree = h('div', { className: 'aoc-tree', ref: treeRef },
        chart.owner ? node({ id: chart.owner.id, name: chart.owner.name, role: chart.owner.role || t('owner') }, true, true) : null,
        chart.owner ? h('div', { className: 'aoc-v' }) : null,
        node(main, true),
        h('div', { className: 'aoc-v' }),
        teams,
        h(Lines, { points: points, lines: aocLines(interactions, focus || hover, all) }))
    }

    let panel = null
    if (focus && chart) {
      const ag = chart.owner && focus === chart.owner.id ? chart.owner : focus === chart.main.id ? chart.main
        : chart.teams.reduce(function (acc, team) { return acc || team.agents.find(function (x) { return x.id === focus }) }, null)
      const isOwner = ag && ag.id === ownerId
      if (ag) panel = h(Panel, { ag: ag, st: isOwner ? AOC_NO_STATE : stateOf(ag.id), noBulb: isOwner, team: teamOf[ag.id], now: now, t: t, interactions: interactions, nameOf: nameOf, panelRef: panelRef, onClose: function () { aocClosePanel(treeRef.current, focus, setFocus) } })
    }

    const setup = showSetup && data ? h(Setup, { settings: settings, chart: chart, t: t }) : null
    const foot = chart ? h('div', { className: 'aoc-foot' }, t('legend')) : null
    return h('div', { className: 'aoc-root', lang: lang }, h('style', null, AOC_CSS), head, setup, alerts, tree, panel, foot)
  }
}
