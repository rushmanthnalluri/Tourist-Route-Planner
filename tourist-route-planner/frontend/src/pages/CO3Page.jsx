import React, { useState } from 'react'
import PageLayout from '../components/PageLayout'
import TraceViewer from '../components/TraceViewer'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { MODULES } from '../utils/brand'
import { Calendar, AlertTriangle, CheckCircle, ChevronDown } from 'lucide-react'

// Map backend failure reasons / caught errors to traveler-friendly text.
function mapFriendlyError(raw) {
  const msg = String(raw || '').toLowerCase()
  if (msg.includes('budget') || msg.includes('cost')) return 'This plan exceeds your budget. Try raising the budget or removing some places.'
  if (msg.includes('schedule') || msg.includes('slot') || msg.includes('constraint') || msg.includes('time') || msg.includes('ac-3')) return "We couldn't create a schedule that fits your selected time and places. Try fewer places or increase your trip time."
  return 'Something went wrong talking to the planner. Please try again.'
}

const SLOT_COLORS = {
  morning: 'bg-amber-50 border-amber-200 text-amber-700',
  afternoon: 'bg-orange-50 border-orange-200 text-orange-700',
  evening: 'bg-indigo-50 border-indigo-200 text-indigo-700',
}
const SLOT_ICONS = { morning: '🌅', afternoon: '☀️', evening: '🌇' }

