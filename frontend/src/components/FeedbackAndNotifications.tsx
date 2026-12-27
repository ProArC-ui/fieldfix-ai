import { Bell, Check, CheckCheck, Copy, ExternalLink, MessageSquarePlus, Send, Star, X } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  submitFeedback,
} from '../api/client'
import { TRANSLATIONS, type AppLanguage } from '../i18n/translations'
import type { FeedbackResponse, NotificationItem } from '../types/api'

interface FeedbackAndNotificationsProps {
  userName?: string
  userEmail?: string
  language?: AppLanguage
}

export function FeedbackAndNotifications({
  userName = '',
  userEmail = '',
  language = 'en',
}: FeedbackAndNotificationsProps) {
  const t = TRANSLATIONS[language]
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [notifOpen, setNotifOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  const [category, setCategory] = useState('feature')
  const [rating, setRating] = useState(5)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<FeedbackResponse | null>(null)
  const [copied, setCopied] = useState(false)
  const bellRef = useRef<HTMLButtonElement | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number }>({ top: 64, right: 16 })

  const unreadCount = notifications.filter((n) => !n.read).length

  const loadNotifications = async () => {
    try {
      const items = await fetchNotifications()
      setNotifications(items)
    } catch {
      // Ignore offline errors silently
    }
  }

  useEffect(() => {
    void loadNotifications()
  }, [])

  const openNotifications = () => {
    if (bellRef.current) {
      const rect = bellRef.current.getBoundingClientRect()
      setPopoverPos({
        top: Math.round(rect.bottom + 10),
        right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      })
    }
    setNotifOpen((prev) => !prev)
    setFeedbackOpen(false)
    void loadNotifications()
  }

  const handleMarkRead = async (id: string) => {
    try {
      const updated = await markNotificationRead(id)
      setNotifications((prev) => prev.map((n) => (n.id === id ? updated : n)))
    } catch {
      // Ignore
    }
  }

  const handleMarkAllRead = async () => {
    try {
      const updated = await markAllNotificationsRead()
      setNotifications(updated)
    } catch {
      // Ignore
    }
  }

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setFeedbackError(null)
    if (message.trim().length < 3) {
      setFeedbackError('Please enter at least 3 characters of feedback.')
      return
    }
    setSubmitting(true)
    try {
      const res = await submitFeedback({
        name: userName || 'Field Operator',
        email: userEmail || '',
        category,
        rating,
        message: message.trim(),
      })
      setSubmitted(res)
      setMessage('')
      void loadNotifications()
    } catch {
      setFeedbackError('Could not submit feedback to the server. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex items-center gap-2">
      {/* Feedback Button */}
      <button
        type="button"
        onClick={() => {
          setFeedbackOpen(true)
          setNotifOpen(false)
          setSubmitted(null)
          setFeedbackError(null)
        }}
        title="Send Feedback"
        aria-label="Send Feedback"
        className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-[#d8d4d2] transition hover:border-amber-500/45 hover:text-white"
      >
        <MessageSquarePlus className="h-3.5 w-3.5 text-[#ff872e]" />
        <span className="hidden sm:inline">{t.feedback}</span>
      </button>

      {/* Notification Bell */}
      <button
        ref={bellRef}
        type="button"
        onClick={openNotifications}
        title="Notifications"
        aria-label="Notifications"
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.12] bg-[#16161A] text-[#d8d4d2] transition hover:border-amber-500/45 hover:text-white"
      >
        <Bell className="h-4 w-4 text-[#ff872e]" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#ff872e] px-1 text-[10px] font-bold text-[#160a02]">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Popover via Portal so it never gets trapped behind <main> */}
      {notifOpen &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[9990]"
              onClick={() => setNotifOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Notifications panel"
              style={{ top: `${popoverPos.top}px`, right: `${popoverPos.right}px` }}
              className="ff-panel-anim fixed z-[9991] w-80 rounded-2xl border border-white/[0.15] bg-[#151313] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
            >
              <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-2">
                <span className="text-xs font-semibold text-white">Notifications</span>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#ff872e] hover:underline"
                    >
                      <CheckCheck className="h-3 w-3" />
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="rounded-lg p-1 text-[#9CA3AF] hover:bg-white/[0.08] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {notifications.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#9CA3AF]">No notifications yet.</p>
                ) : (
                  notifications.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => void handleMarkRead(item.id)}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${
                        item.read
                          ? 'border-white/[0.06] bg-white/[0.03] text-[#9CA3AF]'
                          : 'border-amber-500/35 bg-amber-500/10 text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                        <span>{item.title}</span>
                        {!item.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[#ff872e]" />}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#bdb6b3]">{item.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          </>,
          document.body,
        )}

      {/* Feedback Modal via Portal so it always overlays cleanly on top of everything */}
      {feedbackOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Send Feedback modal"
            className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setFeedbackOpen(false)
            }}
          >
            <div className="ff-panel-anim w-full max-w-md rounded-3xl border border-white/[0.14] bg-[#151313] p-6 shadow-[0_28px_70px_rgba(0,0,0,0.9)]">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Send Feedback</h2>
                  <p className="text-xs text-[#9CA3AF]">
                    Sent directly to <span className="text-[#ff872e]">ratnadipchavan06@gmail.com</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(false)}
                  aria-label="Close feedback modal"
                  className="rounded-lg p-1.5 text-[#9CA3AF] hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {submitted ? (
                <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-950/35 p-4 text-xs text-emerald-200">
                  <p className="font-semibold text-white">Thank you for your feedback!</p>
                  <p>
                    {submitted.email_dispatched
                      ? `Your feedback was emailed to ${submitted.recipient}.`
                      : `Your feedback was logged (ID: ${submitted.id}) for ${submitted.recipient}.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!submitted.email_dispatched && (
                      <>
                        <a
                          href={submitted.mailto_url}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#ff872e] px-3 py-1.5 text-xs font-semibold text-[#160a02] hover:brightness-110"
                        >
                          Send via Email App <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              `To: ${submitted.recipient}\nCategory: ${submitted.category}\nRating: ${submitted.rating}/5\n\n${submitted.message}`,
                            )
                            setCopied(true)
                            setTimeout(() => setCopied(false), 2000)
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1]"
                        >
                          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? 'Copied' : 'Copy'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setFeedbackOpen(false)}
                      className="ml-auto rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.1]"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">Category</label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full rounded-xl border border-white/[0.1] bg-[#0c0a0a] px-3 py-2 text-xs text-white focus:border-[#ff872e]/70 focus:outline-none"
                    >
                      <option value="feature">Feature Request</option>
                      <option value="bug">Bug Report</option>
                      <option value="ui">UI / UX Feedback</option>
                      <option value="general">General Feedback</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">Rating</label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRating(star)}
                          aria-label={`Rate ${star} stars`}
                          className="rounded-lg p-1 transition hover:bg-white/[0.06]"
                        >
                          <Star
                            className={`h-5 w-5 ${
                              star <= rating ? 'fill-[#ff872e] text-[#ff872e]' : 'text-[#52525B]'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#d8d4d2]">Message</label>
                    <textarea
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share suggestions, issues, or ideas..."
                      className="w-full resize-none rounded-xl border border-white/[0.1] bg-[#0c0a0a] p-3 text-xs text-white placeholder-[#71717A] focus:border-[#ff872e]/70 focus:outline-none"
                    />
                  </div>

                  {feedbackError && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                      {feedbackError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="ff-amber-btn flex w-full items-center justify-center gap-2 rounded-xl bg-[#ff872e] px-4 py-2.5 text-xs font-semibold text-[#160a02] disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {submitting ? 'Sending…' : 'Submit Feedback'}
                  </button>
                </form>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
