import { describe, expect, it } from 'vitest'
import {
  DECK_PREV_OFFSCREEN,
  DECK_STEP_SCALE,
  DECK_STEP_Y,
  deckCardPose,
  deckDragUpdate,
  deckProgress,
  deckReleaseDecision
} from './project-deck-physics'

const W = 360

describe('deck drag', () => {
  it('moves the top card 1:1 with the finger to the right', () => {
    expect(deckDragUpdate(120, W)).toEqual({ mode: 1, dragX: 120, prevX: -W * DECK_PREV_OFFSCREEN })
    const top = deckCardPose({
      index: 0,
      count: 4,
      mode: 1,
      dragX: 120,
      prevX: 0,
      width: W,
      reduced: false
    })
    expect(top.translateX).toBe(120)
    expect(top.rotateDeg).toBeGreaterThan(0)
  })

  it('pulls the previous card in from the left when dragging left', () => {
    const update = deckDragUpdate(-100, W)
    expect(update.mode).toBe(2)
    expect(update.prevX).toBeGreaterThan(-W * DECK_PREV_OFFSCREEN)
    const incoming = deckCardPose({
      index: 3,
      count: 4,
      mode: 2,
      dragX: 0,
      prevX: update.prevX,
      width: W,
      reduced: false
    })
    expect(incoming.zIndex).toBeGreaterThan(4)
    expect(incoming.translateX).toBe(update.prevX)
  })

  it('advances the cards behind with the same drag, never on their own', () => {
    const atRest = deckCardPose({
      index: 1,
      count: 4,
      mode: 0,
      dragX: 0,
      prevX: 0,
      width: W,
      reduced: false
    })
    expect(atRest).toMatchObject({ translateY: DECK_STEP_Y, scale: 1 - DECK_STEP_SCALE })
    const halfway = deckCardPose({
      index: 1,
      count: 4,
      mode: 1,
      dragX: W * 0.3,
      prevX: 0,
      width: W,
      reduced: false
    })
    expect(halfway.translateY).toBeCloseTo(DECK_STEP_Y / 2)
    expect(deckProgress(1, W * 0.6, 0, W)).toBe(1)
  })

  it('hides cards past the third and fades the fourth in as the deck advances', () => {
    expect(
      deckCardPose({ index: 4, count: 6, mode: 0, dragX: 0, prevX: 0, width: W, reduced: false })
        .opacity
    ).toBe(0)
    const rising = deckCardPose({
      index: 3,
      count: 6,
      mode: 1,
      dragX: W * 0.3,
      prevX: 0,
      width: W,
      reduced: false
    })
    expect(rising.opacity).toBeCloseTo(0.5)
  })

  it('drops rotation under reduced motion', () => {
    expect(
      deckCardPose({ index: 0, count: 3, mode: 1, dragX: 100, prevX: 0, width: W, reduced: true })
        .rotateDeg
    ).toBe(0)
  })
})

describe('deck release', () => {
  it('commits on distance or on a flick, and springs back otherwise', () => {
    expect(deckReleaseDecision({ mode: 1, dragX: W * 0.4, prevX: 0, velocityX: 0, width: W })).toBe(
      'forward'
    )
    expect(deckReleaseDecision({ mode: 1, dragX: 30, prevX: 0, velocityX: 900, width: W })).toBe(
      'forward'
    )
    expect(deckReleaseDecision({ mode: 1, dragX: 30, prevX: 0, velocityX: 100, width: W })).toBe(
      'cancel'
    )
    const nearlyIn = deckDragUpdate(-W * 0.6, W).prevX
    expect(
      deckReleaseDecision({ mode: 2, dragX: 0, prevX: nearlyIn, velocityX: 0, width: W })
    ).toBe('back')
    const barely = deckDragUpdate(-20, W).prevX
    expect(
      deckReleaseDecision({ mode: 2, dragX: 0, prevX: barely, velocityX: -900, width: W })
    ).toBe('back')
    expect(deckReleaseDecision({ mode: 2, dragX: 0, prevX: barely, velocityX: 0, width: W })).toBe(
      'cancel'
    )
  })
})
