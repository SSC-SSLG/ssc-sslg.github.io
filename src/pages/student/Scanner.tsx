import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import type { Html5Qrcode } from 'html5-qrcode'
import { ArrowLeft, Camera, CameraOff, CheckCircle2, Copy, ImageUp, Loader2, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { api, ApiError, errorMessage, type ScanMode, type ScanResult } from '@/lib/api'
import { isInAppBrowser, isIOS } from '@/lib/browser'
import { getDeviceId, type StudentProfile } from '@/lib/storage'
import { cn } from '@/lib/utils'

const READER_ID = 'qr-reader'
// ATT|... (time-in) or OUT|... (time-out): <prefix>|<eventId>|<period>|<16-char base64url signature>
const QR_PATTERN = /^(ATT|OUT)\|[A-Za-z0-9_-]{1,40}\|\d{1,12}\|[A-Za-z0-9_-]{16}$/

type Phase = 'starting' | 'scanning' | 'submitting' | 'result' | 'camera-error'
type CameraProblem = 'denied' | 'not-found' | 'in-use' | 'insecure' | 'unsupported' | 'other'
type Result = { ok: true; data: ScanResult } | { ok: false; message: string; hint?: string; code?: string }

const loadLib = () => import('html5-qrcode')

function classifyCameraError(err: unknown): CameraProblem {
  if (!window.isSecureContext) return 'insecure'
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported'
  const name = (err as { name?: string } | null)?.name ?? ''
  const msg = String((err as { message?: string } | null)?.message ?? err ?? '')
  if (/NotAllowedError|PermissionDenied|permission|not allowed|denied/i.test(name + ' ' + msg)) return 'denied'
  if (/NotFoundError|OverconstrainedError|not found|no camera|Requested device/i.test(name + ' ' + msg)) return 'not-found'
  if (/NotReadableError|TrackStartError|could not start|in use/i.test(name + ' ' + msg)) return 'in-use'
  return 'other'
}

const HINTS: Record<string, string> = {
  ALREADY_TIMED_IN: 'Tap Time Out when you leave the event.',
  QR_WRONG_KIND: 'Your organizer shows a separate QR code for Time In and for Time Out.',
  NOT_TIMED_IN: 'Go back and tap Time In.',
  TIME_IN_CLOSED: 'Please wait until your organizer opens Time In.',
  TIME_OUT_CLOSED: "Please wait until it's time to time out.",
  NOT_OPEN: 'Try again when the event starts.',
}

export default function Scanner({
  profile,
  mode,
  onDone,
  onReset,
}: {
  profile: StudentProfile
  mode: ScanMode
  /** Back to the home screen. */
  onDone: () => void
  onReset: () => void
}) {
  const label = mode === 'in' ? 'Time In' : 'Time Out'
  const [phase, setPhase] = useState<Phase>('starting')
  const [result, setResult] = useState<Result | null>(null)
  const [problem, setProblem] = useState<CameraProblem>('other')
  const [confirmReset, setConfirmReset] = useState(false)
  const [copied, setCopied] = useState(false)

  const scanner = useRef<Html5Qrcode | null>(null)
  const alive = useRef(true)
  const handled = useRef(false)
  // Camera start/stop calls must never overlap, so they run one after another.
  const chain = useRef<Promise<void>>(Promise.resolve())
  const runExclusive = useCallback((fn: () => Promise<void>) => {
    chain.current = chain.current.then(fn).catch(() => {})
    return chain.current
  }, [])

  const inApp = isInAppBrowser()

  const getScanner = useCallback(async () => {
    const mod = await loadLib()
    if (!scanner.current) {
      scanner.current = new mod.Html5Qrcode(READER_ID, {
        verbose: false,
        formatsToSupport: [mod.Html5QrcodeSupportedFormats.QR_CODE],
        useBarCodeDetectorIfSupported: true,
      })
    }
    return scanner.current
  }, [])

  const stopCamera = useCallback(async () => {
    const s = scanner.current
    if (s?.isScanning) {
      try {
        await s.stop()
      } catch {
        /* already stopped */
      }
    }
  }, [])

  const submitCode = useCallback(
    async (raw: string): Promise<Result> => {
      const text = raw.trim()
      if (!QR_PATTERN.test(text)) {
        return { ok: false, message: 'Invalid QR code', hint: 'Scan the QR code shown on the event screen.' }
      }
      // Wrong code for this button: say so right away, without asking the server.
      const kind = text.startsWith('OUT|') ? 'out' : 'in'
      if (kind !== mode) {
        return {
          ok: false,
          code: 'QR_WRONG_KIND',
          message: mode === 'in' ? 'This is the Time Out QR code' : 'This is the Time In QR code',
          hint: mode === 'in' ? 'Scan the Time In QR code, or go back and tap Time Out.' : 'Scan the Time Out QR code shown by your organizer.',
        }
      }
      try {
        const send = mode === 'in' ? api.timeIn : api.timeOut
        const data = await send({ qr: text, studentId: profile.studentId, deviceId: getDeviceId() })
        return { ok: true, data }
      } catch (err) {
        const code = err instanceof ApiError ? err.code : undefined
        return { ok: false, message: errorMessage(err), code, hint: code ? HINTS[code] : undefined }
      }
    },
    [profile.studentId, mode],
  )

  const onDecoded = useRef<(text: string) => void>(() => {})
  onDecoded.current = (text: string) => {
    if (handled.current) return
    handled.current = true
    navigator.vibrate?.(60)
    setPhase('submitting')
    void runExclusive(stopCamera)
    void submitCode(text).then((r) => {
      if (!alive.current) return
      if (r.ok) navigator.vibrate?.([80, 60, 80])
      setResult(r)
      setPhase('result')
    })
  }

  const startCamera = useCallback(
    () =>
      runExclusive(async () => {
        handled.current = false
        setPhase('starting')
        try {
          const s = await getScanner()
          if (!alive.current) return
          if (!s.isScanning) {
            await s.start(
              { facingMode: 'environment' },
              { fps: 10, disableFlip: true },
              (text) => onDecoded.current(text),
              () => {},
            )
          }
          if (!alive.current) {
            await stopCamera()
            return
          }
          setPhase('scanning')
        } catch (err) {
          if (!alive.current) return
          setProblem(classifyCameraError(err))
          setPhase('camera-error')
        }
      }),
    [getScanner, runExclusive, stopCamera],
  )

  useEffect(() => {
    alive.current = true
    void startCamera()
    return () => {
      alive.current = false
      void runExclusive(async () => {
        await stopCamera()
        try {
          scanner.current?.clear()
        } catch {
          /* ignore */
        }
        scanner.current = null
      })
    }
  }, [startCamera, stopCamera, runExclusive])

  const scanAgain = () => {
    setResult(null)
    void startCamera()
  }

  // Fallback for phones/webviews where the live camera fails: take a photo of the QR.
  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    handled.current = true
    setPhase('submitting')
    let r: Result
    try {
      await runExclusive(stopCamera)
      const s = await getScanner()
      const text = await s.scanFile(file, false)
      r = await submitCode(text)
    } catch {
      r = {
        ok: false,
        message: "Couldn't find a QR code in that photo",
        hint: 'Move closer so the whole QR code fills most of the photo, then try again.',
      }
    }
    if (!alive.current) return
    setResult(r)
    setPhase('result')
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      window.prompt('Copy this link and open it in Chrome or Safari:', window.location.href)
    }
  }

  return (
    <div className="flex h-dvh flex-col bg-black text-white">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-2 bg-slate-900 px-2 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" onClick={onDone} aria-label="Back" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full active:bg-white/10">
          <ArrowLeft className="h-6 w-6" />
        </button>
        {/* No "re-register" here: one phone belongs to one student. Only an organizer reset
            (deleting the student in the Sheet) brings back the Register form, via STUDENT_NOT_FOUND. */}
        <div className="min-w-0">
          <p className={cn('text-lg font-bold leading-tight', mode === 'in' ? 'text-green-400' : 'text-white')}>{label}</p>
          <p className="truncate text-sm text-slate-300">{profile.fullName}</p>
        </div>
      </header>

      {/* Camera */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div id={READER_ID} className="absolute inset-0" />

        {phase === 'scanning' && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <div className="relative aspect-square w-[70vmin] max-w-sm">
              <span className="absolute left-0 top-0 h-10 w-10 rounded-tl-lg border-l-4 border-t-4 border-white" />
              <span className="absolute right-0 top-0 h-10 w-10 rounded-tr-lg border-r-4 border-t-4 border-white" />
              <span className="absolute bottom-0 left-0 h-10 w-10 rounded-bl-lg border-b-4 border-l-4 border-white" />
              <span className="absolute bottom-0 right-0 h-10 w-10 rounded-br-lg border-b-4 border-r-4 border-white" />
            </div>
            <p className="mt-6 rounded-full bg-black/60 px-4 py-2 text-base">Point at the QR code on the screen</p>
          </div>
        )}

        {(phase === 'starting' || phase === 'submitting') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80">
            <Loader2 className="h-10 w-10 animate-spin" />
            <p className="text-lg">{phase === 'starting' ? 'Starting camera…' : mode === 'in' ? 'Timing you in…' : 'Timing you out…'}</p>
          </div>
        )}

        {phase === 'camera-error' && (
          <CameraHelp problem={problem} inApp={inApp} copied={copied} onCopy={copyLink} onRetry={() => void startCamera()} onPhoto={onPhoto} />
        )}
      </div>

      {/* Result (full screen) */}
      {phase === 'result' && result && (
        <div
          role="alert"
          className={cn(
            'fixed inset-0 z-40 flex flex-col items-center justify-center px-6 text-center pb-[env(safe-area-inset-bottom)]',
            !result.ok ? 'bg-red-600' : mode === 'in' ? 'bg-green-600' : 'bg-slate-800',
          )}
        >
          {result.ok ? (
            <>
              <CheckCircle2 className="h-32 w-32" strokeWidth={2.5} />
              <h2 className="mt-4 text-4xl font-extrabold">{mode === 'in' ? 'Timed in' : 'Timed out'}</h2>
              <p className="mt-3 text-xl font-semibold">{result.data.eventName}</p>
              <p className="mt-1 text-5xl font-bold tabular-nums">{result.data.time}</p>
              {result.data.timeIn && <p className="mt-2 text-lg opacity-90">Timed in at {result.data.timeIn}</p>}
              <p className="mt-4 text-base opacity-90">{result.data.fullName}</p>
            </>
          ) : (
            <>
              <XCircle className="h-32 w-32" strokeWidth={2.5} />
              <h2 className="mt-4 text-3xl font-extrabold leading-tight">{result.message}</h2>
              {result.hint && <p className="mt-3 text-lg opacity-95">{result.hint}</p>}
            </>
          )}
          {result.ok ? (
            <Button size="lg" variant="outline" className="mt-10 w-full max-w-xs border-0 bg-white text-slate-900 hover:bg-white/90" onClick={onDone}>
              Done
            </Button>
          ) : (
            <>
              <Button size="lg" variant="outline" className="mt-10 w-full max-w-xs border-0 bg-white text-slate-900 hover:bg-white/90" onClick={scanAgain}>
                Scan again
              </Button>
              <Button size="lg" variant="outline" className="mt-3 w-full max-w-xs border-white/70 bg-transparent text-white hover:bg-white/10" onClick={onDone}>
                Back
              </Button>
            </>
          )}
          {!result.ok && result.code === 'STUDENT_NOT_FOUND' && (
            <button type="button" className="mt-4 min-h-12 text-base underline" onClick={() => setConfirmReset(true)}>
              Register again
            </button>
          )}
        </div>
      )}

      {/* Re-register confirmation */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={() => setConfirmReset(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
            className="w-full max-w-sm rounded-xl bg-white p-5 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reset-title" className="text-xl font-bold">
              Re-register on this phone?
            </h2>
            <p className="mt-2 text-base text-slate-600">
              <span className="font-semibold text-slate-900">{profile.fullName}</span> will be removed from this phone and you will
              need to register again.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Button variant="destructive" className="w-full" onClick={onReset}>
                Yes, re-register
              </Button>
              <Button variant="outline" className="w-full" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function CameraHelp({
  problem,
  inApp,
  copied,
  onCopy,
  onRetry,
  onPhoto,
}: {
  problem: CameraProblem
  inApp: boolean
  copied: boolean
  onCopy: () => void
  onRetry: () => void
  onPhoto: (e: ChangeEvent<HTMLInputElement>) => void
}) {
  const ios = isIOS()
  return (
    <div className="absolute inset-0 overflow-y-auto bg-slate-900 px-5 py-6">
      <div className="mx-auto flex max-w-md flex-col gap-4">
        {inApp ? (
          <div className="rounded-lg bg-amber-400 p-4 text-slate-900">
            <p className="text-xl font-bold">Tap ⋯ then Open in {ios ? 'Safari' : 'Chrome'} to use the scanner</p>
            <p className="mt-2 text-base">
              Messenger, Facebook and Instagram block the camera. Open this page in {ios ? 'Safari' : 'Chrome'} instead.
            </p>
            <Button variant="outline" className="mt-3 w-full border-slate-900 bg-transparent text-slate-900" onClick={onCopy}>
              <Copy /> {copied ? 'Link copied - paste it in your browser' : 'Copy link'}
            </Button>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <CameraOff className="mt-1 h-8 w-8 shrink-0" />
            <div>
              <p className="text-xl font-bold">
                {problem === 'denied' && 'Camera access is blocked'}
                {problem === 'not-found' && 'No camera found'}
                {problem === 'in-use' && 'The camera is busy'}
                {problem === 'insecure' && 'Camera needs a secure link'}
                {problem === 'unsupported' && "This browser can't use the camera"}
                {problem === 'other' && "Couldn't start the camera"}
              </p>
              <div className="mt-2 text-base text-slate-300">
                {problem === 'denied' &&
                  (ios ? (
                    <ol className="list-decimal space-y-1 pl-5">
                      <li>Tap the <b>aA</b> button in the address bar.</li>
                      <li>Tap <b>Website Settings</b> → <b>Camera</b> → <b>Allow</b>.</li>
                      <li>Tap <b>Try again</b> below.</li>
                    </ol>
                  ) : (
                    <ol className="list-decimal space-y-1 pl-5">
                      <li>Tap the <b>lock / settings icon</b> left of the address bar.</li>
                      <li>Tap <b>Permissions</b> → <b>Camera</b> → <b>Allow</b>.</li>
                      <li>Tap <b>Try again</b> below. If it still fails, reload the page.</li>
                    </ol>
                  ))}
                {problem === 'not-found' && <p>We couldn't find a camera on this device.</p>}
                {problem === 'in-use' && <p>Close other apps that use the camera (video calls, camera app), then try again.</p>}
                {problem === 'insecure' && <p>Open the app using its https:// link.</p>}
                {problem === 'unsupported' && <p>Open this page in Chrome (Android) or Safari (iPhone).</p>}
                {problem === 'other' && <p>Try again. If it keeps failing, open this page in Chrome or Safari.</p>}
              </div>
            </div>
          </div>
        )}

        <Button size="lg" className="w-full bg-white text-slate-900 hover:bg-white/90" onClick={onRetry}>
          <Camera /> Try again
        </Button>

        <div className="rounded-lg border border-slate-700 p-4">
          <p className="text-base text-slate-300">Still not working? Take a photo of the QR code instead.</p>
          <label className="mt-3 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-slate-500 px-4 text-base font-semibold">
            <ImageUp className="h-5 w-5" /> Take a photo of the QR
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={onPhoto} />
          </label>
        </div>
      </div>
    </div>
  )
}
