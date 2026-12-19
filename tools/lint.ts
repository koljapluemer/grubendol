// A lint rule for words that a page shows but that aren't in src/locales/. eslint-plugin-i18next finds those within JSX.
// This finds the others: in constants, variables and the HTML that tools/ put together.

/** As far as the rule looks at them. */
type Node = { type: string; parent?: Node; value?: unknown; quasis?: { value: { raw: string } }[]; operator?: string; callee?: { type: string; name?: string }; name?: { name?: unknown } }
type Context = { report: (problem: { node: Node; message: string }) => void }

/** What a reader would see of some HTML. Plain text stays as it is. */
const seen = (text: string) => text
  .replace(/<(style|script)\b[^]*?<\/\1>/g, ' ')
  .replace(/<[a-z!/][^>]*>/gi, (tag) => [...tag.matchAll(/\b(?:alt|title|placeholder|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(' ') || ' ')
/** A word with a capital, or two words in a row. */
export const isProse = (text: string) => /(?<![\p{L}\d_.#-])(\p{Lu}\p{Ll}+|\p{L}+[,;:]? \p{L}{2,})(?![\p{L}\d_(=-])/u.test(seen(text))

/** Places whose strings nobody reads on a page: types, imports, comparisons, class names, styles and errors. */
const isHidden = ({ type, operator, callee, name }: Node) => /^(TSLiteralType|Import|ExportAll)/.test(type)
  || (type === 'BinaryExpression' && operator !== '+')
  || (type === 'NewExpression' && callee?.name === 'Error')
  || (type === 'JSXAttribute' && /^(className|style)$/.test(String(name?.name)))

function check(context: Context, node: Node, text: string) {
  for (let at = node.parent; at; at = at.parent) if (isHidden(at)) return
  if (isProse(text)) context.report({ node, message: 'Put these words into src/locales/ and get them with t()' })
}

export default {
  meta: { name: 'words' },
  rules: {
    'no-prose': {
      create: (context: Context) => ({
        Literal: (node: Node) => { if (typeof node.value === 'string') check(context, node, node.value) },
        // What is filled in stands for a word, but none that is prose by itself.
        TemplateLiteral: (node: Node) => check(context, node, node.quasis!.map((q) => q.value.raw).join('0')),
      }),
    },
  },
}
