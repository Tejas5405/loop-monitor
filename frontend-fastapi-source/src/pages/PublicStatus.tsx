"use client"

import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { deploymentService } from "@/services/api"
import type { PublicStatus } from "@/types"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { showToast } from "@/components/ui/toast"

function formatDate(value: string | null): string {
  if (!value) return "Never"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString()
}

export default function PublicStatus() {
  const { id } = useParams()
  const monitorId = Number(id)
  const [status, setStatus] = useState<PublicStatus | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    deploymentService.statusPage(monitorId)
      .then((r) => setStatus(r.data))
      .catch(() => showToast("Failed to load status page"))
      .finally(() => setLoading(false))
  }, [monitorId])

  if (loading) return <div className="p-4">Loading...</div>

  return (
    <div className="p-4 max-w-2xl">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle>{status?.name ?? "Status page unavailable"}</CardTitle>
              <p className="text-sm text-muted-foreground">Monitor {status?.monitor_id}</p>
            </div>
            {status && (
              <Badge variant={status.status === "up" ? "default" : status.status === "down" ? "destructive" : "secondary"}>
                {status.status}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">Last checked: {formatDate(status?.last_checked_at ?? null)}</p>
          <div>
            <h2 className="mb-2 text-sm font-semibold">Recent incidents</h2>
            {status && status.incidents.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Incident</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Started</TableHead>
                    <TableHead>Resolved</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {status.incidents.map((incident) => (
                    <TableRow key={incident.id}>
                      <TableCell>{incident.title}</TableCell>
                      <TableCell className="text-xs">{incident.state}</TableCell>
                      <TableCell className="text-xs">{formatDate(incident.started_at)}</TableCell>
                      <TableCell className="text-xs">{formatDate(incident.resolved_at)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-muted-foreground">No recent incidents.</p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
