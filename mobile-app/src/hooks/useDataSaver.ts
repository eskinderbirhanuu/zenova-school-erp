import { useEffect, useState } from "react"
import { getDataSaver, setDataSaver } from "../services/storage"

const listeners = new Set<(value: boolean) => void>()
let current = false
let loaded = false

function publish(value: boolean) {
  current = value
  for (const listener of listeners) listener(value)
}

/** Device-wide data-saver preference, shared by every screen that reads it. */
export function useDataSaver(): { dataSaver: boolean; setDataSaverValue: (value: boolean) => void } {
  const [dataSaver, setLocal] = useState(current)

  useEffect(() => {
    listeners.add(setLocal)
    if (!loaded) {
      loaded = true
      getDataSaver().then((stored) => publish(stored)).catch(() => {})
    }
    return () => {
      listeners.delete(setLocal)
    }
  }, [])

  const setDataSaverValue = (value: boolean) => {
    publish(value)
    setDataSaver(value).catch(() => {})
  }

  return { dataSaver, setDataSaverValue }
}
