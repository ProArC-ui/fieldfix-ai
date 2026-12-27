import { Bot, Loader2, MessageCircle, Mic, MicOff, Send, Sparkles, X } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { askAppAssistant } from '../api/client'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { getSpeechLocale, type AppLanguage } from '../i18n/translations'

interface HelpMessage {
  id: string
  role: 'assistant' | 'user'
  text: string
  suggestions?: string[]
}

interface HelpChatbotProps {
  currentView: string
  language?: AppLanguage
}

export function HelpChatbot({ currentView, language = 'en' }: HelpChatbotProps) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<HelpMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hi! I am the FieldFix AI Guide. Ask me how to run specific phases, export PDF/Excel reports, use voice input, or find local repair shops.',
      suggestions: [
        'How do I select specific phases?',
        'How do I export to PDF or Excel?',
        'How do I find nearby repair shops?',
      ],
    },
  ])

  const inputRef = useRef(input)
  inputRef.current = input

  const voice = useVoiceInput({
    lang: getSpeechLocale(language),
    onFinalTranscript: (spoken) => {
      const next = inputRef.current.trim() ? `${inputRef.current.trim()} ${spoken}` : spoken
      setInput(next)
    },
  })

  const askQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim()
    if (!q || loading) return
    if (voice.isListening) voice.stop()

    const userMsg: HelpMessage = { id: `u-${Date.now()}`, role: 'user', text: q }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      const res = await askAppAssistant(q, currentView, language)
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          suggestions: res.suggestions,
        },
      ])
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: 'Step-by-step: 1) Choose your permitted phases, 2) Describe symptoms or attach a photo, 3) Export as Markdown, PDF, or Excel, and 4) Search nearby repair shops below the report.',
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void askQuestion(input)
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div className="ff-panel-anim ff-glass-card mb-3 flex h-[440px] w-[min(360px,92vw)] flex-col overflow-hidden rounded-3xl border border-amber-500/30 bg-[#141212]/95 shadow-[0_24px_60px_rgba(0,0,0,0.7)] backdrop-blur-xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#191616] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ff872e]/15 text-[#ff872e]">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">FieldFix Guide AI</div>
                <div className="text-[10px] text-[#9CA3AF]">Step-by-step help &amp; voice support</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI assistant"
              className="rounded-lg p-1 text-[#9CA3AF] transition hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((msg) => (
              <div key={msg.id} className={msg.role === 'user' ? 'flex justify-end' : 'space-y-2'}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#ff872e] font-medium text-[#160a02]'
                      : 'border border-white/[0.08] bg-[#1B1919] text-[#E5E7EB]'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.role === 'assistant' && msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {msg.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => void askQuestion(sug)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200 transition hover:bg-amber-500/20"
                      >
                        <Sparkles className="h-2.5 w-2.5" />
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#1B1919] px-3 py-2 text-xs text-[#9CA3AF]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff872e]" />
                Thinking…
              </div>
            )}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="border-t border-white/[0.08] bg-[#121010] p-2.5">
            {voice.isListening && (
              <div className="mb-1.5 flex items-center gap-1.5 text-[11px] text-amber-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                {voice.interimText || 'Listening… ask your question'}
              </div>
            )}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask how to use FieldFix AI..."
                className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#1A1818] px-3 py-2 text-xs text-white placeholder-[#71717A] focus:border-[#ff872e]/60 focus:outline-none"
              />
              <button
                type="button"
                onClick={voice.toggle}
                aria-label={voice.isListening ? 'Stop assistant voice input' : 'Voice input for assistant'}
                title={voice.isListening ? 'Stop voice' : 'Speak question'}
                className={`rounded-xl border p-2 transition ${
                  voice.isListening
                    ? 'border-rose-500/50 bg-rose-500/20 text-rose-300'
                    : 'border-white/[0.08] bg-[#1A1818] text-[#9CA3AF] hover:text-amber-300'
                }`}
              >
                {voice.isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              </button>
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send help question"
                className="ff-amber-btn rounded-xl bg-[#ff872e] p-2 text-[#160a02] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Toggle AI Help Assistant"
        className="ff-card-3d flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/50 bg-[#ff872e] text-[#160a02] shadow-[0_8px_28px_rgba(255,135,46,0.42)] transition hover:brightness-110"
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
      </button>
    </div>
  )
}
