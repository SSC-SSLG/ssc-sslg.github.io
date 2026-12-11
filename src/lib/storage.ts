// Everything the phone remembers lives here. localStorage can throw (private mode,
// storage disabled), so every access is guarded.

export type StudentProfile = {
  studentId: string
  fullName: string
  adviser: string
  registeredAt: string
}

const PROFILE_KEY = 'qr-att.profile.v1'
const DEVICE_KEY = 'qr-att.deviceId.v1'

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    /* storage unavailable: the app still works for this session */
  }
}

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

let memoryDeviceId: string | null = null

/** A random ID for this phone. Created once and kept even when the student re-registers. */
export function getDeviceId(): string {
  const existing = read(DEVICE_KEY)
  if (existing) return existing
  memoryDeviceId ??= uuid()
  write(DEVICE_KEY, memoryDeviceId)
  return memoryDeviceId
}

export function getProfile(): StudentProfile | null {
  const raw = read(PROFILE_KEY)
  if (!raw) return null
  try {
    const p = JSON.parse(raw) as Partial<StudentProfile>
    if (typeof p.studentId === 'string' && typeof p.fullName === 'string' && typeof p.adviser === 'string') {
      return { studentId: p.studentId, fullName: p.fullName, adviser: p.adviser, registeredAt: p.registeredAt ?? '' }
    }
  } catch {
    /* corrupted: treat as not registered */
  }
  return null
}

export function saveProfile(profile: StudentProfile) {
  write(PROFILE_KEY, JSON.stringify(profile))
}

/**
 * Removes the student profile. The device ID is intentionally kept: otherwise
 * "re-register" would be a way around the one-phone-per-student-per-event rule.
 */
export function clearProfile() {
  try {
    window.localStorage.removeItem(PROFILE_KEY)
    window.localStorage.removeItem(LAST_KEY)
  } catch {
    /* ignore */
  }
}

// ---- Last time-in / time-out on this phone (shown on the home screen) ----

const LAST_KEY = 'qr-att.last.v1'

export type LastActivity = {
  mode: 'in' | 'out'
  eventName: string
  /** e.g. "8:14 AM" */
  time: string
  /** YYYY-MM-DD on the phone, to label it "Today" */
  day: string
}

export function getLastActivity(): LastActivity | null {
  const raw = read(LAST_KEY)
  if (!raw) return null
  try {
    const a = JSON.parse(raw) as Partial<LastActivity>
    if ((a.mode === 'in' || a.mode === 'out') && typeof a.eventName === 'string' && typeof a.time === 'string') {
      return { mode: a.mode, eventName: a.eventName, time: a.time, day: a.day ?? '' }
    }
  } catch {
    /* ignore */
  }
  return null
}

export function saveLastActivity(a: LastActivity) {
  write(LAST_KEY, JSON.stringify(a))
}

/** Today's date on this phone as YYYY-MM-DD. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
