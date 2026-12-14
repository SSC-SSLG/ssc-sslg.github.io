// Typed client for the Google Apps Script backend.
// Requests are sent as text/plain so the browser does not do a CORS preflight
// (Apps Script cannot answer OPTIONS requests).

const API_URL = (import.meta.env.VITE_API_URL ?? '').trim()
const DEFAULT_TIMEOUT_MS = 20_000

// ---------- Types ----------

export type Student = {
  studentId: string
  lastName: string
  firstName: string
  mi: string
  fullName: string
  grade: string
  section: string
  adviser: string
  existing: boolean
}

export type ScanMode = 'in' | 'out'

/** Result of a successful time-in or time-out. */
export type ScanResult = {
  fullName: string
  eventName: string
  /** e.g. "8:14 AM" (Asia/Manila) */
  time: string
  /** e.g. "12/11/2026 08:14:03 AM" */
  timeFull: string
  /** Time-out only: when they timed in, e.g. "7:42 AM" */
  timeIn?: string
}

export type EventItem = {
  eventId: string
  name: string
  /** YYYY-MM-DD */
  date: string
  /** HH:mm (24h, Manila) */
  startTime: string
  endTime: string
  active: boolean
  createdAt: string
  /** What students must bring, shown on their phone while Time In is open. Empty if none. */
  requirements: string
  /** Time Out is closed until the super admin opens it. */
  timeOutOpen: boolean
  /** Time In is closed until the super admin opens it. */
  timeInOpen: boolean
}

export type NewEvent = Pick<EventItem, 'name' | 'date' | 'startTime' | 'endTime' | 'requirements'>

/** A student's time-in/out for one of today's events. */
export type StatusRecord = {
  eventId: string
  eventName: string
  active: boolean
  /** The super admin has opened Time Out for this event. */
  timeOutOpen: boolean
  timeIn: string
  /** Empty until they time out. */
  timeOut: string
}

export type StudentStatus = {
  today: string
  records: StatusRecord[]
  /** An event open today that this student hasn't timed into yet. */
  canTimeIn: boolean
  /** Names of those events (for the Time In button). */
  openEvents?: string[]
  /** Requirements of those open events (only events that have some). */
  requirements: { eventName: string; text: string }[]
}

export type StudentListItem = {
  studentId: string
  fullName: string
  /** Empty for students who registered before these fields existed. */
  grade: string
  section: string
  adviser: string
  /** e.g. "12/11/2026 8:14 AM" */
  registeredAt: string
  /** False after an organizer cleared their Device ID in the sheet. */
  hasPhone: boolean
}

/** Desk result: the usual result plus who was timed in or out. */
export type StaffScanResult = ScanResult & { yearLevel: string; section: string }

export type WalkInStudent = { lastName: string; firstName: string; mi: string; grade: string; section: string; adviser: string }
export type WalkInResult = StaffScanResult & { existing?: boolean }
/** One registered student at the attendance desk. Times are '' until done. */
export type DeskItem = { studentId: string; fullName: string; yearLevel: string; section: string; timeIn: string; timeOut: string }

export type AdminRole = 'super' | 'staff'

export type LoginResult = { token: string; expiresAt: number; role: AdminRole }

// ---------- Errors ----------

