// What a source is found by. One paper has many addresses, so each identifier is brought into one form before it is compared.

/** One form for every way to write the same DOI, arXiv, PubMed or PMC number, such as "doi:10.1000/x". Other addresses only lose what doesn't matter. */
export function identifier(id: string): string {
  const text = id.trim()
  const doi = text.match(/^(?:doi:\s*|(?:https?:\/\/)?(?:dx\.)?doi\.org\/)(10\..+)$/i)?.[1]
  if (doi) {
    // arXiv also registers a DOI for each preprint.
    const preprint = doi.match(/^10\.48550\/arxiv\.(.+)$/i)?.[1]
    return preprint ? identifier(`arxiv:${preprint}`) : `doi:${decodeURIComponent(doi).toLowerCase()}`
  }
  const arxiv = text.match(/^(?:arxiv:\s*|(?:https?:\/\/)?(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/)(.+?)(?:v\d+)?(?:\.pdf)?$/i)?.[1]
  if (arxiv) return `arxiv:${arxiv.toLowerCase()}`
  const pmc = text.match(/^(?:pmc:\s*|(?:https?:\/\/)?(?:www\.ncbi\.nlm\.nih\.gov\/pmc|pmc\.ncbi\.nlm\.nih\.gov)\/articles\/)?PMC(\d+)\/?$/i)?.[1]
  if (pmc) return `pmc:${pmc}`
  const pubmed = text.match(/^(?:pmid:\s*|(?:https?:\/\/)?(?:pubmed\.ncbi\.nlm\.nih\.gov|www\.ncbi\.nlm\.nih\.gov\/pubmed)\/)(\d+)\/?$/i)?.[1]
  if (pubmed) return `pmid:${pubmed}`
  return text.replace(/#.*$/, '').replace(/\/$/, '').replace(/^https?:\/\/(www\.)?/i, 'https://')
}

/** Where a person can open a source, by one of its identifiers. */
export function addressOf(id: string): string | undefined {
  const [, kind, rest] = identifier(id).match(/^(\w+):(.+)$/) ?? []
  if (kind === 'doi') return `https://doi.org/${rest}`
  if (kind === 'arxiv') return `https://arxiv.org/abs/${rest}`
  if (kind === 'pmc') return `https://www.ncbi.nlm.nih.gov/pmc/articles/PMC${rest}/`
  if (kind === 'pmid') return `https://pubmed.ncbi.nlm.nih.gov/${rest}/`
  return /^https?:\/\//.test(id) ? id : undefined
}
