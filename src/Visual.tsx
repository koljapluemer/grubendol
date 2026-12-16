// The square in which a visual runs. A visual is a component in src/visuals/ that fills the square, and a piece of evidence names its file.
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'

/** Draws how far an animation is, from 0 to 1. */
type Draw = (progress: number) => void
/** An animated visual hands over what draws it, best in a layout effect, and gets back what ends that. */
export type VisualProps = { animate: (draw: Draw) => () => void }
/** A visual is animated if it says how many milliseconds it takes. It then gets the buttons, and the time is kept here. */
type Module = { default: ComponentType<VisualProps>; duration?: number }

const found = import.meta.glob<Module>('./visuals/*.tsx')
/** How long the finished picture stays before it starts again. */
const REST = 5_000

export function Visual({ name }: { name: string }) {
  const square = useRef<HTMLDivElement>(null)
  const [visual, setVisual] = useState<Module>()
  const [inView, setInView] = useState(false)
  // People who asked for less motion get the finished picture, and can still play it.
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const duration = visual?.duration
  const time = useRef(playing ? 0 : Infinity)
  const draw = useRef<Draw>(undefined)

  const show = useCallback(() => draw.current?.(Math.min(1, time.current / duration!)), [duration])
  const animate = useCallback((d: Draw) => {
    draw.current = d
    show()
    return () => { draw.current = undefined }
  }, [show])

  useEffect(() => {
    let current = true
    const load = found[`./visuals/${name}.tsx`]
    if (load) load().then((m) => { if (current) setVisual(m) }, (e) => console.error(`Visual ${name} failed to load`, e))
    return () => { current = false }
  }, [name])

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)!.isIntersecting))
    observer.observe(square.current!)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!duration || !playing || !inView) return
    let before: number | undefined
    let frame = requestAnimationFrame(function step(now) {
      time.current += now - (before ?? now)
      if (time.current > duration + REST) time.current = 0
      before = now
      show()
      frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [duration, playing, inView, show])

  const restart = () => { time.current = 0; show(); setPlaying(true) }
  // Playing a finished picture starts it again at once, instead of after the rest.
  const toggle = () => { if (!playing && time.current >= duration!) restart(); else setPlaying(!playing) }

  const Drawing = visual?.default
  const Icon = playing ? Pause : Play
  const label = playing ? 'Pause' : 'Play'
  // The square has its size before the visual is there, so the layout never waits for it.
  return <div ref={square} className="visual">
    {Drawing && <Drawing animate={animate} />}
    {/* Not panning from the buttons also keeps quick clicks on them from zooming in. */}
    {duration && <div className="controls nopan">
      <button aria-label="Restart" title="Restart" onClick={restart}><RotateCcw size={16} aria-hidden /></button>
      <button aria-label={label} title={label} onClick={toggle}><Icon size={16} fill="currentColor" aria-hidden /></button>
    </div>}
  </div>
}