export default function CO3Page() {
  const { attractions, startId, goalIds, routePath, setRoutePath, setTraceSteps, setLoading, setStatus, loading, resolveRoutingIds } = useApp()
  const [budget, setBudget] = useState(600)
  const [maxTime, setMaxTime] = useState(600)
  const [algorithm, setAlgorithm] = useState('backtracking')
  const [useMRV, setUseMRV] = useState(true)
  const [useLCV, setUseLCV] = useState(true)
  const [useFC, setUseFC] = useState(true)
  const [useAC3, setUseAC3] = useState(true)
  const [result, setResult] = useState(null)
  const [showHowItWorks, setShowHowItWorks] = useState(false)

  async function runCSP() {
    if (startId === null || startId === undefined) { setStatus('Select Start on the Home page first'); return }
    if (!goalIds.length) { setStatus('Select at least 1 goal on the Home page'); return }
    const ids = resolveRoutingIds(goalIds)
    if (!ids.length) { setStatus('No routable goals selected'); return }
    setLoading(true); setStatus('Building your schedule...')
    try {
      const data = await api.scheduleCSP({ attraction_ids: ids, budget_inr: budget, max_time_min: maxTime, algorithm, use_mrv: useMRV, use_lcv: useLCV, use_forward_checking: useFC, use_ac3: useAC3 })
      setResult(data)
      if (data.success && data.schedule) {
        const SLOT_ORDER = { morning: 0, afternoon: 1, evening: 2 }
        const path = Object.entries(data.schedule).sort(([, a], [, b]) => (SLOT_ORDER[a.slot] ?? 99) - (SLOT_ORDER[b.slot] ?? 99)).map(([id]) => Number(id))
        setRoutePath(path); setTraceSteps(data.trace || [])
      }
      setStatus(data.success ? `Schedule found (${data.backtracks || 0} backtracks)` : mapFriendlyError(data.failure_reason))
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  const schedule = result?.schedule || {}
  const bySlot = { morning: [], afternoon: [], evening: [] }
  Object.entries(schedule).forEach(([id, info]) => {
    if (bySlot[info.slot]) bySlot[info.slot].push({ id: +id, ...info })
  })

  return (
    <PageLayout title={MODULES.co3.label} subtitle="Fits your chosen places into morning, afternoon and evening slots" accentClass="text-emerald-700">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Algorithm</p>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'backtracking', label: 'Backtracking' },
            { id: 'min_conflicts', label: 'Min-Conflicts' },
          ].map(a => (
            <button key={a.id} onClick={() => setAlgorithm(a)}
              className={`py-2.5 text-sm font-bold rounded-xl transition-all touch-target
                ${algorithm === a.id ? 'bg-emerald-600 text-white shadow-sm' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {algorithm === 'backtracking' && (
        <div className="card p-3 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Heuristics & Propagation</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              ['MRV (Minimum Remaining Values)', useMRV, setUseMRV],
              ['LCV (Least Constraining Value)', useLCV, setUseLCV],
              ['Forward Checking', useFC, setUseFC],
              ['AC-3 (Arc Consistency)', useAC3, setUseAC3],
            ].map(([label, val, setter]) => {
              const safeId = `inp-co3-${label.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`
              return (
                <label key={label} htmlFor={safeId} className="flex items-center gap-3 text-xs text-gray-600 cursor-pointer p-2 rounded-lg hover:bg-gray-50 touch-target min-h-[44px]">
                  <input id={safeId} aria-label={label} type="checkbox" checked={val} onChange={e => setter(e.target.checked)} className="accent-emerald-500 rounded w-5 h-5" />
                  {label}
                </label>
              )
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="co3-budget" className="text-xs font-medium text-gray-500 mb-1 block">Budget (INR)</label>
          <input id="co3-budget" aria-label="Budget in INR" type="number" value={budget} onChange={e => setBudget(+e.target.value)} className="inp text-sm" />
        </div>
        <div>
          <label htmlFor="co3-time" className="text-xs font-medium text-gray-500 mb-1 block">Max Time (min)</label>
          <input id="co3-time" aria-label="Maximum time in minutes" type="number" value={maxTime} onChange={e => setMaxTime(+e.target.value)} className="inp text-sm" />
        </div>
      </div>

      <button onClick={runCSP} disabled={loading} className="btn-primary w-full touch-target">
        <Calendar size={15} /> Schedule Attractions
      </button>

      {result && (
        <div className="space-y-3">
          {result.success ? (
            <>
              <div className="card p-4 border-emerald-200 bg-emerald-50">
                <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm mb-2">
                  <CheckCircle size={16} /> Schedule Found
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Total Cost', value: `INR${result.total_cost}` },
                    { label: 'Total Time', value: `${result.total_time_min} min` },
                    { label: 'Backtracks', value: result.backtracks || 0 },
                    { label: 'Runtime', value: `${result.runtime_ms} ms` },
                    { label: 'Assignments', value: Object.keys(schedule).length },
                    { label: 'Constraints', value: result.constraints_checked || '—' },
                  ].map(s => (
                    <div key={s.label} className="bg-white rounded-lg px-3 py-2 border border-gray-100 text-center">
                      <p className="text-[10px] text-gray-400 uppercase tracking-wider">{s.label}</p>
                      <p className="text-sm font-bold text-gray-800">{s.value}</p>
                    </div>
                  ))}
                </div>
              </div>

              {Object.entries(bySlot).map(([slot, items]) => items.length > 0 && (
                <div key={slot}>
                  <div className={`text-xs font-bold px-3 py-2.5 rounded-t-xl border ${SLOT_COLORS[slot]} flex items-center gap-2 touch-target min-h-[44px]`}>
                    <span>{SLOT_ICONS[slot]}</span> {slot.charAt(0).toUpperCase() + slot.slice(1)}
                  </div>
                  <div className="border border-t-0 border-gray-200 rounded-b-xl divide-y divide-gray-100 bg-white">
                    {items.map(item => (
                      <div key={item.id} className="flex items-center justify-between px-3 py-2.5 text-sm touch-target min-h-[48px]">
                        <span className="font-medium text-gray-700">{item.name}</span>
                        <span className="text-gray-400 text-xs">INR{item.entry_cost} · {item.duration_min}min</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="card p-4 border-red-200 bg-red-50">
              <div className="flex items-center gap-2 text-red-600 font-bold text-sm mb-1">
                <AlertTriangle size={16} /> No Schedule Found
              </div>
              <p className="text-xs text-red-500">{mapFriendlyError(result.failure_reason)}</p>
              {result.failed_constraint && (
                <p className="text-xs text-gray-500 mt-1">
                  <span className="block mt-1 font-mono text-red-400">Last failed constraint: {result.failed_constraint}</span>
                </p>
              )}
            </div>
          )}

          {result.trace && <TraceViewer trace={result.trace} title="CSP Trace" routePath={routePath} attractions={attractions} />}
        </div>
      )}

      <div className="card p-4">
        <button type="button" onClick={() => setShowHowItWorks(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-sm font-bold text-gray-700 touch-target min-h-[44px]">
          <span>How does this work?</span>
          <ChevronDown size={16} className={`shrink-0 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`} />
        </button>
        <div className={showHowItWorks ? 'mt-3 space-y-3' : 'hidden'}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{MODULES.co3.tech}</p>
          <div className="co-banner bg-emerald-50 border-emerald-200 text-emerald-800">
            <strong>CSP Modeling</strong> — Variables: attractions. Domains: time slots
            (morning / afternoon / evening). Constraints: budget ≤ cap, time ≤ cap,
            opening hours, unique slot assignment. Heuristics: MRV (fewest values),
            Degree (most constraints), LCV (least constraining value).
            Propagation: Forward Checking, AC-3 (arc consistency).
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
