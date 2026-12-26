import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom"
import { useAuth } from "@/hooks/useAuth"
import { Toaster } from "@/components/ui/toaster"
import Navbar from "@/components/Navbar"
import Home from "@/pages/Home"
import Login from "@/pages/Login"
import Register from "@/pages/Register"
import Dashboard from "@/pages/Dashboard"
import Monitors from "@/pages/Monitors"
import MonitorCreate from "@/pages/MonitorCreate"
import MonitorDetail from "@/pages/MonitorDetail"
import Incidents from "@/pages/Incidents"
import Deployments from "@/pages/Deployments"
import PublicStatus from "@/pages/PublicStatus"
import Settings from "@/pages/Settings"

const Protected = () => {
  const { isAuthenticated } = useAuth()
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Outlet />
}

export default function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-background text-foreground">
        <Toaster />
        <Navbar />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<Protected />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/monitors" element={<Monitors />} />
            <Route path="/monitors/create" element={<MonitorCreate />} />
            <Route path="/monitors/:id" element={<MonitorDetail />} />
            <Route path="/incidents" element={<Incidents />} />
            <Route path="/deployments" element={<Deployments />} />
            <Route path="/status/:id" element={<PublicStatus />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}
