"use client"

import { toast } from "sonner"

export function showToast(title: string, description?: string) {
  return toast(title, { description })
}

export { toast }
