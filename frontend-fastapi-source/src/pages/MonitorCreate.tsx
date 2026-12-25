"use client"

import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { monitorService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function MonitorCreate() {
  const [form, setForm] = useState({
    name: "",
    url: "https://",
    monitor_type: "website" as const,
    interval_seconds: 60,
    http_method: "GET",
    timeout_seconds: 10,
    expected_status_code: 200,
    enabled: true,
    failure_threshold: 3,
  })
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      await monitorService.create(form)
      navigate("/monitors")
    } catch (err: any) {
      showToast("Failed to create monitor", err?.response?.data?.detail || "Unable to create")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-4 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Create Monitor</h1>
        <p className="text-muted-foreground">Add a new website or API endpoint to monitor.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Monitor configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="url">URL</Label>
                <Input id="url" required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="monitor_type">Type</Label>
                <Input id="monitor_type" value={form.monitor_type} onChange={(e) => setForm({ ...form, monitor_type: e.target.value as any })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="interval_seconds">Interval (seconds)</Label>
                <Input id="interval_seconds" type="number" value={form.interval_seconds} onChange={(e) => setForm({ ...form, interval_seconds: Number(e.target.value) || 60 })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="timeout_seconds">Timeout (seconds)</Label>
                <Input id="timeout_seconds" type="number" value={form.timeout_seconds} onChange={(e) => setForm({ ...form, timeout_seconds: Number(e.target.value) || 10 })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="expected_status_code">Expected status code</Label>
                <Input id="expected_status_code" type="number" value={form.expected_status_code} onChange={(e) => setForm({ ...form, expected_status_code: Number(e.target.value) || 200 })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="failure_threshold">Failure threshold</Label>
                <Input id="failure_threshold" type="number" value={form.failure_threshold} onChange={(e) => setForm({ ...form, failure_threshold: Number(e.target.value) || 3 })} />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating..." : "Create monitor"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
