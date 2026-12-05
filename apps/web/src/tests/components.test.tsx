import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { AIDisclaimer, DemoBadge } from '@/components/feedback/states'
import { AuthPage } from '@/features/auth/AuthPage'
import { VerifyOtpPage } from '@/features/auth/VerifyOtpPage'
import { TooltipProvider } from '@/components/ui/primitives'

function renderWithRouter(ui: React.ReactNode, initialEntry = '/') {
  return render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </TooltipProvider>,
  )
}

describe('RAD-RELAY core components', () => {
  it('renders mandatory AI disclaimer safety wording', () => {
    render(<AIDisclaimer />)
    expect(screen.getByText(/AI-assisted research output — requires qualified professional review/i)).toBeInTheDocument()
  })

  it('renders DemoBadge with synthetic label', () => {
    render(<DemoBadge />)
    expect(screen.getByText('Demo data')).toBeInTheDocument()
  })

  it('shows backend/auth status badge and validates empty login submit', async () => {
    const user = userEvent.setup()
    renderWithRouter(<AuthPage />, '/auth/login')
    expect(screen.getByText(/Auth unconfigured|Backend session ready|Firebase Auth ready/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument()
  })

  it('supports pasting digits across OTP verification inputs', async () => {
    const user = userEvent.setup()
    renderWithRouter(<VerifyOtpPage />, '/auth/verify-otp?mode=email&digits=6')
    const first = screen.getByLabelText('Verification digit 1 of 6')
    await user.click(first)
    await user.paste('246810')
    expect(screen.getByLabelText('Verification digit 1 of 6')).toHaveValue('2')
    expect(screen.getByLabelText('Verification digit 6 of 6')).toHaveValue('0')
  })
})
