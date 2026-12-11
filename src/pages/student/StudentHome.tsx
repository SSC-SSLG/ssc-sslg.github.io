import { lazy, Suspense, useEffect, useState } from "react";
import { Loader2, TriangleAlert } from "lucide-react";
import { isInAppBrowser, isIOS, isPrivateTab } from "@/lib/browser";
import Register from "./Register";
import Home from "./Home";
import MyQr from "./MyQr";
import Maintenance from "./Maintenance";
import { api, onMaintenance, type ScanMode } from "@/lib/api";
import {
  clearProfile,
  getProfile,
  saveProfile,
  type StudentProfile,
} from "@/lib/storage";

// The scanner (and the html5-qrcode library) loads only when a student taps Time In or Time Out.
const Scanner = lazy(() => import("./Scanner"));

export default function StudentHome() {
  const [profile, setProfile] = useState<StudentProfile | null>(() =>
    getProfile(),
  );
  const [mode, setMode] = useState<ScanMode | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [privateTab, setPrivateTab] = useState(false);
  const [maintenance, setMaintenance] = useState(false);

  useEffect(() => onMaintenance(() => setMaintenance(true)), []);
  // Registered students find out from Home's status check; a new student would only find out on submit.
  useEffect(() => {
    if (!getProfile()) void api.ping().catch(() => {});
  }, []);

  useEffect(() => {
    // Messenger-style browsers trip the private-tab check; they get their own message below.
    if (!isInAppBrowser()) void isPrivateTab().then(setPrivateTab);
  }, []);

  const inApp = isInAppBrowser();
  const warning = (privateTab || inApp) && (
    <div
      role="alert"
      className="flex items-start gap-2 bg-amber-100 px-4 py-3 text-sm text-amber-900"
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <p>
        {inApp ? (
          <>
            <strong>Tap ⋯ then Open in {isIOS() ? "Safari" : "Chrome"}.</strong>{" "}
            The app only remembers you in the browser you register in, and the
            camera works better there.
          </>
        ) : (
          <>
            <strong>You're in a private tab.</strong> This phone will forget you
            when the tab closes, and you'll need your organizer's help to sign
            in again. Open this link in a normal browser tab.
          </>
        )}
      </p>
    </div>
  );

  // Only reachable after an organizer removed this student (STUDENT_NOT_FOUND).
  const reset = () => {
    clearProfile();
    setProfile(null);
    setMode(null);
  };

  if (maintenance) {
    return (
      <Maintenance
        registered={!!profile}
        onBack={() => {
          // Start over on the home screen, which reloads today's attendance.
          setMode(null);
          setShowQr(false);
          setMaintenance(false);
        }}
      />
    );
  }

  if (!profile) {
    return (
      <>
        {warning}
        <Register
          onRegistered={(p) => {
            saveProfile(p);
            setProfile(p);
          }}
        />
      </>
    );
  }

  if (showQr) return <MyQr profile={profile} onDone={() => setShowQr(false)} />;

  if (!mode) {
    // Home re-checks today's attendance every time it is shown (e.g. after a scan).
    return (
      <>
        {warning}
        <Home
          profile={profile}
          onReset={reset}
          onScan={(m) => {
            void import("./Scanner"); // start loading the camera code right away
            setMode(m);
          }}
          onShowQr={() => setShowQr(true)}
        />
      </>
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center bg-black text-white">
          <Loader2 className="h-10 w-10 animate-spin" />
        </div>
      }
    >
      <Scanner
        key={mode}
        profile={profile}
        mode={mode}
        onDone={() => setMode(null)}
        onReset={reset}
      />
    </Suspense>
  );
}
