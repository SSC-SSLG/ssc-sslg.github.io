// Everything the phone remembers lives here. localStorage can throw (private mode,
// storage disabled), so every access is guarded.

export type StudentProfile = {
  studentId: string
  fullName: string
  /** Missing for students who registered before these fields existed. */
  grade?: string
  section?: string
  adviser?: string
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
    if (typeof p.studentId === 'string' && typeof p.fullName === 'string') {
      return {
        studentId: p.studentId,
        fullName: p.fullName,
        grade: p.grade,
        section: p.section,
        adviser: p.adviser,
        registeredAt: p.registeredAt ?? '',
      }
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
  } catch {
    /* ignore */
  }
}

