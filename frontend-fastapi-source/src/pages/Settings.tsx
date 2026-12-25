"use client"

import { useAuth } from "@/hooks/useAuth"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function Settings() {
  const { user } = useAuth()

  return (
    <div className="p-4 max-w-lg">
      <Card>
        <CardHeader>
          <CardTitle>Account settings</CardTitle>
        </CardHeader>
        <CardContent>
          {user && (
            <>
              <p className="mb-2"><strong>Email:</strong> {user.email}</p>
              <p className="mb-2"><strong>Role:</strong> {user.role}</p>
              <p className="mb-2"><strong>Verified:</strong> {String(user.is_verified)}</p>
            </>
          )}
          <Button onClick={() => { localStorage.removeItem("pulse_token"); window.location.href = "/login" }} className="mt-4 text-destructive">
            Log out
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
