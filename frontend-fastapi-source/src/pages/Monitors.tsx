"use client"

import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { monitorService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertCircle, CheckCheck, Clock } from "lucide-react"

export default function Monitors() {
  const [monitors, setMonitors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    monitorService.list()
      .then((r) => setMonitors(r.data.items || []))
      .catch(() => showToast("Failed to load monitors"))
      .finally(() => setLoading(false))
  }, [])

  const statusBadge = (status: string) => (
    <Badge variant={status === "up" ? "default" : status === "down" ? "destructive" : "secondary"}>
      {status}
    </Badge>
  )

  const statusIcon = (status: string) => {
    if (status === "up") return <CheckCheck className="w-4 h-4 text-green-600 fill-green-600" />
    if (status === "down") return <AlertCircle className="w-4 h-4 text-red-600 fill-red-600" />
    return <Clock className="w-4 h-4 text-muted-foreground" />
  }

  if (loading) return <div className="p-4">Loading...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Monitors</h1>
          <p className="text-muted-foreground">Manage your monitoring targets.</p>
        </div>
        <Button onClick={() => navigate("/monitors/create")}>Create monitor</Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Monitor list</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>URL</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Interval</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Failures</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monitors.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{m.name}</TableCell>
                    <TableCell className="text-xs truncate max-w-[220px]">{m.url}</TableCell>
                    <TableCell className="text-xs">{m.monitor_type}</TableCell>
                    <TableCell className="text-xs">{m.interval_seconds}s</TableCell>
                    <TableCell>{statusIcon(m.current_status)} {statusBadge(m.current_status)}</TableCell>
                    <TableCell className="text-xs">{m.consecutive_failures}</TableCell>
                    <TableCell className="text-right">
                      <a href={`/monitors/${m.id}`} className="text-sm text-primary hover:underline">Details</a>
                    </TableCell>
                  </TableRow>
                ))}
                {monitors.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-4">
                      No monitors yet.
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
