"use client"

import { Toaster as SonnerToaster } from "sonner"
import { cn } from "@/lib/utils"

export function Toaster({ className }: { className?: string }) {
  return <SonnerToaster className={cn("top-0", className)} />
}
