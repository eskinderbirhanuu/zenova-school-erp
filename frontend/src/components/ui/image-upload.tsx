"use client"

import { useRef, useState } from "react"
import { ImageIcon, Loader2, ShieldCheck, Trash2, Upload } from "lucide-react"
import { uploadsService } from "@/services/api"
import { toast } from "@/hooks/use-toast"

interface ImageUploadProps {
  value?: string | null
  onChange: (url: string) => void
  label?: string
  hint?: string
  required?: boolean
  /** "id" uploads into private (non-public) storage. */
  variant?: "photo" | "id" | "logo"
  id?: string
  disabled?: boolean
  className?: string
}

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = ["image/jpeg", "image/png", "image/webp"]

/**
 * Image picker + uploader. Uploads immediately and returns the stored URL
 * (public image store for photos/logos, private store for national-ID scans).
 */
export function ImageUpload({
  value,
  onChange,
  label,
  hint,
  required,
  variant = "photo",
  id,
  disabled,
  className = "",
}: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const isPrivate = !!value && value.startsWith("private://")

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    if (!ALLOWED.includes(file.type)) {
      toast({ title: "Only JPG, PNG or WEBP images are allowed", variant: "destructive" })
      return
    }
    if (file.size > MAX_BYTES) {
      toast({ title: "Image is too large (max 5MB)", variant: "destructive" })
      return
    }
    setUploading(true)
    try {
      const res = variant === "id" ? await uploadsService.idDocument(file) : await uploadsService.image(file)
      onChange(res.data.url)
    } catch (err: any) {
      toast({
        title: "Upload failed",
        description: err?.response?.data?.detail || err?.message,
        variant: "destructive",
      })
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
      )}
      <div className="flex items-center gap-3">
        <div
          className={`relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/40 ${
            variant === "logo" ? "bg-white" : ""
          }`}
        >
          {value && !isPrivate ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={label || "Uploaded image"} className="h-full w-full object-cover" />
          ) : isPrivate ? (
            <ShieldCheck className="h-7 w-7 text-emerald-600" aria-hidden="true" />
          ) : (
            <ImageIcon className="h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
          )}
          {uploading && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/70">
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <input
            ref={inputRef}
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/60 bg-background px-3 text-sm font-medium transition-colors hover:bg-muted disabled:opacity-50"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {value ? "Change" : "Upload"}
            </button>
            {value && (
              <button
                type="button"
                disabled={disabled || uploading}
                onClick={() => onChange("")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border/60 bg-background px-3 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            )}
          </div>
          {isPrivate && <span className="text-xs text-emerald-600">Saved securely (locked)</span>}
          {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
        </div>
      </div>
    </div>
  )
}
