import axios, { type AxiosInstance } from "axios"
import type { PublicStatus } from "@/types"

const API_URL = import.meta.env.VITE_API_URL || "/api/v1"

export const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  headers: { "Content-Type": "application/json" },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("pulse_token")
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const authService = {
  register: (data: { email: string; password: string; full_name?: string }) =>
    api.post("/auth/register", data),
  login: (email: string, password: string) =>
    api.post<{ access_token: string; token_type: string }>("/auth/login", { email, password }),
  me: () => api.get<any>("/auth/me"),
}

export const monitorService = {
  list: (params?: { offset?: number; limit?: number }) =>
    api.get<{ items: any[]; total: number }>("/monitors", { params }),
  create: (data: any) => api.post("/monitors", data),
  get: (id: number) => api.get(`/monitors/${id}`),
  update: (id: number, data: any) => api.patch(`/monitors/${id}`, data),
  remove: (id: number) => api.delete(`/monitors/${id}`),
}

export const checkService = {
  run: (id: number) => api.post(`/checks/${id}/run`),
  results: (id: number, params?: { offset?: number; limit?: number }) =>
    api.get<{ items: any[]; total: number }>(`/checks/${id}/results`, { params }),
}

export const incidentService = {
  list: (params?: { offset?: number; limit?: number }) =>
    api.get<{ items: any[]; total: number }>("/incidents", { params }),
  get: (id: number) => api.get(`/incidents/${id}`),
  updateState: (id: number, state: string) => api.patch(`/incidents/${id}/state`, { state }),
}

export const analyticsService = {
  uptime: (id: number, periodHours: number) =>
    api.get(`/analytics/${id}/uptime`, { params: { period_hours: periodHours } }),
}

export const deploymentService = {
  list: (params?: { monitor_id?: number; offset?: number; limit?: number }) =>
    api.get<{ items: any[]; total: number }>("/deployments", { params }),
  create: (data: any) => api.post("/deployments", data),
  statusPage: (id: number) => api.get<PublicStatus>(`/deployments/status/${id}`),
}
