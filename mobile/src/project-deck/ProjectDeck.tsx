import { useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { ChevronLeft, ChevronRight } from 'lucide-react-native'
import { projectDeckCatalog } from '../i18n/catalogs/project-deck'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { triggerSelection } from '../platform/haptics'
import { colors, spacing } from '../theme/mobile-theme'
import { reconcileDeckOrder, rotateDeckBack, rotateDeckForward } from './project-deck-model'
import {
  DECK_COMMIT_DISTANCE,
  DECK_PREV_OFFSCREEN,
  deckCardPose,
  deckDragUpdate,
  deckProgress,
  deckReleaseDecision,
  type DeckMode
} from './project-deck-physics'

// Release after a drag carries the finger's velocity; buttons apply no force, so no overshoot.
const RELEASE_SPRING = { duration: 300, dampingRatio: 0.8 }
const SNAP_BACK_SPRING = { duration: 400, dampingRatio: 0.8 }
const BUTTON_SPRING = { duration: 300, dampingRatio: 1 }
const REDUCED_TIMING = { duration: 150, easing: Easing.bezier(0.23, 1, 0.32, 1) }

export type DeckItem = { key: string }

/** Projects as a stack of cards: right sends the top card to the back, left brings the last one back. */
export function ProjectDeck<T extends DeckItem>(props: {
  items: T[]
  height: number
  renderCard: (item: T, isTop: boolean) => ReactNode
  onOpen: (item: T) => void
}) {
  const t = useMobileTranslation(projectDeckCatalog)
  const reduced = useReducedMotion()
  const keys = useMemo(() => props.items.map((item) => item.key), [props.items])
  const [order, setOrder] = useState<string[]>(keys)
  const byKey = useMemo(() => new Map(props.items.map((item) => [item.key, item])), [props.items])
  const width = useSharedValue(0)
  const mode = useSharedValue<DeckMode>(0)
  const dragX = useSharedValue(0)
  const prevX = useSharedValue(0)

  useEffect(() => {
    setOrder((current) => reconcileDeckOrder(current, keys))
  }, [keys])

  // Why a layout effect: the reset must land with the new order, or the moved card flashes back on top.
  const [pendingReset, setPendingReset] = useState(0)
  useLayoutEffect(() => {
    if (pendingReset > 0) {
      mode.set(0)
      dragX.set(0)
      prevX.set(-width.get() * DECK_PREV_OFFSCREEN)
    }
  }, [pendingReset, mode, dragX, prevX, width])

  const commit = useCallback((direction: 'forward' | 'back') => {
    setOrder((current) =>
      direction === 'forward' ? rotateDeckForward(current) : rotateDeckBack(current)
    )
    setPendingReset((n) => n + 1)
  }, [])

  const settle = useCallback(
    (direction: 'forward' | 'back' | 'cancel', velocity: number) => {
      'worklet'
      const w = width.get()
      const release = reduced ? null : { ...RELEASE_SPRING, velocity }
      const done = (finished?: boolean) => {
        'worklet'
        if (finished && direction !== 'cancel') {
          scheduleOnRN(commit, direction)
        } else if (finished) {
          mode.set(0)
        }
      }
      if (direction === 'forward') {
        dragX.set(
          release ? withSpring(w * 1.25, release, done) : withTiming(w * 1.25, REDUCED_TIMING, done)
        )
      } else if (direction === 'back') {
        prevX.set(release ? withSpring(0, release, done) : withTiming(0, REDUCED_TIMING, done))
      } else if (mode.get() === 2) {
        prevX.set(withSpring(-w * DECK_PREV_OFFSCREEN, { ...SNAP_BACK_SPRING, velocity }, done))
      } else {
        dragX.set(withSpring(0, { ...SNAP_BACK_SPRING, velocity }, done))
      }
    },
    [commit, dragX, mode, prevX, reduced, width]
  )

  const count = order.length
  const pan = useMemo(
    () =>
      Gesture.Pan()
        // Why: horizontal only, so the screen still scrolls and the edge-back gesture still works.
        .activeOffsetX([-10, 10])
        .failOffsetY([-14, 14])
        .maxPointers(1)
        .onBegin(() => {
          // Catch a card mid-flight; the drag continues from where it is now.
          cancelAnimation(dragX)
          cancelAnimation(prevX)
        })
        .onUpdate((event) => {
          const w = width.get()
          if (count < 2) {
            mode.set(1)
            dragX.set(event.translationX * 0.2)
            return
          }
          const next = deckDragUpdate(event.translationX, w)
          mode.set(next.mode)
          dragX.set(next.dragX)
          prevX.set(next.prevX)
        })
        .onEnd((event) => {
          const decision =
            count < 2
              ? 'cancel'
              : deckReleaseDecision({
                  mode: mode.get(),
                  dragX: dragX.get(),
                  prevX: prevX.get(),
                  velocityX: event.velocityX,
                  width: width.get()
                })
          const velocity = mode.get() === 2 ? -event.velocityX * 1.4 : event.velocityX
          settle(decision, velocity)
        }),
    [count, dragX, mode, prevX, settle, width]
  )

  // One haptic per crossing, on the frame the commit point is passed.
  useAnimatedReaction(
    () => {
      const w = width.get()
      if (mode.get() === 1) {
        return dragX.get() > w * DECK_COMMIT_DISTANCE
      }
      return mode.get() === 2 && deckProgress(2, 0, prevX.get(), w) > 0.55
    },
    (over, previous) => {
      if (over && previous === false) {
        scheduleOnRN(triggerSelection)
      }
    },
    [dragX, mode, prevX, width]
  )

  const step = useCallback(
    (direction: 'forward' | 'back') => {
      if (count < 2) {
        return
      }
      const w = width.get()
      const done = (finished?: boolean) => {
        'worklet'
        if (finished) {
          scheduleOnRN(commit, direction)
        }
      }
      if (direction === 'forward') {
        mode.set(1)
        dragX.set(
          reduced
            ? withTiming(w * 1.25, REDUCED_TIMING, done)
            : withSpring(w * 1.25, BUTTON_SPRING, done)
        )
      } else {
        mode.set(2)
        prevX.set(-w * DECK_PREV_OFFSCREEN)
        prevX.set(
          reduced ? withTiming(0, REDUCED_TIMING, done) : withSpring(0, BUTTON_SPRING, done)
        )
      }
    },
    [commit, count, dragX, mode, prevX, reduced, width]
  )

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      width.set(event.nativeEvent.layout.width)
      prevX.set(-event.nativeEvent.layout.width * DECK_PREV_OFFSCREEN)
    },
    [prevX, width]
  )

  const top = order[0] ? byKey.get(order[0]) : undefined
  const topIndex = top ? props.items.indexOf(top) : -1

  return (
    <View style={styles.wrap}>
      <GestureDetector gesture={pan}>
        <View
          style={[styles.deck, { height: props.height + 32 }]}
          onLayout={onLayout}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={
            top ? `${t('counter', { index: topIndex + 1, total: count })}` : undefined
          }
          accessibilityActions={[
            { name: 'increment' },
            { name: 'decrement' },
            { name: 'activate' }
          ]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'increment') {
              step('forward')
            } else if (event.nativeEvent.actionName === 'decrement') {
              step('back')
            } else if (top) {
              props.onOpen(top)
            }
          }}
        >
          {order.map((key, index) => {
            const item = byKey.get(key)
            return item ? (
              <DeckCard
                key={key}
                index={index}
                count={count}
                height={props.height}
                mode={mode}
                dragX={dragX}
                prevX={prevX}
                width={width}
                reduced={reduced}
                onPress={index === 0 ? () => props.onOpen(item) : undefined}
              >
                {props.renderCard(item, index === 0)}
              </DeckCard>
            ) : null
          })}
        </View>
      </GestureDetector>
      <Text style={styles.hint}>{t('swipeHint')}</Text>
      <View style={styles.nav}>
        <NavButton label={t('previous')} onPress={() => step('back')}>
          <ChevronLeft size={18} color={colors.textSecondary} />
        </NavButton>
        <Text style={styles.counter}>
          {topIndex >= 0 ? t('counter', { index: topIndex + 1, total: count }) : ''}
        </Text>
        <NavButton label={t('next')} onPress={() => step('forward')}>
          <ChevronRight size={18} color={colors.textSecondary} />
        </NavButton>
      </View>
    </View>
  )
}

