// The small stubs beside cards that say how many more cards those are linked to.
import { boxAround, centerOf, type Box, type Point } from './geometry.ts'

export const SIDES = ['right', 'left', 'bottom', 'top'] as const
export type Side = typeof SIDES[number]

/** Stubs and the buttons that open cards grow up to twice their size as the view zooms out, so that they can still be seen and hit. */
export const controlScale = (zoom: number) => Math.min(2, Math.max(1, 0.7 / zoom))
/** Room for a stub at its largest, and how far it then is from its card. That is twice what style.css says. */
const STUB = { width: 64, height: 44 }
const AWAY = 24

/** The room a stub takes beside its card. */
export function stubBox(card: Box, side: Side): Box {
  const { x, y } = centerOf(card)
  const [across, down] = [card.width / 2 + AWAY + STUB.width / 2, card.height / 2 + AWAY + STUB.height / 2]
  return boxAround({ x: x + (side === 'right' ? across : side === 'left' ? -across : 0), y: y + (side === 'bottom' ? down : side === 'top' ? -down : 0) }, STUB)
}

/** The side that points away from the middle, where the rings leave room for a stub. */
export const outward = (card: Box, middle: Point): Side => {
  const { x, y } = centerOf(card)
  if (Math.abs(x - middle.x) >= Math.abs(y - middle.y)) return x < middle.x ? 'left' : 'right'
  return y < middle.y ? 'top' : 'bottom'
}
