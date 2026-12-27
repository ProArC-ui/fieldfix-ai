import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChatComposer } from '../components/ChatComposer'
import { FeedbackAndNotifications } from '../components/FeedbackAndNotifications'
import { HelpChatbot } from '../components/HelpChatbot'
import { LoginPage } from '../components/LoginPage'
import { ResultsView } from '../components/ResultsView'
import { getSpeechLocale, LANGUAGE_OPTIONS, TRANSLATIONS } from '../i18n/translations'
import type { RepairResponse } from '../types/api'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const SAMPLE_RESULT: RepairResponse = {
  machine_type: 'Water Pump',
  symptoms: 'Heavy vibration and rattling',
  diagnosis: '### Diagnosis\nCavitation detected.',
  research: '### Research\nLock out power before inspection.',
  parts: '### Parts\nMechanical seal kit.',
  service: '### Service\nBleed suction line and verify flow.',
  trace: [],
  markdown_report: '# FieldFix Report\nCavitation detected.',
  model: 'gemini-3.5-flash-lite',
  duration_seconds: 1.4,
  executed_phases: ['diagnosis', 'research', 'parts', 'service'],
}

describe('LoginPage', () => {
  it('renders BETA v1.0.0 badge, Sign In, and Forgot Password flow', () => {
    const onLogin = vi.fn()
    render(<LoginPage onLogin={onLogin} />)

    expect(screen.getByText('BETA')).toBeInTheDocument()
    expect(screen.getByText('v1.0.0')).toBeInTheDocument()

    fireEvent.click(screen.getByText('Forgot Password?'))
    expect(screen.getByText('Forgot your password?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Send Reset Code/i })).toBeInTheDocument()
  })

  it('supports Guest login', () => {
    const onLogin = vi.fn()
    render(<LoginPage onLogin={onLogin} />)

    fireEvent.click(screen.getByRole('button', { name: /Continue as Guest/i }))
    expect(onLogin).toHaveBeenCalledTimes(1)
  })
})

describe('ResultsView exports & phase permissions', () => {
  it('renders Markdown, PDF, and Excel export buttons and enforces locked phases', () => {
    render(<ResultsView result={SAMPLE_RESULT} allowedPhases={['diagnosis']} />)

    expect(screen.getByRole('button', { name: /Download \.MD/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Export PDF/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Export Excel/i })).toBeInTheDocument()

    expect(screen.getByRole('button', { name: /1\. Diagnosis/i })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: /2\. Research & Safety/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /3\. Spare Parts/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /4\. Service Plan/i })).toBeDisabled()
  })
})

describe('ChatComposer phase selector & voice input', () => {
  it('allows toggling permitted phases and locks restricted phases', () => {
    const onTogglePhase = vi.fn()
    render(
      <ChatComposer
        chatting={false}
        machineType="Water Pump"
        symptoms=""
        city=""
        imagePreviewUrl={null}
        isRunning={false}
        isLocating={false}
        error={null}
        allowedPhases={['diagnosis', 'research']}
        selectedPhases={['diagnosis']}
        onTogglePhase={onTogglePhase}
        onMachineChange={vi.fn()}
        onSymptomsChange={vi.fn()}
        onCityChange={vi.fn()}
        onImageSelected={vi.fn()}
        onClearImage={vi.fn()}
        onUseGps={vi.fn()}
        onSubmit={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Open phase selector/i }))
    fireEvent.click(screen.getByRole('button', { name: /2\. Research & Safety/i }))
    expect(onTogglePhase).toHaveBeenCalledWith('research')
    expect(screen.getByRole('button', { name: /3\. Spare Parts/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Voice input/i })).toBeInTheDocument()
  })
})

describe('HelpChatbot & FeedbackAndNotifications', () => {
  it('opens bottom-right AI Help Assistant with voice input', () => {
    render(<HelpChatbot currentView="home" />)
    fireEvent.click(screen.getByRole('button', { name: /Toggle AI Help Assistant/i }))
    expect(screen.getByText('FieldFix Guide AI')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voice input for assistant/i })).toBeInTheDocument()
  })

  it('opens Feedback modal targeting ratnadipchavan06@gmail.com', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    )
    render(<FeedbackAndNotifications userName="Tester" userEmail="tester@fieldfix.ai" />)
    fireEvent.click(screen.getByRole('button', { name: /Send Feedback/i }))
    expect(screen.getByText('ratnadipchavan06@gmail.com')).toBeInTheDocument()
  })
})

describe('Multi-language translations', () => {
  it('supports English, Hindi, Marathi, Tamil, and Telugu with speech locales', () => {
    const codes = LANGUAGE_OPTIONS.map((l) => l.code)
    expect(codes).toEqual(['en', 'hi', 'mr', 'ta', 'te'])
    for (const code of codes) {
      expect(TRANSLATIONS[code].heroHighlight.length).toBeGreaterThan(0)
      expect(getSpeechLocale(code)).toMatch(/^[a-z]{2}-[A-Z]{2}$/)
    }
  })
})
