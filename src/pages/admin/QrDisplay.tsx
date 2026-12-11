import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { AlertTriangle, ArrowLeft, LogIn, LogOut, Maximize, WifiOff } from 'lucide-react'
import { api, ApiError, errorMessage, type QrToken, type ScanMode } from '@/lib/api'
import { formatDate, to12h } from '@/lib/time'
import { cn } from '@/lib/utils'

const COUNT_REFRESH_MS = 10_000

export default function QrDisplay() {
  const { eventId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const kind: ScanMode = params.get('kind') === 'out' ? 'out' : 'in'
  const setKind = (k: ScanMode) => setParams(k === 'out' ? { kind: 'out' } : {}, { replace: true })
  const [token, setToken] = useState<QrToken | null>(null)
  const [images, setImages] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  // Time Out QR asked for while the super admin hasn't opened Time Out.
  const [closed, setClosed] = useState('')
  const [now, setNow] = useState(() => Date.now())
  // Server clock minus this device's clock (ms), from the fastest round trip so far.
  const offset = useRef(0)
  const bestRtt = useRef(Infinity)

  // Fetch a token just after every period boundary, and at least every 10s for the live count.
  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    // Switching between Time In and Time Out: drop the old code at once.
    setImages({})
    setToken(null)
    setClosed('')

    const load = async () => {
      let failed = false
      let periodMs = 30_000
      try {
        const t0 = Date.now()
        const t = await api.getQrToken(eventId, kind)
        const t1 = Date.now()
        if (cancelled) return
        periodMs = t.periodSeconds * 1000
        // Latency is unknown per direction; half the round trip is the usual estimate. The bar
        // creeps up so a fresh sample eventually replaces an old one if the device clock changes.
        bestRtt.current += 50
        if (t1 - t0 <= bestRtt.current) {
          bestRtt.current = t1 - t0
          offset.current = t.serverTime + (t1 - t0) / 2 - t1
        }
        const urls: Record<string, string> = {}
        for (const qr of [t.qr, t.nextQr]) {
          urls[qr] = await QRCode.toDataURL(qr, { errorCorrectionLevel: 'M', margin: 1, width: 900 })
        }
        if (cancelled) return
        setImages(urls)
        setToken(t)
        setError('')
        setClosed('')
      } catch (err) {
        if (cancelled) return
        failed = true
        if (err instanceof ApiError && (err.code === 'EVENT_NOT_FOUND' || err.code === 'VALIDATION')) {
          setFatal(err.message)
          return
        }
        if (err instanceof ApiError && err.code === 'TIME_OUT_CLOSED') {
          // Keep checking, so the code appears as soon as Time Out is opened.
          setClosed(err.message)
          setToken(null)
          setError('')
        } else setError(errorMessage(err))
      }
      if (cancelled) return
      const serverNow = Date.now() + offset.current
      const msToBoundary = periodMs - (serverNow % periodMs)
      timer = window.setTimeout(load, failed ? 3000 : Math.min(COUNT_REFRESH_MS, msToBoundary + 500))
    }

    void load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [eventId, kind])

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])

  // Keep the laptop/TV screen awake while projecting.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    const request = async () => {
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null
      } catch {
        /* not supported or denied */
      }
    }
    void request()
    const onVisible = () => document.visibilityState === 'visible' && void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => {})
    }
  }, [])

  const periodMs = (token?.periodSeconds ?? 30) * 1000
  const serverNow = now + offset.current
  const current = Math.floor(serverNow / periodMs)
  // Show the code for the server's current period; the server also accepts the previous one,
  // so nextQr stays usable one extra period if a fetch is late.
  const qr = !token
    ? ''
    : current === token.period
      ? token.qr
      : current === token.period + 1 || current === token.period + 2
        ? token.nextQr
        : ''
  const img = qr ? images[qr] : ''
  const stale = !!token && !qr
  const msLeft = periodMs - (serverNow % periodMs)
  const secondsLeft = Math.ceil(msLeft / 1000)
  const progress = msLeft / periodMs

  // No usable code (scans would be rejected): show why instead of the QR and its timer.
  const pause = pauseReason(token, kind, closed, serverNow)
  const paused = !!pause

  const goFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen?.().catch(() => {})
  }

  if (fatal) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-semibold">{fatal}</p>
        <Link to="/admin/events" className="underline">
          Back to events
        </Link>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-white text-slate-900">
      {/* Own row (not floating) so it can't cover the Time In / Time Out switch on phones. */}
      <div className="flex justify-end gap-2 px-3 pt-3 opacity-40 transition-opacity hover:opacity-100">
        <Link to="/admin/events" className="flex h-12 items-center gap-1 rounded-md border px-3 text-sm">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <button type="button" onClick={goFullscreen} className="flex h-12 items-center gap-1 rounded-md border px-3 text-sm">
          <Maximize className="h-4 w-4" /> Full screen
        </button>
      </div>

      {/* Which code is on screen. Kept visible so the organizer can switch at a glance. */}
      <div className="flex justify-center pt-4">
        <div role="tablist" aria-label="QR code type" className="inline-flex rounded-full border bg-slate-100 p-1">
          {(['in', 'out'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                'flex h-12 items-center gap-2 rounded-full px-5 text-base font-semibold transition',
                kind === k ? (k === 'in' ? 'bg-green-600 text-white' : 'bg-slate-900 text-white') : 'text-slate-600',
              )}
            >
              {k === 'in' ? <LogIn className="h-5 w-5" /> : <LogOut className="h-5 w-5" />}
              {k === 'in' ? 'Time In QR' : 'Time Out QR'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6 lg:flex-row lg:gap-16">
        <div className="relative flex aspect-square w-[min(85vw,72vh)] items-center justify-center">
          {pause ? (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl bg-amber-50 p-6 text-center text-amber-900">
              <AlertTriangle className="h-12 w-12" />
              <p className="text-2xl font-bold">{pause.title}</p>
              <p className="text-lg">{pause.body}</p>
            </div>
          ) : img && !stale ? (
            <img src={img} alt={kind === 'in' ? 'Time In QR code' : 'Time Out QR code'} className="h-full w-full [image-rendering:pixelated]" />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xl text-slate-500">
              {stale ? 'Reconnecting…' : 'Loading QR…'}
            </div>
          )}
        </div>

        <div className="flex max-w-md flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <div>
            <p
              className={cn(
                'inline-block rounded-lg px-4 py-1 text-3xl font-black tracking-wide text-white lg:text-4xl',
                kind === 'in' ? 'bg-green-600' : 'bg-slate-900',
              )}
            >
              {kind === 'in' ? 'TIME IN' : 'TIME OUT'}
            </p>
            <h1 className="mt-3 text-4xl font-extrabold leading-tight lg:text-5xl">{token?.eventName ?? '…'}</h1>
            {token && kind === 'in' && (
              <p className="mt-2 text-xl text-slate-500">
                Time-in {to12h(token.startTime)} – {to12h(token.endTime)}
              </p>
            )}
            {token && kind === 'out' && <p className="mt-2 text-xl text-slate-500">Scan when you leave</p>}
          </div>

          <div className="flex items-center gap-8">
            <div>
              <p className="text-7xl font-black tabular-nums lg:text-8xl">
                {token ? (kind === 'in' ? token.count : (token.outCount ?? 0)) : '–'}
              </p>
              <p className="text-xl text-slate-500">
                {kind === 'in' ? 'timed in' : `timed out${token ? ` of ${token.count}` : ''}`}
              </p>
            </div>
            {!paused && <Countdown seconds={secondsLeft} progress={progress} />}
          </div>

          {!paused && (
            <p className="text-2xl">
              Open the attendance app, tap <b>{kind === 'in' ? 'Time In' : 'Time Out'}</b> and <b>scan this code</b>.
            </p>
          )}

          {error && (
            <p className="flex items-center gap-2 rounded-md bg-red-100 px-4 py-3 text-lg text-red-900">
              <WifiOff className="h-5 w-5 shrink-0" /> {error} Retrying…
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function Countdown({ seconds, progress }: { seconds: number; progress: number }) {
  const r = 42
  const c = 2 * Math.PI * r
  return (
    <div className="relative h-28 w-28" aria-label={`New code in ${seconds} seconds`}>
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={seconds <= 5 ? '#dc2626' : '#0f172a'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - progress)}
          style={{ transition: 'stroke-dashoffset 250ms linear' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold tabular-nums">{seconds}</span>
        <span className="text-xs text-slate-500">new code</span>
      </div>
    </div>
  )
}

/** Manila date and time ("2026-12-11", "07:05") for a moment in ms. The Philippines has no DST. */
export function manilaParts(ms: number): { date: string; hhmm: string } {
  const iso = new Date(ms + 8 * 3600_000).toISOString()
  return { date: iso.slice(0, 10), hhmm: iso.slice(11, 16) }
}

/** Why this screen can't show a usable code right now (same rules the server applies to scans), or null. */
export function pauseReason(
  token: QrToken | null,
  kind: ScanMode,
  closedMessage: string,
  serverNow: number,
): { title: string; body: string } | null {
  if (closedMessage) {
    return { title: closedMessage, body: "Time Out hasn't been opened for this event. Please contact your administrator." }
  }
  if (!token) return null
  if (!token.active) return { title: 'This event is deactivated.', body: 'Scans are paused. Please contact your administrator.' }
  if (kind !== 'in') return null
  const { date, hhmm } = manilaParts(serverNow)
  if (date < token.date || (date === token.date && hhmm < token.startTime)) {
    return {
      title: "Time In hasn't started yet.",
      body: `It opens at ${to12h(token.startTime)}${date === token.date ? '' : ` on ${formatDate(token.date)}`}.`,
    }
  }
  if (date > token.date || hhmm > token.endTime) {
    return { title: 'Time In has ended.', body: `It closed at ${to12h(token.endTime)}. Please contact your administrator.` }
  }
  return null
}
