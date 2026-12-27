import { Clock, ExternalLink, Loader2, MapPin, Mic, MicOff, Navigation, Phone, Search, Store } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import type { ShopSearchResponse } from '../types/api'

interface LocalShopsPanelProps {
  shopsResult?: ShopSearchResponse
  defaultCity: string
  isSearching: boolean
  searchError: string | null
  onSearchByCity: (city: string) => void
  onSearchByGps: () => void
}

export function LocalShopsPanel({
  shopsResult,
  defaultCity,
  isSearching,
  searchError,
  onSearchByCity,
  onSearchByGps,
}: LocalShopsPanelProps) {
  const [cityInput, setCityInput] = useState(defaultCity)
  const cityRef = useRef(cityInput)
  cityRef.current = cityInput

  const voice = useVoiceInput({
    lang: 'en-US',
    onFinalTranscript: (spoken) => {
      const next = cityRef.current.trim() ? `${cityRef.current.trim()} ${spoken}` : spoken
      setCityInput(next)
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (voice.isListening) voice.stop()
    if (cityInput.trim()) {
      onSearchByCity(cityInput.trim())
    }
  }

  return (
    <div className="ff-panel-anim ff-glass-card mt-4 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Store className="h-4 w-4 text-amber-400" />
            Nearby Local Repair Shops &amp; Technicians
          </h3>
          <p className="mt-0.5 text-xs text-[#9CA3AF]">
            Find real repair shops near your city or GPS location based on this diagnosis.
          </p>
        </div>

        {shopsResult && (
          <a
            href={shopsResult.google_maps_search_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1C1C22] px-3 py-1.5 text-xs font-medium text-white transition hover:border-amber-500/50"
          >
            Open in Google Maps
            <ExternalLink className="h-3.5 w-3.5 text-amber-400" />
          </a>
        )}
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSubmit} className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex min-w-52 flex-1 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#111114] px-3 py-2 text-xs transition focus-within:border-amber-500/50">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <input
            type="text"
            value={cityInput}
            onChange={(e) => setCityInput(e.target.value)}
            placeholder="Enter your city or area (e.g. Pune, Austin, London)..."
            className="w-full bg-transparent text-white placeholder-[#9CA3AF] focus:outline-none"
          />
          <button
            type="button"
            onClick={voice.toggle}
            title={voice.isListening ? 'Stop voice search' : 'Speak city or area'}
            aria-label={voice.isListening ? 'Stop city voice search' : 'Voice search city'}
            className={`rounded-lg p-1 transition ${
              voice.isListening ? 'bg-rose-500/20 text-rose-300' : 'text-[#9CA3AF] hover:text-amber-300'
            }`}
          >
            {voice.isListening ? <MicOff className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={isSearching || !cityInput.trim()}
          className="ff-amber-btn inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50"
        >
          {isSearching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          Find Shops
        </button>

        <button
          type="button"
          disabled={isSearching}
          onClick={onSearchByGps}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1C1C22] px-3 py-2 text-xs font-medium text-white transition hover:border-amber-500/45 disabled:opacity-50"
        >
          <Navigation className="h-3.5 w-3.5 text-amber-400" />
          Use GPS
        </button>
      </form>

      {searchError && (
        <div className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
          {searchError}
        </div>
      )}

      {shopsResult && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span>
              Showing <strong className="text-white">{shopsResult.specialty_query}</strong> near{' '}
              <strong className="text-white">{shopsResult.location_label}</strong>
            </span>
            <span>Source: {shopsResult.source}</span>
          </div>

          {shopsResult.shops.length === 0 ? (
            <div className="rounded-xl border border-white/[0.08] bg-[#111114]/80 p-4 text-xs text-[#D1D5DB]">
              No matching work-related shops with a verified phone number and address were found in OpenStreetMap within 15 km.{' '}
              <a
                href={shopsResult.google_maps_search_url}
                target="_blank"
                rel="noreferrer"
                className="font-semibold text-amber-400 underline"
              >
                Search on Google Maps directly
              </a>
              .
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {shopsResult.shops.map((shop, idx) => (
                <div
                  key={`${shop.name}-${idx}`}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111114]/85 p-3.5 transition hover:border-amber-500/35"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-xs font-semibold text-white">{shop.name}</h4>
                      {shop.distance_km !== null && shop.distance_km !== undefined && (
                        <span className="shrink-0 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          {shop.distance_km} km
                        </span>
                      )}
                    </div>
                    <div className="mt-1 inline-block rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#D1D5DB]">
                      {shop.category}
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#9CA3AF]">{shop.address}</p>
                    {shop.opening_hours && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-[#9CA3AF]">
                        <Clock className="h-3 w-3 text-amber-400/80" /> {shop.opening_hours}
                      </p>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-2.5">
                    {shop.phone ? (
                      <a
                        href={`tel:${shop.phone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <Phone className="h-3 w-3" />
                        {shop.phone}
                      </a>
                    ) : (
                      <span className="text-[11px] text-[#9CA3AF]">Phone not listed</span>
                    )}

                    <a
                      href={shop.maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:underline"
                    >
                      Directions <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
