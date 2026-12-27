"use client"

import { useEffect, useState } from "react"
import { incidentService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertCircle, CheckCheck, Clock } from "lucide-react"

export default function Incidents() {
  const [incidents, setIncidents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    incidentService.list()
      .then((r) => setIncidents(r.data.items || []))
      .catch(() => showToast("Failed to load incidents"))
      .finally(() => setLoading(false))
  }, [])

  const stateBadge = (state: string) => (
    <Badge variant={state === "open" ? "destructive" : state === "resolved" ? "secondary" : "default"}>
      {state}
    </Badge>
  )

  const icon = (state: string) => {
    if (state === "open") return <AlertCircle className="w-4 h-4 text-red-600 fill-red-600" />
    if (state === "resolved") return <CheckCheck className="w-4 h-4 text-green-600 fill-green-600" />
    return <Clock className="w-4 h-4 text-muted-foreground" />
  }

  if (loading) return <div className="p-4">Loading...</div>

  return (
    <div className="p-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Incidents</h1>
        <p className="text-muted-foreground">Incident detection and resolution history.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Incident list</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Failures</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Resolved</TableHead>
                  <TableHead>Duration</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incidents.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell>{i.title}</TableCell>
                    <TableCell>{icon(i.state)} {stateBadge(i.state)}</TableCell>
                    <TableCell className="text-xs">{i.failure_count}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{i.started_at}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{i.resolved_at || "—"}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {i.resolution_duration_seconds != null ? (i.resolution_duration_seconds / 60).toFixed(1) + " min" : "—"}
                    </TableCell>
                  </TableRow>
                ))}
                {incidents.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No incidents recorded.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
