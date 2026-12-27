"use client"

import { createContext, useContext, useState, useCallback } from "react"
import type { User } from "@/types"
import { authService } from "@/services/api"

type AuthCtx = {
  user: User | null
  token: string | null
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  register: (data: { email: string; password: string; full_name?: string }) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(
    () => localStorage.getItem("pulse_token")
  )

  const isAuthenticated = !!token && !!user

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await authService.login(email, password)
      const { access_token } = res.data
      localStorage.setItem("pulse_token", access_token)
      setToken(access_token)
      try {
        const me = await authService.me()
        setUser(me.data)
      } catch {
        setUser(null)
      }
    },
    []
  )

  const register = useCallback(
    async (data: { email: string; password: string; full_name?: string }) => {
      const res = await authService.register(data)
      setUser(res.data as unknown as User)
    },
    []
  )

  const logout = useCallback(() => {
    localStorage.removeItem("pulse_token")
    setToken(null)
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
