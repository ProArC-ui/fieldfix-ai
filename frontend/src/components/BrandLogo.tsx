interface BrandLogoProps {
  size?: number
  showSubtitle?: boolean
  showText?: boolean
  subtitle?: string
}

export function BrandLogo({
  size = 44,
  showSubtitle = true,
  showText = true,
  subtitle = '4-Agent Repair Assistant',
}: BrandLogoProps) {
  return (
    <div className="group flex items-center gap-3">
      <div
        className="relative flex shrink-0 items-center justify-center transition-transform duration-300 group-hover:scale-105"
        style={{
          width: size,
          height: size,
          transform: 'perspective(600px) rotateY(-8deg) rotateX(4deg)',
          filter: 'drop-shadow(0 8px 16px rgba(245, 158, 11, 0.25)) drop-shadow(0 3px 6px rgba(0,0,0,0.65))',
        }}
      >
        <svg
          viewBox="0 0 128 128"
          width={size}
          height={size}
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="brandGold" cx="50%" cy="45%" r="55%">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="65%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>
            <linearGradient id="brandMetal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F3F4F6" />
              <stop offset="55%" stopColor="#9CA3AF" />
              <stop offset="100%" stopColor="#4B5563" />
            </linearGradient>
            <linearGradient id="brandSwoosh" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#78716C" />
              <stop offset="50%" stopColor="#D6D3D1" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          {/* 3D extruded gear shadow */}
          <g transform="translate(4,5)">
            <path
              d="M64 14l5 10a40 40 0 0 1 11 4l9-6 7 7-5 10a40 40 0 0 1 6 10l11 2 2 10-10 5a40 40 0 0 1-1 11l8 7-5 9-11-3a40 40 0 0 1-8 8l2 11-9 4-8-8a40 40 0 0 1-12 0l-8 8-9-4 2-11a40 40 0 0 1-8-8l-11 3-5-9 8-7a40 40 0 0 1-1-11l-10-5 2-10 11-2a40 40 0 0 1 6-10l-5-10 7-7 9 6a40 40 0 0 1 11-4l5-10h10z"
              fill="#09090B"
            />
          </g>
          {/* Gear body */}
          <path
            d="M64 14l5 10a40 40 0 0 1 11 4l9-6 7 7-5 10a40 40 0 0 1 6 10l11 2 2 10-10 5a40 40 0 0 1-1 11l8 7-5 9-11-3a40 40 0 0 1-8 8l2 11-9 4-8-8a40 40 0 0 1-12 0l-8 8-9-4 2-11a40 40 0 0 1-8-8l-11 3-5-9 8-7a40 40 0 0 1-1-11l-10-5 2-10 11-2a40 40 0 0 1 6-10l-5-10 7-7 9 6a40 40 0 0 1 11-4l5-10h10z"
            fill="#2A2A30"
            stroke="#52525B"
            strokeWidth="1.5"
          />
          <circle cx="64" cy="64" r="32" fill="#E3C298" />
          <circle cx="64" cy="64" r="27" fill="#F3F4F6" />
          <circle cx="64" cy="64" r="20" fill="url(#brandGold)" />
          {/* Wrench */}
          <path
            d="M46 42c-3 2-5 6-4 10 1 3 3 5 6 6v27a4 4 0 0 0 8 0V58c3-1 5-3 6-6 1-4-1-8-4-10l-3 7-6 1-3-8z"
            fill="url(#brandMetal)"
            stroke="#1F2937"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {/* Screwdriver */}
          <rect x="71" y="42" width="4" height="24" rx="1.5" fill="url(#brandMetal)" stroke="#1F2937" strokeWidth="1.2" />
          <rect x="68" y="65" width="10" height="21" rx="4" fill="#27272A" stroke="#111114" strokeWidth="1.5" />
          <line x1="71" y1="68" x2="71" y2="83" stroke="#71717A" strokeWidth="1.4" strokeLinecap="round" />
          <line x1="75" y1="68" x2="75" y2="83" stroke="#71717A" strokeWidth="1.4" strokeLinecap="round" />
          {/* 3D Orbital Swoosh */}
          <path
            d="M23 76c14 25 56 32 82 9 12-11 16-27 8-42 4 14-2 27-14 36-22 17-57 12-76-3z"
            fill="url(#brandSwoosh)"
          />
        </svg>
      </div>
      {showText && (
        <div className="min-w-0">
          <div className="text-xl font-bold tracking-tight text-white">
            FieldFIX <span className="text-[#ff872e]">AI</span>
          </div>
          {showSubtitle && <small className="block truncate text-xs text-[#bdb6b3]">{subtitle}</small>}
        </div>
      )}
    </div>
  )
}
