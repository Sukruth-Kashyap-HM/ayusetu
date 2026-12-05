import { describe, expect, it } from 'vitest'
import { clamp, formatBytes, initials, sha256Hex, truncateMiddle } from '@/lib/utils'

describe('utility helpers', () => {
  it('formats byte counts cleanly', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1048576)).toBe('1.0 MB')
  })

  it('truncates long UIDs and SHA-256 digests in the middle', () => {
    const uid = '1.2.826.0.1.3680043.8.498.10442'
    expect(truncateMiddle(uid, 8, 6)).toBe('1.2.826.….10442')
  })

  it('extracts initials and clamps values', () => {
    expect(initials('Asha Rao')).toBe('AR')
    expect(clamp(120, 0, 100)).toBe(100)
    expect(clamp(-5, 0, 100)).toBe(0)
  })

  it('computes SHA-256 hex digest using Web Crypto', async () => {
    const buf = new TextEncoder().encode('rad-relay-test').buffer
    const digest = await sha256Hex(buf)
    expect(digest).toMatch(/^[a-f0-9]{64}$/)
  })
})
