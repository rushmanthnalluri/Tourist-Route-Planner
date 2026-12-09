import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { MapPin, Star, Clock, IndianRupee, Search, Zap, Plus, X, SlidersHorizontal } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { BRAND_NAME, BRAND_TAGLINE } from '../utils/brand'
import { nearestAttractionId } from '../utils/geo'

// Map backend failure reasons / caught errors to traveler-friendly text.
function mapFriendlyError(raw) {
  const msg = String(raw || '').toLowerCase()
  if (msg.includes('budget') || msg.includes('cost')) return 'This plan exceeds your budget. Try raising the budget or removing some places.'
  if (msg.includes('schedule') || msg.includes('slot') || msg.includes('constraint') || msg.includes('time') || msg.includes('ac-3')) return "We couldn't create a schedule that fits your selected time and places. Try fewer places or increase your trip time."
  return 'Something went wrong talking to the planner. Please try again.'
}

const TRIP_SLOT_LABELS = [
  { key: 'morning',   label: '🌅 Morning',   cls: 'bg-amber-50 border-amber-200 text-amber-700' },
  { key: 'afternoon', label: '☀️ Afternoon', cls: 'bg-orange-50 border-orange-200 text-orange-700' },
  { key: 'evening',   label: '🌇 Evening',   cls: 'bg-indigo-50 border-indigo-200 text-indigo-700' },
]

const CATEGORY_COLORS = {
  historical:    'bg-amber-100 text-amber-700',
  nature:        'bg-green-100 text-green-700',
  religious:     'bg-purple-100 text-purple-700',
  museum:        'bg-blue-100 text-blue-700',
  entertainment: 'bg-pink-100 text-pink-700',
  cultural:      'bg-teal-100 text-teal-700',
  shopping:      'bg-rose-100 text-rose-700',
  beach:         'bg-sky-100 text-sky-700',
  adventure:     'bg-lime-100 text-lime-700',
  modern:        'bg-gray-100 text-gray-600',
}

const INTEREST_CATEGORIES = Object.keys(CATEGORY_COLORS)

const MAX_GOALS = 6
const MINUTES_PER_DAY = 480
const MAX_TRIP_CITIES = 5

const TIME_OPTIONS = [
  { key: '1',      label: '1 Day',  minutes: MINUTES_PER_DAY },
  { key: '2',      label: '2 Days', minutes: 2 * MINUTES_PER_DAY },
  { key: '3',      label: '3 Days', minutes: 3 * MINUTES_PER_DAY },
  { key: 'custom', label: 'Custom' },
]

const BUDGET_OPTIONS = [
  { key: 'budget',   label: 'Budget ₹1500',    amount: 1500 },
  { key: 'moderate', label: 'Moderate ₹4000',  amount: 4000 },
  { key: 'premium',  label: 'Premium ₹10000',  amount: 10000 },
  { key: 'custom',   label: 'Custom ₹' },
]

