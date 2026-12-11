import { Navigate, Route, Routes } from 'react-router-dom'
import { useAdminToken } from '@/hooks/useAdminToken'
import AdminLogin from './AdminLogin'
import AdminShell from './AdminShell'
import AdvisersPage from './AdvisersPage'
import AttendancePage from './AttendancePage'
import EventsPage from './EventsPage'
import QrDisplay from './QrDisplay'

export default function AdminApp() {
  const token = useAdminToken()
  if (!token) return <AdminLogin />

  return (
    <Routes>
      <Route path="display/:eventId" element={<QrDisplay />} />
      <Route element={<AdminShell />}>
        <Route index element={<Navigate to="/admin/events" replace />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="advisers" element={<AdvisersPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="*" element={<Navigate to="/admin/events" replace />} />
      </Route>
    </Routes>
  )
}
