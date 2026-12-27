"use client"

import { useEffect, useState } from "react"
import { deploymentService } from "@/services/api"
import { showToast } from "@/components/ui/toast"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export default function Deployments() {
  const [deployments, setDeployments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    deploymentService.list()
      .then((r) => setDeployments(r.data.items || []))
      .catch(() => showToast("Failed to load deployments"))
      .finally(() => setLoading(false))
  }, [])

  const resultBadge = (result: string) => (
    <Badge variant={result === "success" ? "default" : result === "failure" ? "destructive" : "secondary"}>
      {result}
    </Badge>
  )

  if (loading) return <div className="p-4">Loading...</div>

  return (
    <div className="p-4">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Deployments</h1>
        <p className="text-muted-foreground">Track deployment history and correlate with incidents.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Deployment history</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Application</TableHead>
                  <TableHead>Environment</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Commit</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Deployed at</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deployments.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell>{d.application_name}</TableCell>
                    <TableCell className="text-xs">{d.environment}</TableCell>
                    <TableCell className="text-xs">{d.version}</TableCell>
                    <TableCell className="text-xs font-mono">{d.commit_sha.slice(0, 7)}</TableCell>
                    <TableCell>{resultBadge(d.result)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{d.deployed_at}</TableCell>
                  </TableRow>
                ))}
                {deployments.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-4">
                      No deployments recorded.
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
