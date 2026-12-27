// Turns HTML character codes ("&amp;", "&#39;", "&lt;") back into the characters
// they stand for, in text that is shown as text.
//
// Imported SXSK excerpts arrive with "&" encoded twice ("A&amp;amp;M"): one
// decode leaves "A&amp;M", which is what appeared on the site. So codes are
// decoded until none are left, a few rounds at most.
//
// The result is plain text. It is only ever rendered as a React text child, or
// in metadata that Next escapes, so a decoded "<" shows as "<" and can never
// become markup.
const CODE = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decodeOnce(str) {
  return str.replace(CODE, (match, code) => {
    const lower = code.toLowerCase()
    if (lower[0] === '#') {
      const n = lower[1] === 'x' ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10)
      // Leave codes for control characters or impossible values as they are.
      return n >= 32 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : match
    }
    return NAMED[lower]
  })
}

export function decodeEntities(str) {
  if (typeof str !== 'string' || !str.includes('&')) return str
  let text = str
  for (let round = 0; round < 4; round++) {
    const next = decodeOnce(text)
    if (next === text) break
    text = next
  }
  return text
}

// An article's shown text with any leftover codes decoded. Applied when articles
// are read, so rows already stored need no change.
export function readableArticle(article) {
  if (!article) return article
  const out = { ...article }
  for (const key of ['title', 'title_ko', 'content', 'content_ko']) {
    if (key in out) out[key] = decodeEntities(out[key])
  }
  return out
}
