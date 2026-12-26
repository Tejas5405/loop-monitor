"use client"

import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { monitorService, checkService, analyticsService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Play, AlertCircle, CheckCheck } from "lucide-react"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"

export default function MonitorDetail() {
  const { id } = useParams()
  const monitorId = Number(id)
  const [monitor, setMonitor] = useState<any>(null)
  const [results, setResults] = useState<any[]>([])
  const [analytics, setAnalytics] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    monitorService.get(monitorId)
      .then((r) => setMonitor(r.data))
      .catch(() => showToast("Failed to load monitor"))
    checkService.results(monitorId, { limit: 20 })
      .then((r) => setResults(r.data.items || []))
    analyticsService.uptime(monitorId, 24)
      .then((r) => setAnalytics(r.data))
      .finally(() => setLoading(false))
  }, [monitorId])

  const runCheck = async () => {
    try {
      await checkService.run(monitorId)
      showToast("Check triggered")
      window.location.reload()
    } catch (err: any) {
      showToast("Check failed", err?.response?.data?.detail)
    }
  }

  if (loading || !monitor) return <div className="p-4">Loading...</div>

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{monitor.name}</h1>
          <p className="text-muted-foreground">{monitor.url}</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={runCheck}><Play size={18} /> Run check now</Button>
          <a href={`/monitors/${monitor.id}/edit`} className="text-sm text-primary hover:underline">Edit</a>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-4 mb-6">
        <Card>
          <CardHeader>
            <CardTitle>Status</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              {monitor.current_status === "up" ? <CheckCheck className="h-5 w-5 text-green-600" /> : monitor.current_status === "down" ? <AlertCircle className="h-5 w-5 text-red-600" /> : null}
              <Badge variant={monitor.current_status === "up" ? "default" : monitor.current_status === "down" ? "destructive" : "secondary"}>{monitor.current_status}</Badge>
            </div>
          </CardContent>
        </Card>
        {analytics && (
          <Card>
            <CardHeader><CardTitle>Uptime (24h)</CardTitle></CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{analytics.uptime.uptime_percentage}%</div>
              <p className="text-xs text-muted-foreground">{analytics.uptime.successful_checks} / {analytics.uptime.total_checks} checks passed</p>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader><CardTitle>Avg Latency</CardTitle></CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{analytics?.uptime.avg_latency_ms ?? "--"} ms</div>
          </CardContent>
        </Card>
      </div>
      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Response time (24h)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={results.slice().reverse().map((r) => ({ t: r.checked_at, v: r.latency_ms ?? 0 }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="t" />
                  <YAxis />
                  <Tooltip />
                  <Line type="monotone" dataKey="v" stroke="#2563eb" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Recent checks</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Checked at</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Latency</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-xs">{r.checked_at}</TableCell>
                    <TableCell className="text-xs">{r.status_code ?? "--"}</TableCell>
                    <TableCell className="text-xs">{r.latency_ms?.toFixed(0) ?? "--"} ms</TableCell>
                    <TableCell className="text-xs">
                      {r.success ? <CheckCheck className="w-3 h-3 text-green-600 fill-green-600" /> : <AlertCircle className="w-3 h-3 text-red-600 fill-red-600" />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