export default function HomePage() {
  const { attractions, startId, setStartId, goalIds, setGoalIds, toggleGoal,
          addCustomPlace, removeCustomPlace, mapPickActive, startMapPick, cancelMapPick, setStatus,
          cities, states, selectedCity, setSelectedCity, tripPlan, setTripPlan } = useApp()
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('all')
  const [showAdd, setShowAdd] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customLat, setCustomLat] = useState('')
  const [customLng, setCustomLng] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [localCity, setLocalCity] = useState('hyderabad')
  const [stateChoice, setStateChoice] = useState('')
  const [interests, setInterests] = useState([])
  const [timeChoice, setTimeChoice] = useState('1')
  const [customHours, setCustomHours] = useState('')
  const [budgetChoice, setBudgetChoice] = useState('moderate')
  const [customBudget, setCustomBudget] = useState('')
  const [tripCities, setTripCities] = useState([])
  const [showAddCity, setShowAddCity] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [tripResult, setTripResult] = useState(null)
  const navigate = useNavigate()

  // Local mirror of the context trip plan — guarantees this page re-renders
  // when a plan arrives, and is cleared when the context copy is (city change).
  useEffect(() => { setTripResult(null) }, [selectedCity])
  const activeTripPlan = tripPlan || tripResult

  function submitCustom(e) {
    e.preventDefault()
    const name = customName.trim()
    if (!name) { setStatus('Enter a name for the custom place'); return }
    const lat = parseFloat(customLat)
    const lng = parseFloat(customLng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { setStatus('Enter valid latitude & longitude, or pick on the map'); return }
    addCustomPlace({ name, lat, lng })
    setCustomName(''); setCustomLat(''); setCustomLng('')
    setShowAdd(false); cancelMapPick()
    setSearch(name)
    setStatus(`Added "${name}" — set as Start or Goal below`)
  }

  function onMapPickClick() {
    startMapPick(({ lat, lng }) => {
      setCustomLat(lat.toFixed(5))
      setCustomLng(lng.toFixed(5))
      setShowAdd(true)
      setStatus('Location set — enter a name and save')
    })
  }

  // City/state selectors — `cities`/`states` arrive via context once the
  // provider finishes loading them, so every consumer below has a fallback.
  const cityList = Array.isArray(cities) ? cities : []
  const effectiveCity = selectedCity || localCity
  const currentCity = useMemo(() => cityList.find(c => c.key === effectiveCity), [cityList, effectiveCity])

  const stateOptions = useMemo(() => {
    if (Array.isArray(states) && states.length) return states
    return [...new Set(cityList.map(c => c.state).filter(Boolean))]
  }, [states, cityList])

  const effectiveState = stateChoice || currentCity?.state || ''

  const cityOptions = useMemo(() => {
    const opts = effectiveState ? cityList.filter(c => c.state === effectiveState) : cityList
    if (currentCity && !opts.some(c => c.key === currentCity.key)) return [currentCity, ...opts]
    return opts
  }, [cityList, effectiveState, currentCity])

  function onStateChange(e) {
    const s = e.target.value
    setStateChoice(s)
    const first = cityList.find(c => c.state === s)
    if (first && first.key !== effectiveCity) {
      setLocalCity(first.key)
      setTripCities(prev => prev.filter(k => k !== first.key))
      if (typeof setSelectedCity === 'function') setSelectedCity(first.key)
    }
  }

  function onCityChange(e) {
    const key = e.target.value
    setLocalCity(key)
    setTripCities(prev => prev.filter(k => k !== key))
    if (typeof setSelectedCity === 'function') setSelectedCity(key)
  }

  // Ordered multi-city list — the selected city is always the start city.
  const orderedCities = useMemo(() => {
    const seen = new Set()
    return [effectiveCity, ...tripCities].filter(k => {
      if (!k || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }, [effectiveCity, tripCities])

  function addTripCity(key) {
    setShowAddCity(false)
    if (!key || orderedCities.includes(key) || orderedCities.length >= MAX_TRIP_CITIES) return
    setTripCities(prev => [...prev, key])
  }

  function removeTripCity(key) {
    if (key !== effectiveCity) {
      setTripCities(prev => prev.filter(k => k !== key))
      return
    }
    // Removing the start chip promotes the next chip to start city.
    const rest = tripCities.filter(k => k !== effectiveCity)
    const next = rest[0]
    if (next) {
      setLocalCity(next)
      if (typeof setSelectedCity === 'function') setSelectedCity(next)
      setTripCities(rest.slice(1))
    }
  }

  function toggleInterest(c) {
    setInterests(prev => (prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]))
  }

  const maxTimeMin = useMemo(() => {
    if (timeChoice === 'custom') return Math.max(0, Number(customHours) || 0) * 60
    return TIME_OPTIONS.find(o => o.key === timeChoice)?.minutes ?? MINUTES_PER_DAY
  }, [timeChoice, customHours])

  const budgetInr = useMemo(() => {
    if (budgetChoice === 'custom') return Math.max(0, Number(customBudget) || 0)
    return BUDGET_OPTIONS.find(o => o.key === budgetChoice)?.amount ?? 4000
  }, [budgetChoice, customBudget])

  function applyGoalIds(ids) {
    if (typeof setGoalIds === 'function') { setGoalIds(ids); return }
    goalIds.forEach(id => { if (!ids.includes(id)) toggleGoal(id) })
    ids.forEach(id => { if (!goalIds.includes(id)) toggleGoal(id) })
  }

  async function planMyTrip() {
    // Multi-city: hand off to the trip planner and show the result in place.
    if (orderedCities.length >= 2) {
      const totalDays = timeChoice === 'custom'
        ? Math.max(1, Math.round(maxTimeMin / MINUTES_PER_DAY))
        : (Number(timeChoice) || 1)
      setPlanning(true)
      setStatus('Planning your multi-city trip…')
      try {
        const data = await api.planTrip({
          cities: orderedCities,
          days_per_city: Math.max(1, Math.round(totalDays / orderedCities.length)),
          budget_inr: budgetInr,
          interests: interests.length ? interests : null,
          max_time_min: maxTimeMin,
          start_city: orderedCities[0],
        })
        if (typeof setTripPlan === 'function') setTripPlan(data)
        setTripResult(data)
        setStatus(data?.success
          ? `Trip ready — ${(data.city_names || []).join(' → ') || `${orderedCities.length} cities`}`
          : mapFriendlyError(data?.failure_reason))
      } catch (e) {
        setStatus(mapFriendlyError(e?.message))
      }
      setPlanning(false)
      return
    }
    const pool = attractions.filter(a => !a.isCustom)
    const matched = interests.length ? pool.filter(a => interests.includes(a.category)) : []
    const ranked = [...(matched.length ? matched : pool)]
      .sort((x, y) => (y.rating || 0) - (x.rating || 0))
      .slice(0, MAX_GOALS + 1)
    if (!ranked.length) { setStatus('No attractions loaded yet — pick a city first'); return }
    const nearestId = currentCity
      ? nearestAttractionId(currentCity.center_lat, currentCity.center_lng, ranked)
      : null
    const startAttr = ranked.find(a => a.id === nearestId) || ranked[0]
    const goals = ranked.filter(a => a.id !== startAttr.id).slice(0, MAX_GOALS)
    setStartId(startAttr.id)
    applyGoalIds(goals.map(a => a.id))
    setStatus(`Trip planned — ${goals.length} stop${goals.length === 1 ? '' : 's'} from ${startAttr.name}. Run the pipeline to build your itinerary.`)
    navigate('/co6', { state: { max_time_min: maxTimeMin, budget_inr: budgetInr } })
  }

  const categories = useMemo(() => ['all', ...new Set(attractions.map(a => a.category))], [attractions])
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return attractions.filter(a =>
      (catFilter === 'all' || a.category === catFilter) &&
      (!q || a.name.toLowerCase().includes(q))
    )
  }, [attractions, search, catFilter])

  const startAttr = useMemo(() => attractions.find(a => a.id === startId), [attractions, startId])
  const goalNames = useMemo(() => goalIds.map(id => attractions.find(a => a.id === id)?.name).filter(Boolean), [goalIds, attractions])

  return (
    <div className="flex flex-col flex-1 h-full">
      <div className="shrink-0 bg-white border-b border-gray-200 px-4 py-4">
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900">{BRAND_NAME}</h1>
            <p className="text-gray-500 mt-1 text-xs md:text-sm max-w-xl">
              {BRAND_TAGLINE} — AI-powered itinerary planning across India.
            </p>
          </div>

          <div className="card p-4 flex flex-col gap-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Guided Setup</p>

            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5 mb-2">
                <MapPin size={14} className="text-primary-600 shrink-0" /> 1. Where are you travelling?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Select state"
                  className="inp text-sm"
                  value={effectiveState}
                  onChange={onStateChange}
                  disabled={!stateOptions.length}
                >
                  {stateOptions.length
                    ? stateOptions.map(s => <option key={s} value={s}>{s}</option>)
                    : <option value="">Loading states…</option>}
                </select>
                <select
                  aria-label="Select city"
                  className="inp text-sm"
                  value={effectiveCity}
                  onChange={onCityChange}
                  disabled={!cityList.length}
                >
                  {cityOptions.length
                    ? cityOptions.map(c => (
                        <option key={c.key} value={c.key}>
                          {c.name}{c.attraction_count != null ? ` (${c.attraction_count})` : ''}
                        </option>
                      ))
                    : <option value="hyderabad">Hyderabad</option>}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1 mt-2">
                {orderedCities.length > 1 && orderedCities.map((key, i) => {
                  const c = cityList.find(x => x.key === key)
                  const label = c?.name || key
                  return (
                    <span key={key} className="pill-tab pill-active inline-flex items-center gap-1">
                      {label}{i === 0 ? ' · Start' : ''}
                      <button
                        type="button"
                        aria-label={`Remove ${label}`}
                        onClick={() => removeTripCity(key)}
                        className="rounded-full hover:text-red-500"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  )
                })}
                {orderedCities.length < MAX_TRIP_CITIES && (
                  showAddCity ? (
                    <select
                      aria-label="Add city"
                      className="inp text-xs max-w-[180px]"
                      value=""
                      onChange={e => addTripCity(e.target.value)}
                    >
                      <option value="" disabled>Choose a city…</option>
                      {cityList.filter(c => !orderedCities.includes(c.key)).map(c => (
                        <option key={c.key} value={c.key}>
                          {c.name}{c.state ? ` (${c.state})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddCity(true)}
                      disabled={!cityList.length}
                      className="flex items-center gap-1 text-xs font-medium text-primary-600 hover:bg-primary-50 px-2 py-1.5 rounded-lg disabled:opacity-50"
                    >
                      <Plus size={13} /> Add another city
                    </button>
                  )
                )}
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5 mb-2">
                <Star size={14} className="text-primary-600 shrink-0" /> 2. What are you interested in?
              </p>
              <div className="flex flex-wrap gap-1">
                {INTEREST_CATEGORIES.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => toggleInterest(c)}
                    className={`pill-tab ${interests.includes(c) ? 'pill-active' : 'pill-inactive'}`}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-1.5">Pick one or more — or skip for top-rated picks.</p>
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5 mb-2">
                <Clock size={14} className="text-primary-600 shrink-0" /> 3. How much time do you have?
              </p>
              <div className="flex flex-wrap gap-1">
                {TIME_OPTIONS.map(o => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => setTimeChoice(o.key)}
                    className={`pill-tab ${timeChoice === o.key ? 'pill-active' : 'pill-inactive'}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {timeChoice === 'custom' && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    aria-label="Custom hours"
                    type="number"
                    min={1}
                    max={72}
                    className="inp text-sm max-w-[140px]"
                    placeholder="Hours"
                    value={customHours}
                    onChange={e => setCustomHours(e.target.value)}
                  />
                  <span className="text-xs text-gray-400">hours</span>
                </div>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-gray-800 flex items-center gap-1.5 mb-2">
                <IndianRupee size={14} className="text-primary-600 shrink-0" /> 4. What's your budget?
              </p>
              <div className="flex flex-wrap gap-1">
                {BUDGET_OPTIONS.map(o => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => setBudgetChoice(o.key)}
                    className={`pill-tab ${budgetChoice === o.key ? 'pill-active' : 'pill-inactive'}`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {budgetChoice === 'custom' && (
                <div className="flex items-center gap-2 mt-2">
                  <input
                    aria-label="Custom budget in INR"
                    type="number"
                    min={0}
                    className="inp text-sm max-w-[140px]"
                    placeholder="₹ amount"
                    value={customBudget}
                    onChange={e => setCustomBudget(e.target.value)}
                  />
                  <span className="text-xs text-gray-400">INR</span>
                </div>
              )}
            </div>

            <button
              onClick={planMyTrip}
              disabled={planning || !attractions.some(a => !a.isCustom)}
              className="btn-primary w-full disabled:opacity-50 disabled:cursor-not-allowed touch-target"
            >
              <Zap size={15} /> {planning ? 'Planning…' : 'Plan My Trip'}
            </button>
          </div>

          {tripPlan && (
            <div className="card p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Your Trip</p>
                <button
                  type="button"
                  aria-label="Clear trip plan"
                  onClick={() => typeof setTripPlan === 'function' && setTripPlan(null)}
                  className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg"
                >
                  <X size={14} />
                </button>
              </div>

              {tripPlan.success ? (
                <>
                  <div className="flex flex-col gap-2">
                    {(Array.isArray(tripPlan.days) ? tripPlan.days : []).map((d, i, arr) => {
                      const prev = arr[i - 1]
                      const leg = prev && prev.city !== d.city && Array.isArray(tripPlan.legs)
                        ? tripPlan.legs.find(l => l.from_city === prev.city && l.to_city === d.city)
                        : null
                      return (
                        <React.Fragment key={d.day ?? i}>
                          {leg && (
                            <p className="text-[11px] font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                              {leg.from_name} → {leg.to_name} · {leg.distance_km} km · {leg.mode} · ~{Math.round((leg.duration_min || 0) / 60)}h · ~₹{leg.est_cost_inr} est.
                            </p>
                          )}
                          <div className="border border-gray-200 rounded-lg p-3 flex flex-col gap-1.5">
                            <p className="text-sm font-semibold text-gray-900">Day {d.day} — {d.city_name}</p>
                            {d.note && <p className="text-[11px] text-gray-400">{d.note}</p>}
                            {TRIP_SLOT_LABELS.map(s => {
                              const items = d.schedule?.[s.key]
                              if (!Array.isArray(items) || !items.length) return null
                              return (
                                <div key={s.key} className={`rounded-lg border px-2.5 py-1.5 text-xs ${s.cls}`}>
                                  <p className="font-semibold mb-0.5">{s.label}</p>
                                  <p>{items.map(it => it?.name).filter(Boolean).join(' · ')}</p>
                                </div>
                              )
                            })}
                            {!d.schedule && !d.note && (
                              <p className="text-[11px] text-gray-400">Travel / free day</p>
                            )}
                          </div>
                        </React.Fragment>
                      )
                    })}
                  </div>
                  <p className="text-xs font-semibold text-gray-700">
                    Total: ~₹{tripPlan.total_est_cost_inr} est. · {tripPlan.total_distance_km} km
                  </p>
                  {tripPlan.explanation && (
                    <p className="text-[11px] text-gray-500 leading-relaxed">{tripPlan.explanation}</p>
                  )}
                </>
              ) : (
                <div className="bg-amber-50 border border-amber-200 text-amber-700 rounded-lg p-3 text-xs font-medium">
                  {mapFriendlyError(tripPlan.failure_reason)}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex-1 bg-gray-50 rounded-xl border border-gray-200 p-3 flex flex-col gap-1.5">
              <div className="flex justify-between items-center text-xs md:text-sm">
                <span className="font-medium text-gray-500">Start:</span>
                <span className="font-semibold text-gray-900 truncate">{startAttr?.name || 'Not selected'}</span>
              </div>
              <div className="flex justify-between items-start text-xs md:text-sm">
                <span className="font-medium text-gray-500">Goals ({goalIds.length}):</span>
                <span className="font-semibold text-gray-900 text-right leading-tight">
                  {goalNames.length > 0 ? goalNames.join(', ') : 'None selected'}
                </span>
              </div>
            </div>
            <button
              onClick={() => navigate('/co6')}
              disabled={goalIds.length === 0}
              className="btn-primary w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed touch-target"
            >
              <Zap size={15} /> Run Full Pipeline
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col flex-1 min-h-0">
        <div className="shrink-0 bg-white border-b border-gray-100 px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Select Attractions</p>
            <button
              onClick={() => setShowFilters(v => !v)}
              className="p-2 text-gray-500 rounded-lg hover:bg-gray-100 min-w-[36px] min-h-[36px] flex items-center justify-center md:hidden"
              aria-label="Toggle filters"
            >
              <SlidersHorizontal size={16} />
            </button>
          </div>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-2.5 text-gray-400" />
            <input
              aria-label="Search attractions"
              className="inp pl-9 text-sm"
              placeholder="Search attractions..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className={`flex flex-wrap gap-1 mt-2 ${showFilters ? '' : 'hidden md:flex'}`}>
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setCatFilter(c)}
                className={`pill-tab ${catFilter === c ? 'pill-active' : 'pill-inactive'}`}
              >
                {c === 'all' ? 'All' : c}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(v => !v)}
            className="w-full flex items-center justify-center gap-1 text-xs font-medium text-primary-600 hover:bg-primary-50 py-2 rounded-lg mt-2"
          >
            <Plus size={14} />
            {showAdd ? 'Hide custom place' : 'Add custom place'}
          </button>

          {showAdd && (
            <form onSubmit={submitCustom} className="space-y-2 bg-gray-50 rounded-lg p-3 border border-gray-100 mt-2">
              <input
                aria-label="Place name"
                className="inp text-xs w-full"
                placeholder="Place name"
                value={customName}
                onChange={e => setCustomName(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Latitude"
                  className="inp text-xs"
                  placeholder="Latitude"
                  value={customLat}
                  onChange={e => setCustomLat(e.target.value)}
                />
                <input
                  aria-label="Longitude"
                  className="inp text-xs"
                  placeholder="Longitude"
                  value={customLng}
                  onChange={e => setCustomLng(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={onMapPickClick}
                className={`w-full text-xs py-2 rounded-md border flex items-center justify-center gap-1 min-h-[44px]
                  ${mapPickActive ? 'border-primary-500 bg-primary-50 text-primary-700' : 'border-gray-200 text-gray-600 hover:bg-white'}`}
              >
                <MapPin size={12} />
                {mapPickActive ? 'Click the map…' : 'Pick on map'}
              </button>
              {mapPickActive && (
                <button type="button" onClick={cancelMapPick} className="w-full text-[10px] text-gray-500 min-h-[36px]">
                  Cancel map pick
                </button>
              )}
              <button type="submit" className="btn-primary w-full text-xs py-2 min-h-[44px]">
                Save place
              </button>
            </form>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 md:p-4">
          {filtered.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">
              No attractions match your search
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filtered.map(a => {
                const isStart = a.id === startId
                const isGoal = goalIds.includes(a.id)
                const catCls = CATEGORY_COLORS[a.category] || 'bg-gray-100 text-gray-600'

                return (
                  <div
                    key={a.id}
                    className={`card p-3 md:p-4 transition-all hover:shadow-md
                      ${isStart ? 'ring-2 ring-orange-400' : ''}
                      ${isGoal && !isStart ? 'ring-2 ring-indigo-400' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm text-gray-900 truncate">{a.name}</p>
                        <span className={`badge mt-1.5 ${catCls}`}>{a.isCustom ? 'custom' : a.category}</span>
                      </div>
                      {!a.isCustom && (
                        <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
                          <Star size={13} fill="currentColor" />
                          <span className="text-xs font-semibold text-gray-700">{a.rating}</span>
                        </div>
                      )}
                      {a.isCustom && (
                        <button
                          onClick={() => removeCustomPlace(a.id)}
                          className="p-2 text-gray-400 hover:text-red-500 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg touch-target"
                          aria-label="Remove custom place"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>

                    <p className="text-xs md:text-sm text-gray-500 mt-2 leading-relaxed line-clamp-2">{a.description}</p>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2 text-xs md:text-sm text-gray-500">
                      <span className="flex items-center gap-1">
                        <IndianRupee size={13} />
                        {a.entry_cost > 0 ? a.entry_cost : 'Free'}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={13} />
                        {a.duration_min} min
                      </span>
                      <span className="text-gray-400">
                        {String(a.opening_time).padStart(2, '0')}:00–{String(a.closing_time).padStart(2, '0')}:00
                      </span>
                    </div>

                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() => setStartId(a.id)}
                        className={`flex-1 text-xs md:text-sm py-3 rounded-lg font-medium transition-colors min-h-[48px] touch-target
                          ${isStart ? 'bg-orange-500 text-white' : 'bg-orange-50 text-orange-600 hover:bg-orange-100'}`}
                      >
                        {isStart ? 'Start' : 'Set Start'}
                      </button>
                      <button
                        onClick={() => toggleGoal(a.id)}
                        disabled={isStart}
                        className={`flex-1 text-xs md:text-sm py-3 rounded-lg font-medium transition-colors min-h-[48px] touch-target
                          ${isGoal && !isStart ? 'bg-indigo-500 text-white' : 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100'}
                          disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        {isGoal && !isStart ? 'Goal' : '+ Goal'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
