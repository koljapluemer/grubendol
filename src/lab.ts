// The layout lab, for comparing layouts while developing. Not part of the product: main.ts only shows it in dev.
// Everything is a URL param, so a layout can be shared as a link: #case=lk-99&layout=elk&ports=shared
import type { Params, Rect } from './layouts.ts'

type Option = { key: string; label: string; values: string[]; when?: (p: Params) => boolean; hint?: string }

const get = (p: Params, key: string) => p[key] ?? OPTIONS.find((o) => o.key === key)?.values[0] ?? ''
const free = (p: Params) => get(p, 'layout') !== 'columns'
const isElk = (p: Params) => get(p, 'layout') === 'elk'
const layered = (p: Params) => isElk(p) && get(p, 'elk.algorithm') === 'layered'

/** The options worth trying. The first value is the default. Any other elk.* param in the URL is passed to ELK too. */
export const OPTIONS: Option[] = [
  { key: 'layout', label: 'Layout', values: ['columns', 'elk', 'radial'] },
  { key: 'cards', label: 'Cards', values: ['normal', 'compact'], when: free },
  { key: 'zoom', label: 'Zoom', values: ['1', '0.75', '0.5', '0.35', '0.25'], when: free, hint: 'Only how it looks: the layout and the numbers stay the same' },
  { key: 'elk.algorithm', label: 'Algorithm', values: ['layered', 'stress', 'force', 'mrtree', 'radial'], when: isElk },
  { key: 'elk.direction', label: 'Direction', values: ['LEFT', 'RIGHT', 'DOWN', 'UP'], when: (p) => layered(p) || get(p, 'elk.algorithm') === 'mrtree' },
  { key: 'partition', label: 'One column per type', values: ['type', 'none'], when: layered, hint: 'Off lets ELK give "requires" and "part of" their own columns' },
  { key: 'elk.edgeRouting', label: 'Lines', values: ['ORTHOGONAL', 'SPLINES', 'POLYLINE'], when: layered },
  { key: 'elk.layered.edgeRouting.splines.mode', label: 'Splines', values: ['SLOPPY', 'CONSERVATIVE'], when: (p) => layered(p) && get(p, 'elk.edgeRouting') === 'SPLINES' },
  { key: 'ports', label: 'Ports', values: ['none', 'shared', 'sides'], when: layered, hint: 'shared: lines of one kind meet a belief at one point. sides: against on one side, for on the other' },
  { key: 'elk.layered.mergeEdges', label: 'Merge lines', values: ['false', 'true'], when: layered, hint: 'Lines into one card share a point, a kind of bundling' },
  { key: 'elk.layered.crossingMinimization.strategy', label: 'Crossings', values: ['LAYER_SWEEP', 'MEDIAN_LAYER_SWEEP', 'NONE'], when: layered },
  { key: 'elk.layered.thoroughness', label: 'Thoroughness', values: ['7', '20', '100'], when: layered },
  { key: 'elk.layered.considerModelOrder.strategy', label: 'Keep our order', values: ['NONE', 'NODES_AND_EDGES', 'PREFER_NODES', 'PREFER_EDGES'], when: layered, hint: 'Our order is the one the columns use: evidence next to the beliefs it is about' },
  { key: 'elk.layered.nodePlacement.strategy', label: 'Placement', values: ['BRANDES_KOEPF', 'NETWORK_SIMPLEX', 'LINEAR_SEGMENTS', 'SIMPLE'], when: layered },
  { key: 'elk.layered.spacing.nodeNodeBetweenLayers', label: 'Column gap', values: ['160', '80', '300', '500'], when: layered },
  { key: 'elk.stress.desiredEdgeLength', label: 'Line length', values: ['400', '250', '700'], when: (p) => isElk(p) && get(p, 'elk.algorithm') === 'stress' },
  { key: 'elk.force.model', label: 'Model', values: ['FRUCHTERMAN_REINGOLD', 'EADES'], when: (p) => isElk(p) && get(p, 'elk.algorithm') === 'force' },
  { key: 'elk.force.repulsion', label: 'Repulsion', values: ['5', '1', '20'], when: (p) => isElk(p) && get(p, 'elk.algorithm') === 'force' },
  { key: 'radial.edges', label: 'Lines', values: ['bundle', 'straight'], when: (p) => get(p, 'layout') === 'radial' },
  { key: 'radial.tension', label: 'Bundling', values: ['0.85', '1', '0.6', '0.3'], when: (p) => get(p, 'layout') === 'radial' && get(p, 'radial.edges') === 'bundle' },
  { key: 'radial.spread', label: 'Evidence', values: ['links', 'even'], when: (p) => get(p, 'layout') === 'radial', hint: 'links: as close as possible to its beliefs. even: evenly spaced in that order' },
  { key: 'radial.gap', label: 'Ring gap', values: ['120', '60', '250'], when: (p) => get(p, 'layout') === 'radial' },
]
/** Params that change how cards look but not where they go. */
export const VIEW_ONLY = ['zoom']

