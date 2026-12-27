import { useEffect, useState } from 'react'
import { BrandLogo } from './BrandLogo'

interface SplashGreetingProps {
  userName?: string | null
  onDone: () => void
}

function getTimeGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good Morning'
  if (hour < 17) return 'Good Afternoon'
  return 'Good Evening'
}

export function SplashGreeting({ userName, onDone }: SplashGreetingProps) {
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), 1750)
    const doneTimer = window.setTimeout(() => onDone(), 2200)
    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(doneTimer)
    }
  }, [onDone])

  const dismiss = () => {
    setExiting(true)
    window.setTimeout(() => onDone(), 320)
  }

  const greeting = getTimeGreeting()

  return (
    <div
      role="status"
      aria-label="FieldFix AI Greeting"
      onClick={dismiss}
      className={`fixed inset-0 z-[9999] flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#0A090A] px-6 text-white transition-all duration-500 ${
        exiting ? 'pointer-events-none scale-105 opacity-0' : 'opacity-100'
      }`}
    >
      {/* Ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(255, 135, 46, 0.22), rgba(201, 82, 0, 0.08) 38%, transparent 70%)',
        }}
      />

      {/* Orbital rings + 3D Logo */}
      <div className="ff-splash-hero relative flex flex-col items-center text-center">
        <div className="relative mb-6 flex h-36 w-36 items-center justify-center">
          <div
            aria-hidden="true"
            className="ff-splash-spin absolute inset-0 rounded-full border border-dashed border-amber-400/45 shadow-[0_0_40px_rgba(255,135,46,0.22)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-3 rounded-full border border-amber-500/25 bg-amber-500/5 backdrop-blur-sm"
          />
          <div className="relative z-10 flex items-center justify-center">
            <BrandLogo size={82} showText={false} />
          </div>
        </div>

        <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-amber-300">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#ff872e]" />
          {greeting}
          {userName ? `, ${userName}` : ''}
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          Welcome to Field<span className="text-[#ff872e]">FIX</span> AI
        </h1>
        <p className="mt-2 max-w-md text-xs text-[#bdb6b3] sm:text-sm">
          4-Agent Autonomous Machinery Diagnostics &amp; Service Planning • v1.0.0 BETA
        </p>

        {/* Smooth loading sweep */}
        <div className="mt-6 h-1 w-56 overflow-hidden rounded-full bg-white/[0.08]">
          <div className="ff-splash-bar h-full rounded-full bg-gradient-to-r from-amber-300 via-[#ff872e] to-orange-500 shadow-[0_0_12px_rgba(255,135,46,0.8)]" />
        </div>
        <span className="mt-2.5 text-[10px] tracking-wide text-[#71717A]">
          Click anywhere to enter
        </span>
      </div>
    </div>
  )
}
