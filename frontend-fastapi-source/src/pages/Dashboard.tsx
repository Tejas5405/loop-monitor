"use client"

import { useEffect, useState } from "react"
import { monitorService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertCircle, CheckCheck, Clock } from "lucide-react"

export default function Dashboard() {
  const [monitors, setMonitors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    monitorService.list().then((r) => setMonitors(r.data.items || [])).catch(() => showToast("Failed to load monitors")).finally(() => setLoading(false))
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
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Overview of your monitored services.</p>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total monitors</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{monitors.length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Up</CardTitle>
            <CheckCheck className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{monitors.filter((m) => m.current_status === "up").length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Down</CardTitle>
            <AlertCircle className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{monitors.filter((m) => m.current_status === "down").length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{monitors.filter((m) => m.current_status === "unknown").length}</div>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Your monitors</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>URL</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last checked</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monitors.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{m.name}</TableCell>
                    <TableCell className="text-xs truncate max-w-[200px]">{m.url}</TableCell>
                    <TableCell>{statusIcon(m.current_status)} {statusBadge(m.current_status)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{m.last_checked_at || "never"}</TableCell>
                  </TableRow>
                ))}
                {monitors.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-4">
                      No monitors yet. Create your first monitor to get started.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
        <CardFooter>
          <a href="/monitors/create" className="text-sm text-primary hover:underline">
            Add a monitor
          </a>
        </CardFooter>
      </Card>
    </div>
  )
}