export const PRESETS: Record<string, Params> = {
  'columns (today)': { layout: 'columns' },
  'ELK layered': { layout: 'elk' },
  'ELK layered, our order': { layout: 'elk', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES' },
  'ELK layered, shared ports': { layout: 'elk', ports: 'shared' },
  'ELK layered, ports on sides': { layout: 'elk', ports: 'sides' },
  'ELK layered, merged lines': { layout: 'elk', 'elk.layered.mergeEdges': 'true' },
  'ELK layered, splines': { layout: 'elk', 'elk.edgeRouting': 'SPLINES' },
  'ELK layered, free columns': { layout: 'elk', partition: 'none' },
  'ELK layered, compact, down': { layout: 'elk', cards: 'compact', 'elk.direction': 'DOWN' },
  'ELK stress': { layout: 'elk', 'elk.algorithm': 'stress' },
  'ELK force': { layout: 'elk', 'elk.algorithm': 'force' },
  'radial, bundled': { layout: 'radial' },
  'radial, bundled, compact': { layout: 'radial', cards: 'compact' },
  'radial, even': { layout: 'radial', 'radial.spread': 'even' },
  'radial, straight': { layout: 'radial', 'radial.edges': 'straight' },
}

// ---- Numbers

export type Metrics = { crossings: number; throughCards: number; ink: number; area: number; longest: number; ms?: number }
export const METRICS: { key: keyof Metrics; label: string; hint: string; unit?: string }[] = [
  { key: 'crossings', label: 'Crossings', hint: 'Pairs of lines that cross, not counting lines that meet at a card' },
  { key: 'throughCards', label: 'Through cards', hint: 'Times a line runs under a card it isn’t linked to' },
  { key: 'ink', label: 'Ink', hint: 'Length of all lines together', unit: 'k px' },
  { key: 'longest', label: 'Longest', hint: 'Longest line', unit: 'px' },
  { key: 'area', label: 'Area', hint: 'Size of the whole drawing', unit: 'M px²' },
  { key: 'ms', label: 'Time', hint: 'Time to work out the layout', unit: 'ms' },
]

type Seg = [number, number, number, number]
const cross = ([a, b, c, d]: Seg, [e, f, g, h]: Seg) => {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px))
  return o(a, b, c, d, e, f) * o(a, b, c, d, g, h) < 0 && o(e, f, g, h, a, b) * o(e, f, g, h, c, d) < 0
}
const inside = (x: number, y: number, r: Rect) => x > r.x + 2 && x < r.x + r.w - 2 && y > r.y + 2 && y < r.y + r.h - 2

/**
 * Measures the lines as drawn: each path in the SVG, cut into short pieces. Rects are cards in the SVG's coordinates.
 * Lines are `.line` groups with data-ends.
 */
export function measure(svg: SVGSVGElement, rects: Map<string, Rect>, width: number, height: number): Metrics {
  const lines = [...svg.querySelectorAll<SVGGElement>('.line')].map((g) => {
    const path = g.querySelector<SVGPathElement>('path:not(.hit)')!
    const length = path.getTotalLength()
    const n = Math.max(2, Math.ceil(length / 25))
    const pts = Array.from({ length: n + 1 }, (_, i) => path.getPointAtLength((length * i) / n))
    return { ends: g.dataset.ends!.split(' '), length, segs: pts.slice(1).map((p, i): Seg => [pts[i].x, pts[i].y, p.x, p.y]), pts }
  })
  let crossings = 0
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const [a, b] = [lines[i], lines[j]]
    if (a.ends.some((e) => b.ends.includes(e))) continue
    if (a.segs.some((s) => b.segs.some((t) => cross(s, t)))) crossings++
  }
  let throughCards = 0
  for (const l of lines) for (const [id, r] of rects) if (!l.ends.includes(id) && l.pts.some((p) => inside(p.x, p.y, r))) throughCards++
  const lengths = lines.map((l) => l.length)
  return {
    crossings, throughCards,
    ink: Math.round(lengths.reduce((s, x) => s + x, 0) / 100) / 10, longest: Math.round(Math.max(0, ...lengths)),
    area: Math.round((width * height) / 1e5) / 10,
  }
}

// ---- Panel

export type LabHost = {
  cases: { file: string; name: string }[]
  /** Shows a case with these params, and resolves once it is laid out and measured. */
  show(file: string, params: Params): Promise<Metrics>
  current(): { file: string; params: Params }
}

let host: LabHost
const panel = document.createElement('aside')
panel.className = 'lab'
let results: { preset: string; file: string; m: Metrics }[] = []
let last: Metrics | undefined

