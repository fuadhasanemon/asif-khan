/**
 * Takes contact details and long numbers out of a question before it is saved
 * or sent anywhere. Years, figures such as 3,000,000 and DOIs stay, because
 * questions about the record need them. Bengali digits count as digits.
 */
const D = "[0-9০-৯]"
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu
const DOI = /10\.\d{4,9}\/\S+/g
/** Groups of digits joined by spaces, dots, dashes or brackets, as phone and card numbers are. */
const GROUPED = new RegExp(`\\+?\\(?${D}+(?:[\\s().\\-–]{1,3}${D}+)+`, "g")
/** Seven or more digits in a row, with any letters in front (receipt and passport numbers). */
const LONG = new RegExp(`\\+?[A-Za-z]{0,4}${D}{7,}`, "g")
/** A seven-digit local number such as 555-0134. */
const LOCAL = new RegExp(`(?<![0-9০-৯\\-–])${D}{3}[-.]${D}{4}(?![0-9০-৯\\-–])`, "g")

const digits = (s: string) => s.match(new RegExp(D, "g"))?.length ?? 0
const isYears = (s: string) => (s.match(new RegExp(`${D}+`, "g")) ?? []).every((g) => /^(1[89]|20|১[৮৯]|২০)[0-9০-৯]{2}$/.test(g))
const isDate = (s: string) => /^(\d{4}[-.\s]\d{1,2}[-.\s]\d{1,2}|\d{1,2}[-.\s]\d{1,2}[-.\s]\d{4})$/.test(s.trim())

function clean(part: string): string {
  return part
    .replace(GROUPED, (m) => (digits(m) >= 9 && !isYears(m) && !isDate(m) ? "[number removed]" : m))
    .replace(LONG, "[number removed]")
    .replace(LOCAL, "[number removed]")
}

export function redact(text: string): string {
  const safe = text.replace(EMAIL, "[email removed]")
  let out = ""
  let from = 0
  for (const m of safe.matchAll(DOI)) {
    out += clean(safe.slice(from, m.index)) + m[0]
    from = m.index + m[0].length
  }
  return out + clean(safe.slice(from))
}
