import { Navigate, Route, Routes } from 'react-router-dom'
import { useAdminToken } from '@/hooks/useAdminToken'
import AdminLogin from './AdminLogin'
import AdminShell from './AdminShell'
import EventsPage from './EventsPage'
import QrDisplay from './QrDisplay'
import StaffScan from './StaffScan'
import StudentsPage from './StudentsPage'

export default function AdminApp() {
  const token = useAdminToken()
  if (!token) return <AdminLogin />

  return (
    <Routes>
      <Route path="display/:eventId" element={<QrDisplay />} />
      <Route path="scan/:eventId" element={<StaffScan />} />
      <Route element={<AdminShell />}>
        <Route index element={<Navigate to="/admin/events" replace />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="*" element={<Navigate to="/admin/events" replace />} />
      </Route>
    </Routes>
  )
}
