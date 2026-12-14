import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { isInAppBrowser, isIOS, isPrivateTab } from "@/lib/browser";
import Register from "./Register";
import Home from "./Home";
import Maintenance from "./Maintenance";
import { api, onMaintenance } from "@/lib/api";
import {
  clearProfile,
  getProfile,
  saveProfile,
  type StudentProfile,
} from "@/lib/storage";

export default function StudentHome() {
  const [profile, setProfile] = useState<StudentProfile | null>(() =>
    getProfile(),
  );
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
            The app only remembers you in the browser you register in.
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
  };

  if (maintenance) {
    return (
      <Maintenance
        registered={!!profile}
        onBack={() => {
          // Start over on the home screen, which reloads today's attendance.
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

  // Home re-checks today's attendance every time it is shown.
  return (
    <>
      {warning}
      <Home profile={profile} onReset={reset} />
    </>
  );
}
