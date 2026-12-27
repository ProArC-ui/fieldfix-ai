import { useEffect, useRef, useState } from 'react'

interface AmbientVideoBackgroundProps {
  opacityClass: string
  pauseMs?: number
}

export function AmbientVideoBackground({
  opacityClass,
  pauseMs = 3500,
}: AmbientVideoBackgroundProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const [fading, setFading] = useState(false)

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
    }
  }, [])

  const handleEnded = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
    }
    // Hold on the completed exploded view, then softly restart
    timerRef.current = window.setTimeout(() => {
      setFading(true)
      timerRef.current = window.setTimeout(() => {
        const video = videoRef.current
        if (video) {
          video.currentTime = 0
          void video.play().catch(() => {})
        }
        setFading(false)
      }, 350)
    }, pauseMs)
  }

  return (
    <video
      ref={videoRef}
      src="/bg-3d.mp4"
      autoPlay
      muted
      playsInline
      onEnded={handleEnded}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 h-full w-full object-cover transition-opacity duration-500 ${
        fading ? 'opacity-5' : opacityClass
      }`}
    />
  )
}
