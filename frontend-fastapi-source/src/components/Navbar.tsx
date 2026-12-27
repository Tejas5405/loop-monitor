"use client"

import logo from "@/assets/logo.svg"
import { NavLink, useNavigate } from "react-router-dom"
import { useAuth } from "@/hooks/useAuth"
import { cn } from "@/lib/utils"

export function Navbar() {
  const { isAuthenticated, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <nav className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="flex items-center justify-between px-4 py-3">
        <NavLink to="/" className="flex items-center gap-2 font-bold text-xl tracking-tight">
          <img src={logo} alt="Pulse logo" width="28" height="28" className="shrink-0" />
          <span className="text-primary">Pulse</span>
        </NavLink>
        {isAuthenticated ? (
          <div className="flex items-center gap-2">
            <NavLink to="/dashboard" end className={({ isActive }) => cn("px-3 py-2 rounded-md text-sm font-medium", isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary")}>
              Dashboard
            </NavLink>
            <NavLink to="/monitors" className={({ isActive }) => cn("px-3 py-2 rounded-md text-sm font-medium", isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary")}>
              Monitors
            </NavLink>
            <NavLink to="/incidents" className={({ isActive }) => cn("px-3 py-2 rounded-md text-sm font-medium", isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary")}>
              Incidents
            </NavLink>
            <NavLink to="/deployments" className={({ isActive }) => cn("px-3 py-2 rounded-md text-sm font-medium", isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-secondary")}>
              Deployments
            </NavLink>
            <button onClick={() => { logout(); navigate("/login") }} className="text-sm text-destructive hover:bg-destructive/10 rounded-md px-3 py-2">
              Log out
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <NavLink to="/login" className="px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:bg-secondary">
              Log in
            </NavLink>
            <NavLink to="/register" className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              Get started
            </NavLink>
          </div>
        )}
      </div>
    </nav>
  )
}

export default Navbar
