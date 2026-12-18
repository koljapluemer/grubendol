// The colours of phrases, as CSS. The phrases only say hue and strength, the lightness that suits the background is added here.
import { createContext, useContext } from 'react'
import { phraseKey, type Color, type Phrase } from './model.ts'

export const css = ({ hue, strength }: Color) => `light-dark(oklch(0.5 ${strength * 0.16} ${hue}), oklch(0.78 ${strength * 0.14} ${hue}))`

export const Phrases = createContext<Map<string, Phrase>>(new Map())

/** Looks up the colour of a wording. There is none if it isn't among the phrases. */
export function useTint() {
  const phrases = useContext(Phrases)
  return (use: Phrase['use'], text: string) => {
    const phrase = phrases.get(phraseKey(use, text))
    return phrase && css(phrase.color)
  }
}
