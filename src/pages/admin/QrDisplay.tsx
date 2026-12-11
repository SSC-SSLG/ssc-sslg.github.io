import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { AlertTriangle, ArrowLeft, Maximize, WifiOff } from 'lucide-react'
import { api, ApiError, errorMessage, type QrToken } from '@/lib/api'
import { to12h } from '@/lib/time'

const COUNT_REFRESH_MS = 10_000

export default function QrDisplay() {
  const { eventId = '' } = useParams()
  const [token, setToken] = useState<QrToken | null>(null)
  const [img, setImg] = useState('')
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [now, setNow] = useState(() => performance.now())
  const deadline = useRef(0) // performance.now() when the current QR rotates
  const lastQr = useRef('')

  // Fetch a fresh token at every period boundary, and at least every 10s for the live count.
  useEffect(() => {
    let cancelled = false
    let timer: number | undefined

    const load = async () => {
      let failed = false
      try {
        const t = await api.getQrToken(eventId)
        if (cancelled) return
        deadline.current = performance.now() + t.secondsLeft * 1000
        if (t.qr !== lastQr.current) {
          lastQr.current = t.qr
          const url = await QRCode.toDataURL(t.qr, { errorCorrectionLevel: 'M', margin: 1, width: 900 })
          if (cancelled) return
          setImg(url)
        }
        setToken(t)
        setError('')
      } catch (err) {
        if (cancelled) return
        failed = true
        if (err instanceof ApiError && (err.code === 'EVENT_NOT_FOUND' || err.code === 'VALIDATION')) {
          setFatal(err.message)
          return
        }
        setError(errorMessage(err))
      }
      if (cancelled) return
      const msToRotate = deadline.current - performance.now() + 300
      const next = failed ? 3000 : Math.max(250, Math.min(COUNT_REFRESH_MS, msToRotate))
      timer = window.setTimeout(load, next)
    }

    void load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [eventId])

  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 250)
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

  const period = (token?.periodSeconds ?? 30) * 1000
  const msLeft = Math.max(0, deadline.current - now)
  const secondsLeft = Math.ceil(msLeft / 1000)
  // The server accepts the previous period too, so a QR is still usable for one extra period.
  const stale = !!token && deadline.current - now < -period
  const progress = Math.min(1, msLeft / period)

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
      <div className="absolute right-3 top-3 z-10 flex gap-2 opacity-40 transition-opacity hover:opacity-100">
        <Link to="/admin/events" className="flex h-12 items-center gap-1 rounded-md border px-3 text-sm">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <button type="button" onClick={goFullscreen} className="flex h-12 items-center gap-1 rounded-md border px-3 text-sm">
          <Maximize className="h-4 w-4" /> Full screen
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6 lg:flex-row lg:gap-16">
        <div className="relative flex aspect-square w-[min(85vw,72vh)] items-center justify-center">
          {img && !stale ? (
            <img src={img} alt="Attendance QR code" className="h-full w-full [image-rendering:pixelated]" />
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-xl bg-slate-100 text-xl text-slate-500">
              {stale ? 'Reconnecting…' : 'Loading QR…'}
            </div>
          )}
        </div>

        <div className="flex max-w-md flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <div>
            <h1 className="text-4xl font-extrabold leading-tight lg:text-5xl">{token?.eventName ?? '…'}</h1>
            {token && (
              <p className="mt-2 text-xl text-slate-500">
                Time-in {to12h(token.startTime)} – {to12h(token.endTime)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-8">
            <div>
              <p className="text-7xl font-black tabular-nums lg:text-8xl">{token?.count ?? '–'}</p>
              <p className="text-xl text-slate-500">timed in</p>
            </div>
            <Countdown seconds={secondsLeft} progress={progress} />
          </div>

          <p className="text-2xl">
            Open the attendance app on your phone and <b>scan this code</b>.
          </p>

          {token && !token.active && (
            <p className="flex items-center gap-2 rounded-md bg-amber-100 px-4 py-3 text-lg text-amber-900">
              <AlertTriangle className="h-5 w-5 shrink-0" /> This event is inactive - scans will be rejected.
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