function DeckCard(props: {
  index: number
  count: number
  height: number
  mode: SharedValue<DeckMode>
  dragX: SharedValue<number>
  prevX: SharedValue<number>
  width: SharedValue<number>
  reduced: boolean
  onPress?: () => void
  children: ReactNode
}) {
  const { index, count, mode, dragX, prevX, width, reduced } = props
  const cardStyle = useAnimatedStyle(() => {
    const pose = deckCardPose({
      index,
      count,
      mode: mode.get(),
      dragX: dragX.get(),
      prevX: prevX.get(),
      width: width.get(),
      reduced
    })
    return {
      zIndex: pose.zIndex,
      opacity: pose.opacity,
      transform: [
        { translateX: pose.translateX },
        { translateY: pose.translateY },
        { rotate: `${pose.rotateDeg}deg` },
        { scale: pose.scale }
      ]
    }
  }, [count, dragX, index, mode, prevX, reduced, width])
  const shadeStyle = useAnimatedStyle(
    () => ({
      opacity: deckCardPose({
        index,
        count,
        mode: mode.get(),
        dragX: dragX.get(),
        prevX: prevX.get(),
        width: width.get(),
        reduced
      }).shade
    }),
    [count, dragX, index, mode, prevX, reduced, width]
  )
  return (
    <Animated.View
      style={[styles.card, { height: props.height }, cardStyle]}
      pointerEvents={props.onPress ? 'auto' : 'none'}
    >
      <Pressable style={styles.fill} onPress={props.onPress} disabled={!props.onPress}>
        {props.children}
      </Pressable>
      <Animated.View pointerEvents="none" style={[styles.shade, shadeStyle]} />
    </Animated.View>
  )
}

function NavButton(props: { label: string; onPress: () => void; children: ReactNode }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.navButton, pressed && styles.navPressed]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      hitSlop={6}
    >
      {props.children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  deck: { position: 'relative' },
  card: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    overflow: 'hidden',
    transformOrigin: 'bottom'
  },
  fill: { flex: 1 },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.bgBase },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: spacing.xl
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md
  },
  navButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgPanel,
    alignItems: 'center',
    justifyContent: 'center'
  },
  navPressed: { transform: [{ scale: 0.94 }] },
  counter: {
    color: colors.textMuted,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    minWidth: 60,
    textAlign: 'center'
  }
})
