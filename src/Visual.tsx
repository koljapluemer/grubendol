// The square in which a visual runs. A visual is a component in src/visuals/ that fills the square, and a piece of evidence names its file.
import { useEffect, useRef, useState, type ComponentType } from 'react'

/** `playing` is false while the square is out of view, and always for people who asked for less motion. A visual must make sense while still. */
export type VisualProps = { playing: boolean }

const found = import.meta.glob<{ default: ComponentType<VisualProps> }>('./visuals/*.tsx')

export function Visual({ name }: { name: string }) {
  const square = useRef<HTMLDivElement>(null)
  const [Drawing, setDrawing] = useState<ComponentType<VisualProps>>()
  const [inView, setInView] = useState(false)
  const [still, setStill] = useState(false)

  useEffect(() => {
    let current = true
    const load = found[`./visuals/${name}.tsx`]
    if (load) load().then((m) => { if (current) setDrawing(() => m.default) }, (e) => console.error(`Visual ${name} failed to load`, e))
    return () => { current = false }
  }, [name])

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)!.isIntersecting))
    observer.observe(square.current!)
    const query = matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => setStill(query.matches)
    read()
    query.addEventListener('change', read)
    return () => { observer.disconnect(); query.removeEventListener('change', read) }
  }, [])

  // The square has its size before the visual is there, so the layout never waits for it.
  return <div ref={square} className="visual">{Drawing && <Drawing playing={inView && !still} />}</div>
}
