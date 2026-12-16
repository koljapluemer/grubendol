// The graph view: one case at a time, in columns from questions to what the evidence is about.
// Cards are ordinary HTML that the page scrolls. The lines between them are one SVG behind.
import './style.css'
import { Graph, VERBS, type Assertion, type Node, type NodeType } from './model.ts'

const graph = new Graph(import.meta.glob('../data/*.yaml', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>)
if (graph.problems.length) console.error(graph.problems.join('\n'))

const COLUMNS: NodeType[] = ['question', 'belief', 'evidence', 'thing']
const cases = [...new Set([...graph.nodes.values()].map((n) => n.file))]
const rootOf = (file: string) => [...graph.nodes.values()].find((n) => n.file === file && n.type === 'question')!
const params = new URLSearchParams(location.hash.slice(1))
const state = {
  file: cases.find((f) => f.includes(`/${params.get('case')}.`)) ?? cases[0],
  /** The open card or line. */
  open: params.get('open') ?? undefined,
  show: { things: params.has('things'), notes: !params.has('nonotes') },
}

const header = document.querySelector<HTMLElement>('#header')!
const main = document.querySelector<HTMLElement>('#graph')!
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
const textOf = (id: string): string => graph.nodes.get(id)?.text ?? describe(graph.assertions.get(id)!)
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const name = (by: string) => by.replace(/^(agent|person)\//, '')

/** A line's look. Its colour is never the only difference: the dashes and the word differ too. */
const kindOf = (a: Assertion) =>
  a.verb === 'surprising if' || a.verb === 'argues against' ? 'against'
  : a.verb === 'expected if' || a.verb === 'argues for' ? 'for'
  : a.verb === 'requires' || a.verb === 'bears on' ? 'needs'
  : 'plain'
const describe = (a: Assertion): string => (a.verb ? `${a.from ? '' : 'Someone '}${a.verb} “${a.to.map(textOf).join('” and “')}”` : (a.says ?? ''))

/** Evidence that is expected under every answer to a question, so it can't help to choose one. */
function tellsNothing(id: string) {
  const expected = new Set(graph.from(id, 'expected if').flatMap((a) => a.to))
  const questions = new Set([...expected].flatMap((b) => graph.from(b, 'answers').flatMap((a) => a.to)))
  return !graph.from(id, 'surprising if').length && [...questions].some((q) => graph.rivals(q).every((b) => expected.has(b)))
}

// ---- Cards

function ratingsOn(id: string) {
  return graph.ratings.filter((r) => r.on === id).map((r) => `<p class="rating" title="${esc(r.why ?? '')}">
    ${r.probability !== undefined ? `<b>${Math.round(r.probability * 100)}%</b> likely` : `<b>${r.agree} of 5</b> agree`}, says ${esc(name(r.by))}
    ${state.open === id && r.why ? `<span class="why">${esc(r.why)}</span>` : ''}</p>`).join('')
}

/** How a belief stands. If it answers several questions, all evidence about it counts for each, so one line is enough. */
function standing(n: Node) {
  const answered = graph.from(n.id, 'answers')[0]
  if (!answered) return ''
  const s = graph.standing(n.id, answered.to[0])
  if (s.against || s.for) {
    const doubted = graph.to(n.id, 'surprising if').length > 0
    return `<p class="standing">
      ${s.against ? `<span class="against">✕ Surprising: ${plural(s.against, 'independent source')}</span>` : `<span>${doubted ? 'Only doubted evidence' : 'Nothing here'} speaks against it</span>`}
      ${s.for ? `<span class="for">✓ Expected: ${plural(s.for, 'independent source')}</span>` : ''}</p>`
  }
  if (graph.to(n.id, 'expected if', 'surprising if').length) return '<p class="standing">No undoubted evidence here tells it apart from its rivals</p>'
  const reasons = [['argues for', 'for'], ['argues against', 'against']].flatMap(([verb, word]) => {
    const k = graph.to(n.id, verb).length
    return k ? [`${plural(k, 'argument')} ${word}`] : []
  })
  return `<p class="standing">${reasons.join(', ') || 'No evidence yet'}</p>`
}

const num = (x: number) => String(x).replace('-', '−')
function details(n: Node) {
  if (state.open !== n.id) return ''
  // Seen from this card, with what speaks against it first. Links that explain themselves are only drawn.
  const groups = new Map<string, string[]>()
  for (const a of [...graph.to(n.id, 'surprising if', 'argues against'), ...graph.from(n.id), ...graph.to(n.id)]) {
    if (!a.from || !(a.why || a.verb?.startsWith('argues'))) continue
    const own = a.from === n.id
    const title = own || a.verb!.startsWith('argues') || !a.verb!.endsWith(' if') ? `${own ? '' : 'What '}${a.verb}${own ? '' : ' this'}` : `${a.verb} this is true`
    const item = `<li class="${kindOf(a)}"><button data-open="${esc(a.id)}">${own ? a.to.map((t) => esc(textOf(t))).join('<br>') : esc(textOf(a.from))}</button>${esc(a.why ?? '')}</li>`
    const items = groups.get(title) ?? groups.set(title, []).get(title)!
    if (!items.includes(item)) items.push(item)
  }
  return `<div class="details">
    ${n.quote ? `<blockquote>${esc(n.quote)}<footer>${esc(n.where ?? '')}</footer></blockquote>` : ''}
    ${[...groups].map(([title, items]) => `<h3>${esc(title[0].toUpperCase() + title.slice(1))}</h3><ul>${items.join('')}</ul>`).join('')}
    <p class="meta">Added by ${esc(name(n.by))}, ${esc(n.at)} · <code>${esc(n.id)}</code></p></div>`
}

function card(n: Node) {
  const d = n.data
  const doubted = graph.to(n.id, 'doubts').length > 0
  return `<article id="${n.id}" class="card ${n.type} ${tellsNothing(n.id) ? 'mute' : ''} ${doubted ? 'doubted' : ''} ${state.open === n.id ? 'open' : ''}">
    <button class="text" data-open="${n.id}" aria-expanded="${state.open === n.id}">${esc(n.text)}</button>
    ${n['judged by'] ? `<p class="quiet">Judged by: ${esc(n['judged by'])}</p>` : ''}
    ${n.what ? `<p class="quiet">${esc(n.what)}</p>` : ''}
    ${d ? `<p class="data"><b>${num(d.value)}${d.unit === '%' ? '' : ' '}${esc(d.unit)}</b> ${esc(d.what)}${d.at ? ` at ${esc(d.at)}` : ''}${d.low !== undefined ? `, range ${num(d.low)} to ${num(d.high!)}` : ''}</p>` : ''}
    ${n.type === 'belief' ? standing(n) : ''}
    ${ratingsOn(n.id)}
    ${tellsNothing(n.id) ? '<p class="quiet">Fits every answer, so it can’t help to choose</p>' : ''}
    ${n.link ? `<p class="cite"><a href="${esc(n.link)}" target="_blank" rel="noreferrer">${esc(n.cite)}</a></p>` : ''}
    ${details(n)}</article>`
}

/** Notes sit under the card they are about. A note about a line sits under the card where the line starts. */
function note(a: Assertion, host: string) {
  const onLine = a.to.map((t) => graph.assertions.get(t)).find((t) => t)
  const others = a.to.filter((t) => t !== host && graph.nodes.has(t)).length
  return `<aside class="note ${a.verb === 'doubts' ? 'doubt' : ''} ${state.open === a.id ? 'open' : ''}" data-note="${esc(a.id)}">
    <b>${a.verb === 'doubts' ? 'Doubt' : 'Comment'}${onLine ? ` on “${esc(onLine.verb)} ${onLine.to.map((t) => esc(textOf(t))).join(' · ')}”` : ''}${others ? `, also on ${others} more` : ''}</b>
    ${esc(a.why ?? a.says)}</aside>`
}

// ---- Which records are in view, and in what order

function visible() {
  const own = [...graph.nodes.values()].filter((n) => n.file === state.file && (n.type !== 'thing' || state.show.things))
  const ids = new Set(own.map((n) => n.id))
  const lines = [...graph.assertions.values()].filter((a) => a.from && ids.has(a.from) && a.to.some((t) => ids.has(t)))
  // Belief cards follow their questions. Evidence then goes next to the beliefs it is about, the most decisive first.
  const order = new Map<string, number>()
  const columns = COLUMNS.map((type) => own.filter((n) => n.type === type))
  columns[0].forEach((n, i) => order.set(n.id, i))
  const near = (n: Node, weight: (a: Assertion) => number) => {
    let sum = 0, total = 0
    for (const a of lines) {
      const ends = a.from === n.id ? a.to : a.to.includes(n.id) ? [a.from!] : []
      for (const e of ends) if (order.has(e)) { sum += order.get(e)! * weight(a); total += weight(a) }
    }
    return total ? sum / total : Infinity
  }
  for (const column of columns.slice(1)) {
    const at = new Map(column.map((n) => [n.id, near(n, (a) => (a.verb === 'surprising if' ? 3 : a.verb === 'about' ? 0.01 : 1))]))
    column.sort((a, b) => at.get(a.id)! - at.get(b.id)!)
    column.forEach((n, i) => order.set(n.id, i))
  }
  return { columns, lines, ids }
}

// ---- Drawing

function drawHeader() {
  header.innerHTML = `
    <nav>${cases.map((f) => `<button data-case="${esc(f)}" aria-pressed="${f === state.file}">${esc(rootOf(f).text)}</button>`).join('')}</nav>
    <div class="controls">
      <label><input type="checkbox" data-show="notes" ${state.show.notes ? 'checked' : ''}> Comments and doubts</label>
      <label><input type="checkbox" data-show="things" ${state.show.things ? 'checked' : ''}> Things</label>
      <span class="key for"><svg viewBox="0 0 30 8"><path d="M0 4H30"/></svg>expected if, argues for</span>
      <span class="key against"><svg viewBox="0 0 30 8"><path d="M0 4H30"/></svg>surprising if, argues against</span>
      <span class="key needs"><svg viewBox="0 0 30 8"><path d="M0 4H30"/></svg>requires, bears on</span>
    </div>`
}

let redraw = () => {}
function draw() {
  const { columns, lines } = visible()
  const hosted = new Set<string>()
  const notesFor = (n: Node) => {
    if (!state.show.notes) return ''
    const about = [...graph.notesOn(n.id), ...graph.from(n.id).flatMap((a) => graph.notesOn(a.id))].filter((a) => !hosted.has(a.id))
    about.forEach((a) => hosted.add(a.id))
    return about.map((a) => note(a, n.id)).join('')
  }
  main.innerHTML = `<svg class="lines" aria-hidden="true"></svg>` + columns.map((column, i) => column.length
    ? `<section class="column ${COLUMNS[i]}"><h2>${{ question: 'Questions', belief: 'Beliefs', evidence: 'Evidence', thing: 'Things' }[COLUMNS[i] as NodeType]}</h2>
       ${column.map((n) => `<div class="slot" data-slot="${n.id}">${card(n)}${notesFor(n)}</div>`).join('')}</section>` : '').join('')
  const open = state.open ? graph.assertions.get(state.open) : undefined
  if (open) main.append(popup(open))
  redraw = () => place(lines)
  redraw()
}

/**
 * The longest column scrolls with the page. Shorter ones move more slowly, so that all reach their end together
 * and the beliefs stay in view next to the evidence about them.
 */
function place(lines: Assertion[]) {
  const columns = [...main.querySelectorAll<HTMLElement>('.column')]
  const view = innerHeight - header.offsetHeight
  const tallest = Math.max(...columns.map((c) => c.offsetHeight))
  const progress = tallest > view ? Math.min(1, scrollY / (tallest - view)) : 0
  for (const c of columns) c.style.transform = `translateY(${progress * Math.max(0, tallest - Math.max(c.offsetHeight, view))}px)`

  const svg = main.querySelector<SVGSVGElement>('.lines')!
  const frame = main.getBoundingClientRect()
  svg.setAttribute('width', String(frame.width))
  svg.setAttribute('height', String(frame.height))
  const box = (id: string) => {
    const r = document.getElementById(id)?.getBoundingClientRect()
    return r && { left: r.left - frame.left, right: r.right - frame.left, y: r.top - frame.top + Math.min(r.height / 2, 60) }
  }
  let paths = ''
  for (const a of lines) for (const t of a.to) {
    const [f, o] = [box(a.from!), box(t)]
    if (!f || !o) continue
    const same = Math.abs(f.left - o.left) < 5
    const [x1, x2] = same ? [f.left, o.left] : f.left > o.left ? [f.left, o.right] : [f.right, o.left]
    const bend = same ? -46 : (x2 - x1) / 2
    const d = `M${x1} ${f.y}C${x1 + bend} ${f.y} ${same ? x2 + bend : x2 - bend} ${o.y} ${x2} ${o.y}`
    paths += `<g class="line ${kindOf(a)}" data-line="${esc(a.id)}" data-ends="${esc(a.from)} ${esc(t)}"><path class="hit" d="${d}"/><path d="${d}"/>
      ${graph.notesOn(a.id).length ? `<circle cx="${same ? x1 - 34 : (x1 + x2) / 2}" cy="${(f.y + o.y) / 2}" r="5"/>` : ''}</g>`
  }
  svg.innerHTML = paths
  emphasise(state.open)
  placePopup()
}

/** Fade everything that isn't linked to this card or line. */
function emphasise(id?: string) {
  main.classList.toggle('focused', !!id)
  if (!id) return
  const a = graph.assertions.get(id)
  const near = new Set(a ? [a.from, ...a.to].filter((x) => x) : [id])
  for (const g of main.querySelectorAll<SVGGElement>('.line')) {
    const ends = g.dataset.ends!.split(' ')
    const on = a ? g.dataset.line === id || a.to.includes(g.dataset.line!) : ends.includes(id)
    g.classList.toggle('near', on)
    if (on) ends.forEach((e) => near.add(e))
  }
  for (const s of main.querySelectorAll<HTMLElement>('.slot')) s.classList.toggle('near', near.has(s.dataset.slot))
}

/** What a line says, shown beside the line. */
function popup(a: Assertion) {
  const el = document.createElement('div')
  el.className = `popup ${kindOf(a)}`
  el.innerHTML = `<p><i>${esc(textOf(a.from!))}</i></p><p><b>${esc(a.verb ?? a.says)}</b>${a.verb && !VERBS[a.verb] ? ' <span class="quiet">(free wording)</span>' : ''}</p>
    ${a.to.map((t) => `<p><i>${esc(textOf(t))}</i></p>`).join('')}
    ${a.why ? `<p>${esc(a.why)}</p>` : ''}${ratingsOn(a.id)}
    ${graph.notesOn(a.id).map((n) => note(n, '')).join('')}
    <p class="meta">Added by ${esc(name(a.by))}, ${esc(a.at)}</p>`
  return el
}
function placePopup() {
  const el = main.querySelector<HTMLElement>('.popup')
  const path = el && main.querySelector<SVGPathElement>(`[data-line="${CSS.escape(state.open!)}"] path`)
  if (!path) return
  // Keep it on the screen, even where the line itself runs off it.
  const p = path.getPointAtLength(path.getTotalLength() / 2)
  const top = scrollY + 8, bottom = scrollY + innerHeight - header.offsetHeight - el.offsetHeight - 16
  el.style.left = `${Math.max(0, Math.min(p.x - el.offsetWidth / 2, main.offsetWidth - el.offsetWidth))}px`
  el.style.top = `${Math.max(top, Math.min(p.y + 12, bottom))}px`
}

function update(keep?: string) {
  const at = () => (keep ? document.getElementById(keep)?.getBoundingClientRect().top : undefined)
  const before = at()
  const query = new URLSearchParams({ case: state.file.replace(/^.*\/|\.yaml$/g, '') })
  if (state.open) query.set('open', state.open)
  if (state.show.things) query.set('things', '')
  if (!state.show.notes) query.set('nonotes', '')
  history.replaceState(null, '', `#${query}`)
  drawHeader()
  draw()
  // Cards above may have folded, so scroll until the card that was clicked is back where it was.
  for (let i = 0; i < 4; i++) {
    const after = at()
    if (before === undefined || after === undefined || Math.abs(after - before) < 1) break
    scrollBy(0, after - before)
    redraw()
  }
}

header.addEventListener('click', (e) => {
  const file = (e.target as HTMLElement).closest<HTMLElement>('[data-case]')?.dataset.case
  if (!file) return
  state.file = file
  state.open = undefined
  update()
  scrollTo(0, 0)
})
header.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement
  state.show[input.dataset.show as 'notes' | 'things'] = input.checked
  update()
})
main.addEventListener('click', (e) => {
  const target = e.target as HTMLElement
  const id = target.closest<HTMLElement>('[data-open]')?.dataset.open ?? target.closest<SVGGElement>('[data-line]')?.dataset.line
  if (!id) {
    if (state.open && !target.closest('.popup, .card, .note')) { state.open = undefined; update() }
    return
  }
  state.open = state.open === id ? undefined : id
  update(graph.nodes.has(id) ? id : graph.assertions.get(id)?.from)
})
main.addEventListener('mouseover', (e) => {
  if (state.open) return
  const target = e.target as HTMLElement
  emphasise(target.closest<SVGGElement>('[data-line]')?.dataset.line ?? target.closest<HTMLElement>('.slot')?.dataset.slot)
})
main.addEventListener('mouseleave', () => state.open || emphasise())
addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.open) { const id = state.open; state.open = undefined; update(id) } })
addEventListener('resize', () => redraw())
addEventListener('scroll', () => redraw(), { passive: true })
update()
document.fonts.ready.then(() => redraw())
