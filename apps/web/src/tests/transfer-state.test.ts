import { describe, expect, it } from 'vitest'
import { TRANSFER_STATES } from '@/types/domain'
import { demoTransfers, schemeCatalogue } from '@/mocks/fixtures'

describe('transfer state machine and domain invariants', () => {
  it('includes every state specified in dossier §5 in order', () => {
    expect(TRANSFER_STATES).toEqual([
      'CREATED',
      'MANIFEST',
      'QUEUED_OFFLINE',
      'TRANSFERRING',
      'PAUSED',
      'RESUMING',
      'VERIFYING',
      'RECEIVED',
      'ACKNOWLEDGED',
    ])
  })

  it('keeps receipt acknowledgement separate from clinical review status', () => {
    const receivedNotReviewed = demoTransfers.find((t) => t.status === 'RECEIVED')
    expect(receivedNotReviewed).toBeDefined()
    expect(receivedNotReviewed?.integrity).toBe('verified')
    expect(receivedNotReviewed?.reviewStatus).toBe('not_started')
  })

  it('does not claim unverified scheme verification dates in seed catalogue', () => {
    for (const s of schemeCatalogue) {
      expect(s.officialUrl).toMatch(/^https:\/\//)
      expect(s.lastVerified).toBeNull()
    }
  })
})
