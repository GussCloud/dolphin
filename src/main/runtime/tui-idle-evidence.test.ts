import { describe, expect, it } from 'vitest'
import {
  hasQuietAgentReadyPrompt,
  isTuiIdleSatisfied,
  type TuiIdleEvidenceRecord,
  type TuiIdleSatisfactionInput
} from './tui-idle-evidence'
import { detectAgentStatusFromTitle } from '../../shared/agent-detection'
import { detectQuietReadyPromptAgent, isKnownReadyPromptPreview } from './terminal-wait-detection'

const QUIESCENCE_MS = 3000

function record(overrides: Partial<TuiIdleEvidenceRecord> = {}): TuiIdleEvidenceRecord {
  return {
    lastAgentStatus: null,
    lastOutputAt: Date.now() - QUIESCENCE_MS * 2,
    lastOscTitle: 'tmp',
    ...overrides
  }
}

function input(overrides: Partial<TuiIdleSatisfactionInput> = {}): TuiIdleSatisfactionInput {
  return {
    record: record(),
    readPositiveBodyEvidence: () => false,
    readQuietReadyBodyAgent: () => 'muse',
    agent: 'muse',
    firstPartyStatus: null,
    quiescenceMs: QUIESCENCE_MS,
    ...overrides
  }
}

describe('hasQuietAgentReadyPrompt', () => {
  it('settles a Muse ready screen once the stream has gone quiet', () => {
    expect(hasQuietAgentReadyPrompt(record(), 'muse', () => 'muse', QUIESCENCE_MS)).toBe(true)
  })

  it('refuses while the pane is still streaming', () => {
    expect(
      hasQuietAgentReadyPrompt(
        record({ lastOutputAt: Date.now() }),
        'muse',
        () => 'muse',
        QUIESCENCE_MS
      )
    ).toBe(false)
  })

  it('refuses without an output clock, like the tier-3 lane', () => {
    expect(
      hasQuietAgentReadyPrompt(record({ lastOutputAt: null }), 'muse', () => 'muse', QUIESCENCE_MS)
    ).toBe(false)
  })

  it('refuses without a ready screen', () => {
    expect(hasQuietAgentReadyPrompt(record(), 'muse', () => null, QUIESCENCE_MS)).toBe(false)
  })

  it('covers adopted panes that carry no launch metadata', () => {
    expect(hasQuietAgentReadyPrompt(record(), null, () => 'muse', QUIESCENCE_MS)).toBe(true)
    expect(hasQuietAgentReadyPrompt(record(), undefined, () => 'muse', QUIESCENCE_MS)).toBe(true)
  })

  it('refuses another agent quoting Muse in its scrollback', () => {
    expect(hasQuietAgentReadyPrompt(record(), 'codex', () => 'muse', QUIESCENCE_MS)).toBe(false)
  })
})

describe('isTuiIdleSatisfied muse lane', () => {
  it('settles a quiet Muse pane with no title signal at all', () => {
    expect(isTuiIdleSatisfied(input())).toBe(true)
  })

  it('lets a fresh first-party working status veto the Muse body', () => {
    expect(
      isTuiIdleSatisfied(input({ firstPartyStatus: { state: 'working', updatedAt: Date.now() } }))
    ).toBe(false)
  })
})

describe('isTuiIdleSatisfied kiro lane', () => {
  // Reconstruction: title and footer from a user report of kiro-cli 3.12.1, not a captured transcript.
  const KIRO_TITLE = '\u25d0 kiro: New Session'
  const kiroRecord = (overrides: Partial<TuiIdleEvidenceRecord> = {}): TuiIdleEvidenceRecord =>
    record({
      lastAgentStatus: detectAgentStatusFromTitle(KIRO_TITLE),
      lastOscTitle: KIRO_TITLE,
      ...overrides
    })
  const kiroInput = (overrides: Partial<TuiIdleSatisfactionInput> = {}): TuiIdleSatisfactionInput =>
    input({
      record: kiroRecord(),
      rendererTitle: KIRO_TITLE,
      readQuietReadyBodyAgent: () => 'kiro',
      agent: 'kiro',
      ...overrides
    })

  it('reads the reported Kiro title as working, so no title lane can settle', () => {
    expect(detectAgentStatusFromTitle(KIRO_TITLE)).toBe('working')
    expect(isTuiIdleSatisfied(kiroInput({ readQuietReadyBodyAgent: () => null }))).toBe(false)
  })

  it('settles a quiet Kiro pane showing its prompt footer', () => {
    expect(isTuiIdleSatisfied(kiroInput())).toBe(true)
  })

  it('settles an agent-unknown pane showing the Kiro footer', () => {
    expect(isTuiIdleSatisfied(kiroInput({ agent: null }))).toBe(true)
  })

  it('refuses the footer while the pane is still streaming', () => {
    expect(
      isTuiIdleSatisfied(kiroInput({ record: kiroRecord({ lastOutputAt: Date.now() }) }))
    ).toBe(false)
  })

  it('refuses the Kiro footer in another agent pane', () => {
    expect(isTuiIdleSatisfied(kiroInput({ agent: 'codex' }))).toBe(false)
    expect(isTuiIdleSatisfied(kiroInput({ agent: 'muse' }))).toBe(false)
  })

  it('lets a fresh first-party working status veto the Kiro footer', () => {
    expect(
      isTuiIdleSatisfied(
        kiroInput({ firstPartyStatus: { state: 'working', updatedAt: Date.now() } })
      )
    ).toBe(false)
  })
})

describe('isTuiIdleSatisfied kiro lane, end to end through the body detector', () => {
  const KIRO_TITLE = '\u25d0 kiro: New Session'
  const settles = (body: string, agent: TuiIdleSatisfactionInput['agent']): boolean =>
    isTuiIdleSatisfied(
      input({
        record: record({
          lastAgentStatus: detectAgentStatusFromTitle(KIRO_TITLE),
          lastOscTitle: KIRO_TITLE
        }),
        rendererTitle: KIRO_TITLE,
        readPositiveBodyEvidence: () => isKnownReadyPromptPreview(body),
        readQuietReadyBodyAgent: () => detectQuietReadyPromptAgent(body),
        agent
      })
    )
  const banner = '  Kiro\n  Welcome to Kiro CLI\n'

  it('settles on the footer and not on the banner alone', () => {
    expect(settles(`${banner}\n> \n  Ask a question or describe a task\n`, 'kiro')).toBe(true)
    expect(settles(`${banner}\n> \n  Ask a question or describe a task\n`, null)).toBe(true)
    expect(settles(banner, 'kiro')).toBe(false)
    expect(settles(banner, null)).toBe(false)
  })
})
