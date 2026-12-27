"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

export interface PageProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string
  subtitle?: string
}
export function Page({ children, title, subtitle, className }: PageProps) {
  return (
    <div className={cn("page-wrapper", className)}>
      {title && (
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
      )}
      <div className="page-body">{children}</div>
    </div>
  )
}

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string
  subtitle?: string
}
export function PageHeader({ title, subtitle, className }: PageHeaderProps) {
  return (
    <div className={cn("mb-6 flex items-center justify-between", className)}>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
    </div>
  )
}
