import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getEscapeStackDepth, registerEscapeHandler } from '../src/application/escape-stack'

type Listener = (event: {
  key: string
  defaultPrevented: boolean
  isComposing?: boolean
  preventDefault: () => void
  stopPropagation: () => void
}) => void

describe('escape-stack LIFO coordinator', () => {
  let listeners: Map<string, Set<Listener>>

  beforeEach(() => {
    listeners = new Map()
    ;(globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: Listener) => {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type)!.add(fn)
      },
      removeEventListener: (type: string, fn: Listener) => {
        listeners.get(type)?.delete(fn)
      },
    }
  })

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window
  })

  function fireKey(key: string, extra: Partial<Parameters<Listener>[0]> = {}) {
    let prevented = Boolean(extra.defaultPrevented)
    const event = {
      key,
      defaultPrevented: prevented,
      isComposing: extra.isComposing ?? false,
      preventDefault: () => {
        prevented = true
        event.defaultPrevented = true
      },
      stopPropagation: vi.fn(),
    }
    for (const fn of listeners.get('keydown') ?? []) {
      fn(event)
    }
    return event
  }

  it('dismisses only the topmost handler per Escape keystroke in LIFO order', () => {
    const order: string[] = []
    let unregInner: (() => void) | null = null
    let unregOuter: (() => void) | null = null

    unregOuter = registerEscapeHandler(() => () => {
      order.push('outer')
      unregOuter?.()
    })
    unregInner = registerEscapeHandler(() => () => {
      order.push('inner')
      unregInner?.()
    })

    expect(getEscapeStackDepth()).toBe(2)

    const first = fireKey('Escape')
    expect(order).toEqual(['inner'])
    expect(first.defaultPrevented).toBe(true)
    expect(getEscapeStackDepth()).toBe(1)

    fireKey('Escape')
    expect(order).toEqual(['inner', 'outer'])
    expect(getEscapeStackDepth()).toBe(0)
    expect(listeners.get('keydown')?.size ?? 0).toBe(0)
  })

  it('supports mid-stack cleanup and ignores composing or non-Escape events', () => {
    const a = vi.fn()
    const b = vi.fn()
    const unregA = registerEscapeHandler(() => a)
    const unregB = registerEscapeHandler(() => b)

    fireKey('Enter')
    fireKey('Escape', { isComposing: true })
    fireKey('Escape', { defaultPrevented: true })
    expect(a).not.toHaveBeenCalled()
    expect(b).not.toHaveBeenCalled()

    // Unregister top handler directly -> next Escape falls through to handler a
    unregB()
    expect(getEscapeStackDepth()).toBe(1)
    fireKey('Escape')
    expect(a).toHaveBeenCalledTimes(1)

    unregA()
    expect(getEscapeStackDepth()).toBe(0)
  })
})
