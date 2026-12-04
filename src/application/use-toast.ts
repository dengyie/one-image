import { useCallback, useRef, useState } from 'react'
import type { ToastItem } from '../components/kit/ToastStack'

export function useToastQueue(maxItems = 3) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const seqRef = useRef(0)

  const pushToast = useCallback(
    (message: string, type: ToastItem['type'] = 'info') => {
      const id = ++seqRef.current
      setToasts((prev) => [...prev.slice(-(maxItems - 1)), { id, message, type }])
    },
    [maxItems],
  )

  const dismissToast = useCallback((id: string | number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  return {
    toasts,
    pushToast,
    dismissToast,
  }
}
