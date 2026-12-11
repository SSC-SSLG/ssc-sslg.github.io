import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import type { Html5Qrcode } from 'html5-qrcode'
import { ArrowLeft, CheckCircle2, Loader2, LogIn, LogOut, XCircle } from 'lucide-react'
import { api, errorMessage, type ScanMode, type StaffScanResult } from '@/lib/api'
import { cn } from '@/lib/utils'

const READER_ID = 'staff-reader'
const SHOW_RESULT_MS = 2500
// The same student's code is ignored for this long, so one student isn't scanned twice in a row.
const REPEAT_MS = 6000

type Result = { ok: true; data: StaffScanResult } | { ok: false; message: string }

/** Backup lane: staff scan students' own QR codes (for students whose camera doesn't work). */
export default function StaffScan() {
  const { eventId = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const kind: ScanMode = params.get('kind') === 'out' ? 'out' : 'in'
  const setKind = (k: ScanMode) => setParams(k === 'out' ? { kind: 'out' } : {}, { replace: true })

  const [cameraError, setCameraError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [count, setCount] = useState(0)

  const kindRef = useRef(kind)
  kindRef.current = kind
  const busyRef = useRef(false)
  const last = useRef({ text: '', at: 0 })
  const clearTimer = useRef<number | undefined>(undefined)

  const onDecoded = async (text: string) => {
    if (busyRef.current) return
    const now = Date.now()
    if (text === last.current.text && now - last.current.at < REPEAT_MS) return
    last.current = { text, at: now }
    busyRef.current = true
    setBusy(true)
    navigator.vibrate?.(60)
    let r: Result
    try {
      const data = await api.staffScan({ eventId, kind: kindRef.current, studentQr: text })
      r = { ok: true, data }
      setCount((c) => c + 1)
    } catch (err) {
      r = { ok: false, message: errorMessage(err) }
    }
    busyRef.current = false
    setBusy(false)
    setResult(r)
    window.clearTimeout(clearTimer.current)
    clearTimer.current = window.setTimeout(() => setResult(null), SHOW_RESULT_MS)
  }
  const onDecodedRef = useRef(onDecoded)
  onDecodedRef.current = onDecoded

  // Camera runs for as long as the page is open; switching In/Out doesn't restart it.
  useEffect(() => {
    let cancelled = false
    let scanner: Html5Qrcode | null = null
    void (async () => {
      try {
        const mod = await import('html5-qrcode')
        if (cancelled) return
        scanner = new mod.Html5Qrcode(READER_ID, {
          verbose: false,
          formatsToSupport: [mod.Html5QrcodeSupportedFormats.QR_CODE],
          useBarCodeDetectorIfSupported: true,
        })
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, disableFlip: true },
          (text) => void onDecodedRef.current(text.trim()),
          () => {},
        )
        if (cancelled) await scanner.stop().catch(() => {})
      } catch {
        if (!cancelled) setCameraError("Can't start the camera. Allow camera access for this site, then reload the page.")
      }
    })()
    return () => {
      cancelled = true
      window.clearTimeout(clearTimer.current)
      if (scanner?.isScanning) void scanner.stop().catch(() => {})
    }
  }, [])

  return (
    <div className="flex h-dvh flex-col bg-black text-white">
      <header className="flex shrink-0 flex-wrap items-center gap-2 bg-slate-900 px-2 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <Link to="/admin/events" aria-label="Back" className="flex h-12 w-12 items-center justify-center rounded-full active:bg-white/10">
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="whitespace-nowrap text-lg font-bold leading-tight">Scan students</p>
          <p className="text-sm text-slate-300">{count} scanned</p>
        </div>
        <div role="tablist" aria-label="Scan type" className="flex w-full rounded-full bg-slate-800 p-1 sm:w-auto">
          {(['in', 'out'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold',
                kind === k ? (k === 'in' ? 'bg-green-600' : 'bg-white text-slate-900') : 'text-slate-300',
              )}
            >
              {k === 'in' ? <LogIn className="h-4 w-4" /> : <LogOut className="h-4 w-4" />}
              {k === 'in' ? 'Time In' : 'Time Out'}
            </button>
          ))}
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div id={READER_ID} className="absolute inset-0" />

        {cameraError ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-lg">{cameraError}</div>
        ) : (
          !result && (
            <p className="pointer-events-none absolute inset-x-0 bottom-6 mx-auto w-fit rounded-full bg-black/60 px-4 py-2 text-base">
              {busy ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" /> Checking…
                </span>
              ) : (
                `Point at the student's QR · ${kind === 'in' ? 'Time In' : 'Time Out'}`
              )}
            </p>
          )
        )}

        {result && (
          <div
            role="alert"
            className={cn(
              'absolute inset-x-3 bottom-3 rounded-xl p-5 shadow-lg',
              result.ok ? 'bg-green-600' : 'bg-red-600',
            )}
          >
            <div className="flex items-start gap-3">
              {result.ok ? <CheckCircle2 className="h-8 w-8 shrink-0" /> : <XCircle className="h-8 w-8 shrink-0" />}
              {result.ok ? (
                <div className="min-w-0">
                  <p className="text-sm font-semibold uppercase tracking-wide opacity-90">
                    {kind === 'in' ? 'Timed in' : 'Timed out'} · {result.data.time}
                  </p>
                  <p className="break-words text-xl font-bold">{result.data.fullName}</p>
                  {result.data.section && (
                    <p className="opacity-90">
                      {result.data.yearLevel} · {result.data.section}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-lg font-semibold">{result.message}</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
