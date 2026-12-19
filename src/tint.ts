// The colours of phrases, as CSS. The phrases only say hue and strength, the lightness that suits the light background is added here.
import { createContext, useContext } from 'react'
import type { Color, Phrase } from './model.ts'

/** On a dark background this would be `oklch(0.78 ${strength * 0.14} ${hue})`. Not with light-dark(), which Safari only has since iOS 17.5 and the build only replaces in style sheets. */
export const css = ({ hue, strength }: Color) => `oklch(0.5 ${strength * 0.16} ${hue})`

export const Phrases = createContext<Map<string, Phrase>>(new Map())

/** Looks up the colour of a wording. There is none if it isn't among the phrases. */
export function useTint() {
  const phrases = useContext(Phrases)
  return (text: string) => {
    const phrase = phrases.get(text)
    return phrase && css(phrase.color)
  }
}
