import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { afterEach, describe, expect, it, vi } from 'vitest'

type Handlers = {
  onBegin?: () => void
  onUpdate?: (e: { translationX: number }) => void
  onEnd?: (e: { velocityX: number }) => void
}
type SpringCall = {
  to: number
  config: { velocity?: number; dampingRatio?: number }
  callback?: (finished?: boolean) => void
}

const harness = vi.hoisted((): { pans: Handlers[]; springs: SpringCall[]; haptics: number } => ({
  pans: [],
  springs: [],
  haptics: 0
}))

vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  StyleSheet: { create: <T,>(styles: T) => styles, absoluteFillObject: {} },
  Text: 'Text',
  View: 'View'
}))
vi.mock('lucide-react-native', () => ({ ChevronLeft: 'ChevronLeft', ChevronRight: 'ChevronRight' }))
vi.mock('../platform/haptics', () => ({
  triggerSelection: () => {
    harness.haptics += 1
  }
}))
vi.mock('react-native-gesture-handler', () => {
  function pan() {
    const handlers: Handlers = {}
    harness.pans.push(handlers)
    const chain: Record<string, unknown> = {}
    for (const name of ['activeOffsetX', 'failOffsetY', 'maxPointers'] as const) {
      chain[name] = () => chain
    }
    for (const name of ['onBegin', 'onUpdate', 'onEnd'] as const) {
      chain[name] = (fn: never) => {
        handlers[name] = fn
        return chain
      }
    }
    return chain
  }
  return { Gesture: { Pan: pan }, GestureDetector: 'GestureDetector' }
})
vi.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args)
}))
vi.mock('react-native-reanimated', async () => {
  const { useState } = await import('react')
  return {
    default: { View: 'AnimatedView' },
    useSharedValue: (initial: unknown) =>
      useState(() => {
        const box = {
          value: initial,
          get: () => box.value,
          set: (next: unknown) => {
            box.value = next
          }
        }
        return box
      })[0],
    useAnimatedStyle: () => ({}),
    useAnimatedReaction: () => {},
    useReducedMotion: () => false,
    cancelAnimation: () => {},
    withSpring: (to: number, config: SpringCall['config'], callback?: SpringCall['callback']) => {
      harness.springs.push({ to, config, callback })
      return to
    },
    withTiming: (to: number) => to,
    Easing: { bezier: () => (t: number) => t }
  }
})

import { ProjectDeck } from './ProjectDeck'

const items = [{ key: 'dolphin' }, { key: 'api' }, { key: 'site' }]
let renderer: ReactTestRenderer | null = null

afterEach(() => {
  act(() => renderer?.unmount())
  renderer = null
  harness.pans.length = 0
  harness.springs.length = 0
})

function render(onOpen = vi.fn()) {
  act(() => {
    renderer = create(
      <ProjectDeck
        items={items}
        height={400}
        onOpen={onOpen}
        renderCard={(item) => createElement('View', { testID: `card-${item.key}` })}
      />
    )
  })
  // The deck learns its width from layout, as on device.
  const deck = renderer!.root.find((node) => typeof node.props.onLayout === 'function')
  act(() => deck.props.onLayout({ nativeEvent: { layout: { width: 360, height: 432 } } }))
  return { onOpen }
}

function topOrder(): string[] {
  return renderer!.root
    .findAll((node) => String(node.props.testID ?? '').startsWith('card-'))
    .map((node) => String(node.props.testID).slice(5))
}

function drag(translationX: number, velocityX: number): void {
  const pan = harness.pans.at(-1)!
  pan.onBegin?.()
  pan.onUpdate?.({ translationX })
  pan.onEnd?.({ velocityX })
}

describe('ProjectDeck', () => {
  it('sends the top card to the back after a long drag right, with the finger velocity', () => {
    render()
    expect(topOrder()).toEqual(['dolphin', 'api', 'site'])
    drag(200, 300)
    const release = harness.springs.at(-1)!
    expect(release.config).toMatchObject({ dampingRatio: 0.8, velocity: 300 })
    act(() => release.callback?.(true))
    expect(topOrder()).toEqual(['api', 'site', 'dolphin'])
  })

  it('brings the last card back on a left flick', () => {
    render()
    drag(-30, -1200)
    act(() => harness.springs.at(-1)!.callback?.(true))
    expect(topOrder()).toEqual(['site', 'dolphin', 'api'])
  })

  it('springs back without reordering on a short, slow drag', () => {
    render()
    drag(40, 50)
    const back = harness.springs.at(-1)!
    expect(back.to).toBe(0)
    act(() => back.callback?.(true))
    expect(topOrder()).toEqual(['dolphin', 'api', 'site'])
  })

  it('opens the top card on tap and steps with the buttons without overshoot', () => {
    const { onOpen } = render()
    const topPress = renderer!.root.findAll(
      (node) => String(node.type) === 'Pressable' && node.props.disabled === false
    )[0]!
    act(() => topPress.props.onPress())
    expect(onOpen).toHaveBeenCalledWith({ key: 'dolphin' })
    const next = renderer!.root.find((node) => node.props.accessibilityLabel === 'Next project')
    act(() => next.props.onPress())
    const step = harness.springs.at(-1)!
    expect(step.config).toMatchObject({ dampingRatio: 1 })
    act(() => step.callback?.(true))
    expect(topOrder()).toEqual(['api', 'site', 'dolphin'])
  })
})
