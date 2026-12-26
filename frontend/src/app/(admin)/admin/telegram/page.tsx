"use client"

import { useState, useCallback } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"
import { toast } from "@/hooks/use-toast"
import { MessageSquare, Link2, Link2Off, Bot, RefreshCw, Loader2, CheckCircle2, XCircle } from "lucide-react"
import { useTelegramStatus } from "@/hooks/queries"
import api from "@/services/api"

export default function AdminTelegram() {
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const [token, setToken] = useState("")

  const { data: statusData, isLoading } = useTelegramStatus()
  const statusAny = statusData as any
  const botConnected = !!(statusAny?.bot_username)
  const botInfo = {
    bot_username: statusAny?.bot_username || "",
    bot_name: statusAny?.bot_name || "",
    logo_url: statusAny?.logo_url || "",
  }

  const refreshStatus = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["telegram", "status"] })
  }, [queryClient])

  const handleConnect = async () => {
    if (!token.trim()) {
      toast({ title: "Please enter a bot token", variant: "destructive" })
      return
    }
    setSaving(true)
    try {
      await api.post("/telegram/bot/connect", { bot_token: token.trim() })
      toast({ title: "Bot connected successfully" })
      setToken("")
      refreshStatus()
    } catch (err: any) {
      toast({ title: "Failed to connect bot", description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setSaving(false)
    }
  }

  const handleDisconnect = async () => {
    setDisconnecting(true)
    try {
      await api.delete("/telegram/bot/disconnect")
      toast({ title: "Bot disconnected" })
      refreshStatus()
    } catch (err: any) {
      toast({ title: "Failed to disconnect bot", description: err?.response?.data?.detail || err.message, variant: "destructive" })
    } finally {
      setDisconnecting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Telegram Bot"
        description="Send absence alerts to parents through your school's own Telegram bot"
      />

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">Bot Status</CardTitle>
            <CardDescription>
              {botConnected
                ? `Connected as @${botInfo.bot_username || botInfo.bot_name || "Unknown"}`
                : "No bot connected yet. Parents will not receive Telegram alerts until you connect one."}
            </CardDescription>
          </div>
          {botConnected ? (
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-500" />
              <span className="text-sm text-green-600 font-medium">Active</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-500" />
              <span className="text-sm text-red-600 font-medium">Disconnected</span>
            </div>
          )}
        </CardHeader>
      </Card>

      {botConnected ? (
        <Card shadow="default">
          <CardHeader>
            <CardTitle className="text-lg">Connected Bot</CardTitle>
            <CardDescription>Parents who link their Telegram account to this bot receive absence alerts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <p className="text-sm font-medium">Bot Name</p>
                <p className="text-sm text-muted-foreground">{botInfo.bot_name || "—"}</p>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Bot Username</p>
                <p className="text-sm text-muted-foreground">@{botInfo.bot_username || "—"}</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Parents link themselves from the parent portal (Connect Telegram button). They never type a password
              into Telegram. Nothing else is needed from you.
            </p>
            <div className="pt-4">
              <Button variant="destructive" onClick={() => setConfirmDisconnect(true)} disabled={disconnecting}>
                {disconnecting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Link2Off className="h-4 w-4 mr-2" />}
                {disconnecting ? "Disconnecting..." : "Disconnect Bot"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card shadow="default">
          <CardHeader className="flex flex-row items-start gap-4">
            <div className="rounded-lg bg-primary/10 p-2">
              <MessageSquare className="h-5 w-5 text-primary" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-lg">Connect a Bot</CardTitle>
              <CardDescription>Paste the bot token from BotFather to connect your school</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Before you start</p>
              <p>You need a bot token from Telegram (BotFather). Telegram must be able to reach this school server over the internet using HTTPS. If the server is only on the local network, Telegram cannot deliver parent messages.</p>
            </div>
            <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
              <li>Open Telegram and search for <strong>@BotFather</strong></li>
              <li>Send <code className="bg-muted px-1 rounded">/newbot</code> and follow the prompts</li>
              <li>Copy the HTTP API token (looks like <code className="bg-muted px-1 rounded">123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11</code>)</li>
              <li>Paste it below and click <strong>Connect</strong></li>
            </ol>
            <div className="flex gap-3">
              <Input
                placeholder="Enter bot token from BotFather"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="flex-1 font-mono text-sm"
              />
              <Button onClick={handleConnect} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Link2 className="h-4 w-4 mr-2" />}
                {saving ? "Connecting..." : "Connect"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card shadow="default">
        <CardHeader className="flex flex-row items-start gap-4">
          <div className="rounded-lg bg-primary/10 p-2">
            <RefreshCw className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-lg">How It Works</CardTitle>
            <CardDescription>What happens when a student is marked absent</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <p>Once the bot is connected, each parent links their Telegram account once from the parent portal. The parent presses Connect Telegram, Telegram opens, and they press Start. The account is linked automatically.</p>
          <p>When a student is marked absent, every linked parent gets:</p>
          <ol className="list-decimal list-inside space-y-1">
            <li>An in-app notification (always)</li>
            <li>A Telegram message (only if the parent linked Telegram and turned it on)</li>
            <li>An email (only if the parent turned email on)</li>
          </ol>
          <p className="pt-2">A Telegram outage never stops attendance from being saved. Failed messages are written to the server log; they are not shown here.</p>
          <p className="pt-2 text-xs">SMS is not available yet and is planned for a later release.</p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title="Disconnect Telegram bot?"
        description="Parents linked through this bot stop receiving absence alerts on Telegram immediately. In-app notifications keep working, and parents can be re-linked after a new bot is connected."
        confirmLabel="Disconnect bot"
        variant="destructive"
        onConfirm={handleDisconnect}
      />
    </div>
  )
}
