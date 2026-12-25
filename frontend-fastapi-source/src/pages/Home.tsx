"use client"

import { NavLink } from "react-router-dom"
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Rocket, Monitor, AlertTriangle, Globe } from "lucide-react"

export default function Home() {
  const features = [
    { name: "Real HTTP checks", desc: "Independent worker performs genuine outbound HTTP/HTTPS checks.", icon: <Globe className="w-5 h-5" /> },
    { name: "SSRF-safe by design", desc: "Destination IP validation blocks private, pulseback, and metadata addresses.", icon: <AlertTriangle className="w-5 h-5" /> },
    { name: "Uptime analytics", desc: "24h / 7d / 30d availability and response-time stats from persisted results.", icon: <Monitor className="w-5 h-5" /> },
    { name: "Incident lifecycle", desc: "Automatic incident creation on consecutive failures and recovery detection.", icon: <Rocket className="w-5 h-5" /> },
  ]

  return (
    <div className="min-h-screen">
      <section className="px-4 py-12 bg-muted/30">
        <div className="max-w-4xl mx-auto text-center">
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">Pulse</h1>
          <p className="text-lg text-muted-foreground mb-8">
            Uptime &amp; deployment monitoring for modern applications. Monitor websites and APIs,
            detect incidents, visualize reliability, and track deployments — in one place.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <NavLink to="/register" className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90">
              Get started free
            </NavLink>
            <NavLink to="/login" className="px-4 py-2 rounded-md border border-input text-sm font-medium hover:bg-secondary">
              Log in
            </NavLink>
          </div>
        </div>
      </section>
      <section className="px-4 py-12">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold mb-8">Why Pulse?</h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
            {features.map((f) => (
              <Card key={f.name}>
                <CardHeader>
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center mb-3">{f.icon}</div>
                  <CardTitle>{f.name}</CardTitle>
                  <CardDescription>{f.desc}</CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
