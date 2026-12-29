"use client"

import { useState, useEffect } from "react"
import { Fingerprint, Plus, Trash2, Loader2, Smartphone, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { toast } from "@/hooks/use-toast"
import { listPasskeys, registerPasskey, deletePasskey, type WebAuthnCredential } from "@/lib/webauthn"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    title: "Passkeys",
    description: "Sign in with your fingerprint, face, or device PIN — faster and more secure than a password.",
    addPasskey: "Add Passkey",
    registering: "Registering...",
    noPasskeys: "No passkeys registered yet.",
    noPasskeysHint: "Add a passkey to sign in without a password.",
    unknownDevice: "Unknown device",
    added: "Added {date}",
    unknown: "Unknown",
    lastUsed: " · Last used {date}",
    registeredTitle: "Passkey registered",
    registeredBody: "You can now use your passkey to sign in.",
    registerFailed: "Failed to register passkey",
    deletedTitle: "Passkey deleted",
    deleteFailed: "Failed to delete passkey",
  },
  am: {
    title: "ፓስኪዎች",
    description: "በጣት አሻራ፣ በፊት ወይም በመሣሪያ ፒን ይግቡ — ከይለፍ ቃል ፈጣንና የበለጠ አስተማማኝ።",
    addPasskey: "ፓስኪ ጨምር",
    registering: "በመመዝገብ ላይ...",
    noPasskeys: "እስካሁን ምንም ፓስኪ አልተመዘገበም።",
    noPasskeysHint: "ያለ ይለፍ ቃል ለመግባት ፓስኪ ይጨምሩ።",
    unknownDevice: "ያልታወቀ መሣሪያ",
    added: "የተጨመረበት {date}",
    unknown: "ያልታወቀ",
    lastUsed: " · መጨረሻ ጥቅም ላይ የዋለው {date}",
    registeredTitle: "ፓስኪ ተመዝግቧል",
    registeredBody: "አሁን በፓስኪዎ መግባት ይችላሉ።",
    registerFailed: "ፓስኪ መመዝገብ አልተሳካም",
    deletedTitle: "ፓስኪ ተሰርዟል",
    deleteFailed: "ፓስኪ መሰረዝ አልተሳካም",
  },
  om: {
    title: "Passkey",
    description: "Lakkoofsa qulaa, fuula yookaan PIN meeshaadhaan seeni — jecha darbii caalaa saffisaa fi nageenya qabeessa.",
    addPasskey: "Passkey Dabalii",
    registering: "Galmeessaa jira...",
    noPasskeys: "Ammaaf passkey hin galmeeffamne.",
    noPasskeysHint: "Bilbila darbii malee seenuuf passkey dabalaa.",
    unknownDevice: "Meeshaa hin beekamne",
    added: "Dabalame {date}",
    unknown: "Hin beekamne",
    lastUsed: " · Yeroo dhumaa fayyadame {date}",
    registeredTitle: "Passkey galmaa'eera",
    registeredBody: "Amma passkey keessaniin seenuu dandeessu.",
    registerFailed: "Passkey galmeessuu hin dandeenye",
    deletedTitle: "Passkey haqameera",
    deleteFailed: "Passkey haquu hin dandeenye",
  },
  ti: {
    title: "ፓስኪታት",
    description: "ብኣጻብኦት፣ ብገጽ ወይ ብPIN መሳርሒ ኣእቱ — ቀልጣፍን ካብ ቃል መእተዊ ቕኑዕን።",
    addPasskey: "ፓስኪ ወስኽ",
    registering: "ኣብ ምምዝጋብ ኣለ...",
    noPasskeys: "ክሳብ ሕጂ ሓደ እኳ ፓስኪ ኣይተመዝገበን።",
    noPasskeysHint: "ብዘይ ቃል መእተዊ ንምእታው ፓስኪ ወስኽ።",
    unknownDevice: "ዘይተፈልጠ መሳርሒ",
    added: "ተወሲኹ {date}",
    unknown: "ዘይተፈልጠ",
    lastUsed: " · መወዳእታ ተጠቒሙ {date}",
    registeredTitle: "ፓስኪ ተመዝጊቡ",
    registeredBody: "ሕጂ ብፓስክኻ ክትኣቱ ትኽእል።",
    registerFailed: "ፓስኪ ምምዝጋብ ኣይተዓወተን",
    deletedTitle: "ፓስኪ ተሰሪዙ",
    deleteFailed: "ፓስኪ ምስራዝ ኣይተዓወተን",
  },
}

export function PasskeyManager() {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  const [credentials, setCredentials] = useState<WebAuthnCredential[]>([])
  const [loading, setLoading] = useState(true)
  const [registering, setRegistering] = useState(false)

  const fetchCredentials = async () => {
    try {
      const creds = await listPasskeys()
      setCredentials(creds)
    } catch {
      // Not supported or not available
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchCredentials() }, [])

  const handleRegister = async () => {
    setRegistering(true)
    try {
      const deviceName = `Browser on ${navigator.platform || "Unknown"}`
      await registerPasskey(deviceName)
      toast({ title: t.registeredTitle, description: t.registeredBody })
      await fetchCredentials()
    } catch (err: any) {
      if (err.message === "User cancelled") return
      toast({ title: t.registerFailed, description: err.message, variant: "destructive" })
    } finally {
      setRegistering(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deletePasskey(id)
      setCredentials((prev) => prev.filter((c) => c.id !== id))
      toast({ title: t.deletedTitle })
    } catch (err: any) {
      toast({ title: t.deleteFailed, description: err.message, variant: "destructive" })
    }
  }

  if (!window.PublicKeyCredential) {
    return null
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Fingerprint className="h-5 w-5" />
            {t.title}
          </CardTitle>
          <CardDescription>
            {t.description}
          </CardDescription>
        </div>
        <Button onClick={handleRegister} disabled={registering} size="sm" variant="outline">
          {registering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {registering ? t.registering : t.addPasskey}
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : credentials.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-muted-foreground">
            <AlertCircle className="h-8 w-8" />
            <p>{t.noPasskeys}</p>
            <p className="text-xs">{t.noPasskeysHint}</p>
          </div>
        ) : (
          credentials.map((cred) => (
            <div
              key={cred.id}
              className="flex items-center justify-between rounded-lg border p-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                  <Smartphone className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">{cred.device_name || t.unknownDevice}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.added.replace("{date}", cred.created_at ? new Date(cred.created_at).toLocaleDateString() : t.unknown)}
                    {cred.last_used_at ? t.lastUsed.replace("{date}", new Date(cred.last_used_at).toLocaleDateString()) : ""}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => handleDelete(cred.id)}
                variant="ghost"
                size="icon"
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
