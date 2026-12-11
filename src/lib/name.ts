// Name normalization. Keep in sync with cleanName_/properCase_/buildFullName_ in apps-script/Code.gs
// (the server is the source of truth; this copy is only used for the live preview).

const DISALLOWED = /[^A-Za-zÀ-ÖØ-öø-ÿ\s.'-]/g

export function cleanName(value: string): string {
  return value
    .replace(DISALLOWED, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.'\-\s]+/, '')
    .replace(/[\s'-]+$/, '')
}

export function properCase(value: string): string {
  return cleanName(value)
    .toLowerCase()
    .replace(/(^|[\s\-'.])([a-zà-öø-ÿ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
}

export function cleanInitial(value: string): string {
  return cleanName(value).replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '').slice(0, 1).toUpperCase()
}

/** `DELA CRUZ, Juan D.` */
export function buildFullName(lastName: string, firstName: string, mi: string): string {
  const last = properCase(lastName).toUpperCase()
  const first = properCase(firstName)
  const initial = cleanInitial(mi)
  if (!last || !first) return ''
  return `${last}, ${first}${initial ? ` ${initial}.` : ''}`
}

/** "1" -> "1st Year". Older registrations stored a grade (7-12): shown as "Grade 10". */
export function yearLevel(value: string): string {
  const n = Number(value)
  if (n >= 1 && n <= 5) return `${n}${['st', 'nd', 'rd', 'th', 'th'][n - 1]} Year`
  return `Grade ${value}`
}