export function mount(h: LabHost) {
  host = h
  document.body.append(panel)
  panel.addEventListener('change', (e) => {
    const el = e.target as HTMLSelectElement
    const { file, params } = host.current()
    if (el.dataset.preset !== undefined) {
      const zoom = params.zoom
      void host.show(file, { ...PRESETS[el.value], ...(zoom ? { zoom } : {}) })
      return
    }
    const next = { ...params }
    if (el.value === OPTIONS.find((o) => o.key === el.dataset.key)?.values[0]) delete next[el.dataset.key!]
    else next[el.dataset.key!] = el.value
    void host.show(file, next)
  })
  panel.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement
    const run = t.closest<HTMLElement>('[data-run]')?.dataset.run
    const row = t.closest<HTMLElement>('[data-load]')
    if (row) return void host.show(row.dataset.file!, PRESETS[row.dataset.load!])
    if (run === 'hide') { panel.classList.toggle('folded'); return }
    if (run === 'clear') { results = []; render(); return }
    if (!run) return
    // Compare: every preset on this case or on all, one after another, then back to where we were.
    const back = host.current()
    const files = run === 'all' ? host.cases.map((c) => c.file) : [back.file]
    results = []
    panel.classList.add('busy')
    for (const file of files) for (const [preset, params] of Object.entries(PRESETS)) {
      results.push({ preset, file, m: await host.show(file, params) })
      render()
    }
    panel.classList.remove('busy')
    await host.show(back.file, back.params)
    console.table(results.map((r) => ({ preset: r.preset, case: caseName(r.file), ...r.m })))
  })
  render()
}

const caseName = (file: string) => file.replace(/^.*\/|\.yaml$/g, '')
const esc = (s: unknown) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)

export function report(m: Metrics) {
  last = m
  render()
}

function render() {
  if (!host) return
  const { params, file } = host.current()
  const preset = Object.entries(PRESETS).find(([, p]) => {
    const strip = (x: Params) => JSON.stringify(Object.entries(x).filter(([k]) => !VIEW_ONLY.includes(k)).sort())
    return strip(p) === strip(Object.fromEntries(Object.entries(params).filter(([k, v]) => v !== OPTIONS.find((o) => o.key === k)?.values[0] || k === 'layout')))
  })?.[0]
  const extra = Object.entries(params).filter(([k]) => !OPTIONS.some((o) => o.key === k))
  const select = (o: Option) => {
    const value = get(params, o.key)
    const values = o.values.includes(value) ? o.values : [...o.values, value]
    return `<label title="${esc(o.hint ?? o.key)}"><span>${esc(o.label)}</span><select data-key="${esc(o.key)}">
      ${values.map((v) => `<option ${v === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`
  }
  const files = [...new Set(results.map((r) => r.file))]
  const best = (f: string, k: keyof Metrics) => Math.min(...results.filter((r) => r.file === f).map((r) => r.m[k] ?? Infinity))
  const cols: (keyof Metrics)[] = ['crossings', 'throughCards', 'ink', 'area']
  panel.innerHTML = `
    <header><b>Layout lab</b><button data-run="hide" title="Fold">▾</button></header>
    <div class="body">
      <label><span>Preset</span><select data-preset>${preset ? '' : '<option selected>(custom)</option>'}
        ${Object.keys(PRESETS).map((p) => `<option ${p === preset ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      ${OPTIONS.filter((o) => !o.when || o.when(params)).map(select).join('')}
      ${extra.length ? `<p class="quiet">Also from the URL: ${extra.map(([k, v]) => `<code>${esc(k)}=${esc(v)}</code>`).join(' ')}</p>` : ''}
      ${last ? `<dl class="metrics">${METRICS.filter((m) => last![m.key] !== undefined).map((m) => `<div title="${esc(m.hint)}"><dt>${m.label}</dt><dd>${last![m.key]}${m.unit ? ` <small>${m.unit}</small>` : ''}</dd></div>`).join('')}</dl>` : ''}
      <p class="buttons"><button data-run="one">Compare presets on ${esc(caseName(file))}</button><button data-run="all">…on all cases</button>
        ${results.length ? '<button data-run="clear">Clear</button>' : ''}</p>
      ${results.length ? `<table><thead><tr><th>Preset</th>${files.map((f) => `<th colspan="${cols.length}">${esc(caseName(f))}</th>`).join('')}</tr>
        <tr><th></th>${files.map(() => cols.map((k) => `<th title="${esc(METRICS.find((m) => m.key === k)!.hint)}">${METRICS.find((m) => m.key === k)!.label}</th>`).join('')).join('')}</tr></thead>
        <tbody>${Object.keys(PRESETS).filter((p) => results.some((r) => r.preset === p)).map((p) => `<tr>
          <th>${esc(p)}</th>${files.map((f) => {
            const r = results.find((x) => x.preset === p && x.file === f)
            return cols.map((k) => r ? `<td data-load="${esc(p)}" data-file="${esc(f)}" class="${r.m[k] === best(f, k) ? 'best' : ''}">${r.m[k]}</td>` : '<td></td>').join('')
          }).join('')}</tr>`).join('')}</tbody></table>
        <p class="quiet">Lower is better in every column. Click a number to open that layout.</p>` : ''}
    </div>`
}
