// How to find a source, and how to tell that two records are the same one.
import type { Source } from './model.ts'

/** One form for the addresses of the same paper or video. arXiv, PubMed, PMC and YouTube each have several, and other addresses only lose what doesn't matter. */
function samePlace(link: string): string {
  const doi = link.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\..+)$/i)?.[1]
  if (doi) return sameDoi(decodeURIComponent(doi))
  const arxiv = link.match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/(.+?)(?:v\d+)?(?:\.pdf)?$/i)?.[1]
  if (arxiv) return `arxiv:${arxiv.toLowerCase()}`
  const pmc = link.match(/^https?:\/\/(?:www\.ncbi\.nlm\.nih\.gov\/pmc|pmc\.ncbi\.nlm\.nih\.gov)\/articles\/PMC(\d+)\/?$/i)?.[1]
  if (pmc) return `pmc:${pmc}`
  const pubmed = link.match(/^https?:\/\/(?:pubmed\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov\/pubmed)\/(\d+)\/?$/i)?.[1]
  if (pubmed) return `pmid:${pubmed}`
  const video = link.match(/^https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i)?.[1]
  if (video) return `youtube:${video}`
  return link.replace(/#.*$/, '').replace(/\/$/, '').replace(/^https?:\/\/(www\.)?/i, 'https://')
}
/** arXiv also registers a DOI for each preprint. */
const sameDoi = (doi: string) => {
  const preprint = doi.match(/^10\.48550\/arxiv\.(.+)$/i)?.[1]
  return preprint ? `arxiv:${preprint.toLowerCase()}` : `doi:${doi.toLowerCase()}`
}

/** The last digit of an ISBN, which follows from the others. */
const lastOf10 = (nine: string) => { const sum = [...nine].reduce((s, d, i) => s + Number(d) * (10 - i), 0), last = (11 - (sum % 11)) % 11; return last === 10 ? 'X' : String(last) }
const lastOf13 = (twelve: string) => String((10 - ([...twelve].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10)
export const isIsbn10 = (isbn: string) => /^\d{9}[\dX]$/.test(isbn) && lastOf10(isbn.slice(0, 9)) === isbn[9]
export const isIsbn13 = (isbn: string) => /^97[89]\d{10}$/.test(isbn) && lastOf13(isbn.slice(0, 12)) === isbn[12]
const as13 = (isbn10: string) => { const twelve = `978${isbn10.slice(0, 9)}`; return twelve + lastOf13(twelve) }

/** Two sources that share one of these are the same one. */
export function marksOf({ findMe: { doi, isbn10, isbn13, bestlink, freelink, originallink, archivelink } }: Source): string[] {
  const links = [bestlink, freelink, originallink, archivelink].filter((l) => l !== undefined)
  return [...new Set([...links.map(samePlace), ...(doi ? [sameDoi(doi)] : []), ...(isbn10 ? [`isbn:${as13(isbn10)}`] : []), ...(isbn13 ? [`isbn:${isbn13}`] : [])])]
}