export class ApiError extends Error {
  readonly code: string
  constructor(message: string, code: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message
  if (err instanceof Error) return err.message
  return 'Something went wrong. Please try again.'
}

// ---------- Admin session (sessionStorage: cleared when the tab closes) ----------

const TOKEN_KEY = 'qr-att.adminToken'
const ROLE_KEY = 'qr-att.adminRole'
export const ADMIN_SESSION_EVENT = 'qr-att:admin-session'

export const adminSession = {
  get(): string | null {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  /** Only decides what the admin pages show; the server checks the role on every request. */
  role(): AdminRole {
    try {
      return window.sessionStorage.getItem(ROLE_KEY) === 'super' ? 'super' : 'staff'
    } catch {
      return 'staff'
    }
  },
  set(token: string, role: AdminRole) {
    try {
      window.sessionStorage.setItem(TOKEN_KEY, token)
      window.sessionStorage.setItem(ROLE_KEY, role)
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(ADMIN_SESSION_EVENT))
  },
  clear() {
    try {
      window.sessionStorage.removeItem(TOKEN_KEY)
      window.sessionStorage.removeItem(ROLE_KEY)
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new Event(ADMIN_SESSION_EVENT))
  },
}

// ---------- Core request ----------

// ---------- Maintenance mode ----------

// Any student request answered with MAINTENANCE switches the student app to the maintenance page.
const maintenanceListeners = new Set<() => void>()
export function onMaintenance(fn: () => void): () => void {
  maintenanceListeners.add(fn)
  return () => maintenanceListeners.delete(fn)
}

type RequestOptions = { admin?: boolean; timeoutMs?: number }

type ApiResponse<T> = { ok: true; data: T } | { ok: false; error: string; code: string }

async function request<T>(action: string, params: Record<string, unknown> = {}, opts: RequestOptions = {}): Promise<T> {
  if (!API_URL) {
    throw new ApiError('The app is not configured yet (VITE_API_URL is missing).', 'CONFIG')
  }

  const body: Record<string, unknown> = { ...params, action }
  if (opts.admin) {
    const token = adminSession.get()
    if (!token) {
      adminSession.clear()
      throw new ApiError('Please log in again.', 'UNAUTHORIZED')
    }
    body.token = token
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS)

  let json: ApiResponse<T>
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: 'follow',
      cache: 'no-store',
      credentials: 'omit',
    })
    if (!res.ok) throw new ApiError(`Server error (${res.status}). Please try again.`, 'HTTP_ERROR')
    try {
      json = (await res.json()) as ApiResponse<T>
    } catch {
      throw new ApiError('Unexpected response from the server. Please try again.', 'BAD_RESPONSE')
    }
  } catch (err) {
    if (err instanceof ApiError) throw err
    if (controller.signal.aborted) {
      throw new ApiError('The server took too long to answer. Check your connection and try again.', 'TIMEOUT')
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError('You are offline. Connect to the internet and try again.', 'OFFLINE')
    }
    throw new ApiError("Can't reach the server. Check your internet connection and try again.", 'NETWORK')
  } finally {
    window.clearTimeout(timer)
  }

  if (!json || typeof json !== 'object' || typeof json.ok !== 'boolean') {
    throw new ApiError('Unexpected response from the server. Please try again.', 'BAD_RESPONSE')
  }
  if (!json.ok) {
    if (json.code === 'UNAUTHORIZED' && opts.admin) adminSession.clear()
    if (json.code === 'MAINTENANCE' && !opts.admin) maintenanceListeners.forEach((fn) => fn())
    throw new ApiError(json.error || 'Request failed.', json.code || 'ERROR')
  }
  return json.data
}

// ---------- Public actions ----------

export const api = {

  register: (p: { lastName: string; firstName: string; mi: string; grade: string; section: string; adviser: string; deviceId: string }) =>
    request<Student>('register', p, { timeoutMs: 30_000 }),

  getStatus: (p: { studentId: string; deviceId: string }) => request<StudentStatus>('getStatus', p),
  /** Fails with MAINTENANCE while maintenance mode is on. */
  ping: () => request<null>('ping'),

  // ---------- Admin actions ----------

  adminLogin: (password: string) => request<LoginResult>('adminLogin', { password }),
  adminLogout: () => request<null>('adminLogout', {}, { admin: true }),
  getEvents: () => request<EventItem[]>('getEvents', {}, { admin: true }),
  getStudents: () => request<StudentListItem[]>('getStudents', {}, { admin: true }),
  deleteStudent: (studentId: string) => request<StudentListItem[]>('deleteStudent', { studentId }, { admin: true }),
  createEvent: (e: NewEvent) => request<EventItem>('createEvent', e, { admin: true }),
  setEventActive: (eventId: string, active: boolean) =>
    request<EventItem>('setEventActive', { eventId, active }, { admin: true }),
  deleteEvent: (eventId: string) => request<null>('deleteEvent', { eventId }, { admin: true }),
  setTimeOutOpen: (eventId: string, open: boolean) =>
    request<EventItem>('setTimeOutOpen', { eventId, open }, { admin: true }),
  setTimeInOpen: (eventId: string, open: boolean) =>
    request<EventItem>('setTimeInOpen', { eventId, open }, { admin: true }),
  updateEvent: (eventId: string, e: NewEvent) => request<EventItem>('updateEvent', { ...e, eventId }, { admin: true }),
  getSheetUrl: () => request<string>('getSheetUrl', {}, { admin: true }),
  walkInTimeIn: (eventId: string, s: WalkInStudent) =>
    request<WalkInResult>('walkInTimeIn', { ...s, eventId }, { admin: true, timeoutMs: 30_000 }),
  getDeskRoster: (eventId: string) => request<DeskItem[]>('getDeskRoster', { eventId }, { admin: true, timeoutMs: 30_000 }),
  deskTimeIn: (eventId: string, studentId: string) =>
    request<StaffScanResult>('deskTimeIn', { eventId, studentId }, { admin: true, timeoutMs: 30_000 }),
  walkInTimeOut: (eventId: string, studentId: string) =>
    request<WalkInResult>('walkInTimeOut', { eventId, studentId }, { admin: true, timeoutMs: 30_000 }),
  getMaintenance: () => request<boolean>('getMaintenance', {}, { admin: true }),
  setMaintenance: (on: boolean) => request<boolean>('setMaintenance', { on }, { admin: true }),
}
