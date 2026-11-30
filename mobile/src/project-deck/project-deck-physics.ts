/** 0: at rest, 1: the top card is dragged right, 2: the previous card is pulled in from the left. */
export type DeckMode = 0 | 1 | 2

export const DECK_VISIBLE_DEPTH = 3
export const DECK_STEP_Y = 14
export const DECK_STEP_SCALE = 0.05
export const DECK_MAX_ROTATE_DEG = 9
/** The incoming previous card rests this far off the left edge, in card widths. */
export const DECK_PREV_OFFSCREEN = 1.1
/** The incoming card covers ground a little faster than the finger so a short drag brings it in. */
export const DECK_PREV_LEAD = 1.4
export const DECK_COMMIT_DISTANCE = 0.35
export const DECK_COMMIT_VELOCITY = 650

export type DeckCardPose = {
  translateX: number
  translateY: number
  rotateDeg: number
  scale: number
  opacity: number
  zIndex: number
  /** Darkens cards further back; 0 on top. */
  shade: number
}

/** How far the stack behind has advanced, 0..1, derived from the one value the finger moves. */
export function deckProgress(mode: DeckMode, dragX: number, prevX: number, width: number): number {
  'worklet'
  if (width <= 0) {
    return 0
  }
  if (mode === 1) {
    return Math.min(Math.max(dragX / (width * 0.6), 0), 1)
  }
  if (mode === 2) {
    const off = width * DECK_PREV_OFFSCREEN
    return Math.min(Math.max((prevX + off) / off, 0), 1)
  }
  return 0
}

/** Where card `index` (0 = top) of `count` sits for the current drag. */
export function deckCardPose(args: {
  index: number
  count: number
  mode: DeckMode
  dragX: number
  prevX: number
  width: number
  reduced: boolean
}): DeckCardPose {
  'worklet'
  const { index, count, mode, dragX, prevX, width, reduced } = args
  const progress = deckProgress(mode, dragX, prevX, width)
  const rotate = (x: number): number =>
    reduced || width <= 0 ? 0 : (x / width) * DECK_MAX_ROTATE_DEG
  if (mode === 1 && index === 0) {
    return {
      translateX: dragX,
      translateY: 0,
      rotateDeg: rotate(dragX),
      scale: 1,
      opacity: 1,
      zIndex: count + 1,
      shade: 0
    }
  }
  if (mode === 2 && index === count - 1 && count > 1) {
    return {
      translateX: prevX,
      translateY: 0,
      rotateDeg: rotate(prevX),
      scale: 1,
      opacity: 1,
      zIndex: count + 2,
      shade: 0
    }
  }
  const depth = Math.max(mode === 1 ? index - progress : mode === 2 ? index + progress : index, 0)
  const clamped = Math.min(depth, DECK_VISIBLE_DEPTH)
  const lastVisible = DECK_VISIBLE_DEPTH - 1
  return {
    translateX: 0,
    translateY: clamped * DECK_STEP_Y,
    rotateDeg: 0,
    scale: 1 - clamped * DECK_STEP_SCALE,
    opacity: depth <= lastVisible ? 1 : Math.min(Math.max(DECK_VISIBLE_DEPTH - depth, 0), 1),
    zIndex: count - index,
    shade: Math.min(depth * 0.22, 0.55)
  }
}

/** Distance or a flick commits; anything else springs back. */
export function deckReleaseDecision(args: {
  mode: DeckMode
  dragX: number
  prevX: number
  velocityX: number
  width: number
}): 'forward' | 'back' | 'cancel' {
  'worklet'
  const { mode, dragX, prevX, velocityX, width } = args
  if (mode === 1) {
    return dragX > width * DECK_COMMIT_DISTANCE || (velocityX > DECK_COMMIT_VELOCITY && dragX > 12)
      ? 'forward'
      : 'cancel'
  }
  if (mode === 2) {
    const progress = deckProgress(mode, dragX, prevX, width)
    // Why 12px of finger travel, as on the right: a short flick is enough in both directions.
    const flickTravel = (12 * DECK_PREV_LEAD) / (width * DECK_PREV_OFFSCREEN)
    return progress > 0.55 || (velocityX < -DECK_COMMIT_VELOCITY && progress > flickTravel)
      ? 'back'
      : 'cancel'
  }
  return 'cancel'
}

/** Maps a horizontal drag to the deck's mode and the value it moves. */
export function deckDragUpdate(
  translationX: number,
  width: number
): { mode: DeckMode; dragX: number; prevX: number } {
  'worklet'
  const off = width * DECK_PREV_OFFSCREEN
  if (translationX >= 0) {
    return { mode: 1, dragX: translationX, prevX: -off }
  }
  return {
    mode: 2,
    dragX: 0,
    prevX: Math.min(Math.max(-off - translationX * DECK_PREV_LEAD, -off), 0)
  }
}
