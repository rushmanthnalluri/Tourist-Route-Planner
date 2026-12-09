import React, { useState } from 'react'
import PageLayout from '../components/PageLayout'
import TraceViewer from '../components/TraceViewer'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { MODULES } from '../utils/brand'
import { Zap, AlertTriangle, Shield, ChevronDown } from 'lucide-react'

// Map backend failure reasons / caught errors to traveler-friendly text.
function mapFriendlyError(raw) {
  const msg = String(raw || '').toLowerCase()
  if (msg.includes('budget') || msg.includes('cost')) return 'This plan exceeds your budget. Try raising the budget or removing some places.'
  if (msg.includes('schedule') || msg.includes('slot') || msg.includes('constraint') || msg.includes('time') || msg.includes('ac-3')) return "We couldn't create a schedule that fits your selected time and places. Try fewer places or increase your trip time."
  return 'Something went wrong talking to the planner. Please try again.'
}

const STAGES = [
  { key: 'co1_setup', label: MODULES.co1.label, short: 'Agent' },
  { key: 'co2_search', label: MODULES.co2.label, short: 'Search' },
  { key: 'co3_csp', label: MODULES.co3.label, short: 'CSP' },
  { key: 'co5_probabilistic', label: MODULES.co5.label, short: 'Prob' },
  { key: 'co4_decision', label: MODULES.co4.label, short: 'Decision' },
  { key: 'co6_hybrid', label: 'Ethics Audit', short: 'Ethics' },
]

export default function CO6Page() {
  const { attractions, routePath, startId, goalIds, setRoutePath, setTraceSteps, setLoading, setStatus, loading } = useApp()
  const [budget, setBudget] = useState(600)
  const [maxTime, setMaxTime] = useState(400)
  const [startHour, setStartHour] = useState(9)
  const [weather, setWeather] = useState('sunny')
  const [dayType, setDayType] = useState('weekday')
  const [costMode, setCostMode] = useState('distance')
  const [avoidCrowds, setAvoidCrowds] = useState(false)
  const [result, setResult] = useState(null)
  const [activeStage, setActiveStage] = useState(null)
  const [showHowItWorks, setShowHowItWorks] = useState(false)

  async function fetchLiveWeather() {
    setLoading(true); setStatus('Fetching live weather...')
    try {
      const data = await api.getLiveWeather()
      setWeather(data.weather)
      setStatus(`Live weather: ${data.weather} (Rain prob: ${(data.prob_rain * 100).toFixed(0)}%)`)
    } catch (e) { setStatus('Failed to fetch live weather') }
    setLoading(false)
  }

  async function fetchLiveTraffic() {
    setLoading(true); setStatus('Fetching Live Traffic from OSRM...')
    try {
      const data = await api.fetchLiveTraffic()
      setStatus(data.message)
    } catch (e) { setStatus('Failed to fetch live traffic') }
    setLoading(false)
  }

  async function fetchLiveCrowds() {
    setLoading(true); setStatus('Simulating Live Crowds...')
    try {
      const data = await api.getLiveCrowds()
      if (data.weather) setWeather(data.weather)
      if (data.day_type) setDayType(data.day_type)
      setStatus(data.message)
    } catch (e) { setStatus('Failed to fetch live crowds') }
    setLoading(false)
  }

  async function runHybrid() {
    if (startId === null || startId === undefined) { setStatus('Select Start on the Home page first'); return }
    if (!goalIds.length) { setStatus('Select goals first'); return }
    setLoading(true); setStatus('Running full hybrid pipeline...')
    try {
      const data = await api.hybridPlan({ start_id: startId, goal_ids: goalIds, budget_inr: budget, max_time_min: maxTime, start_hour: startHour, weather, day_type: dayType, cost_mode: costMode, avoid_crowds: avoidCrowds })
      setResult(data)
      if (data.final_recommendation?.route?.path) setRoutePath(data.final_recommendation.route.path)
      if (data.co2_search?.astar_trace) setTraceSteps(data.co2_search.astar_trace)
      setStatus(`Hybrid done — ${data.total_runtime_ms}ms`)
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  const rec = result?.final_recommendation
  const route = rec?.route
  const schedule = rec?.schedule || {}

  return (
    <PageLayout title={MODULES.co6.label} subtitle="Runs the full planner: route, schedule, predictions and the final pick" accentClass="text-orange-700">
      <div className="card p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Pipeline Configuration</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="co6-budget" className="text-xs font-medium text-gray-500 mb-1 block">Budget (INR)</label>
            <input id="co6-budget" aria-label="Budget in INR" type="number" value={budget} onChange={e => setBudget(+e.target.value)} className="inp text-sm" />
          </div>
          <div>
            <label htmlFor="co6-time" className="text-xs font-medium text-gray-500 mb-1 block">Max Time (min)</label>
            <input id="co6-time" aria-label="Maximum time in minutes" type="number" value={maxTime} onChange={e => setMaxTime(+e.target.value)} className="inp text-sm" />
          </div>
          <div>
            <label htmlFor="co6-hour" className="text-xs font-medium text-gray-500 mb-1 block">Start Hour</label>
            <input id="co6-hour" aria-label="Start hour" type="number" min={6} max={18} value={startHour} onChange={e => setStartHour(+e.target.value)} className="inp text-sm" />
          </div>
          <div>
            <label htmlFor="co6-cost" className="text-xs font-medium text-gray-500 mb-1 block">Cost Mode</label>
            <select id="co6-cost" aria-label="Cost mode" value={costMode} onChange={e => setCostMode(e.target.value)} className="inp text-sm">
              <option value="distance">Distance</option>
              <option value="cost">Cost</option>
              <option value="time">Time</option>
            </select>
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label htmlFor="co6-weather" className="text-xs font-medium text-gray-500 block">Weather</label>
              <button onClick={fetchLiveWeather} className="text-[10px] bg-blue-100 hover:bg-blue-200 text-blue-700 px-2 py-0.5 rounded font-semibold transition-colors min-h-[28px]">Live</button>
            </div>
            <select id="co6-weather" aria-label="Weather" value={weather} onChange={e => setWeather(e.target.value)} className="inp text-sm">
              <option value="sunny">Sunny</option>
              <option value="cloudy">Cloudy</option>
              <option value="rain">Rain</option>
            </select>
          </div>
          <div>
            <label htmlFor="co6-day" className="text-xs font-medium text-gray-500 mb-1 block">Day Type</label>
            <select id="co6-day" aria-label="Day type" value={dayType} onChange={e => setDayType(e.target.value)} className="inp text-sm">
              <option value="weekday">Weekday</option>
              <option value="weekend">Weekend</option>
              <option value="holiday">Holiday</option>
            </select>
          </div>
        </div>
        <label htmlFor="co6-crowds" className="flex items-center gap-2 text-xs text-gray-600 cursor-pointer p-2 rounded-lg hover:bg-gray-50 touch-target min-h-[44px]">
          <input id="co6-crowds" aria-label="Avoid crowds" type="checkbox" checked={avoidCrowds} onChange={e => setAvoidCrowds(e.target.checked)} className="accent-orange-500 rounded w-5 h-5" />
          Avoid Crowds ({MODULES.co1.label} rule-based heuristic)
        </label>

        <div className="flex gap-2">
          <button onClick={fetchLiveTraffic} disabled={loading} className="btn-secondary flex-1 text-teal-700 border-teal-200 bg-teal-50 hover:bg-teal-100 touch-target">
            Live Traffic
          </button>
          <button onClick={fetchLiveCrowds} disabled={loading} className="btn-secondary flex-1 text-orange-700 border-orange-200 bg-orange-50 hover:bg-orange-100 touch-target">
            Live Crowds
          </button>
        </div>
        <button onClick={runHybrid} disabled={loading} className="btn-primary w-full touch-target">
          <Zap size={16} /> Run Full Hybrid Pipeline
        </button>
      </div>

      <div className="card p-4">
        <button type="button" onClick={() => setShowHowItWorks(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-sm font-bold text-gray-700 touch-target min-h-[44px]">
          <span>How does this work?</span>
          <ChevronDown size={16} className={`shrink-0 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`} />
        </button>
        <div className={showHowItWorks ? 'mt-3 space-y-3' : 'hidden'}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{MODULES.co6.tech}</p>
          <div className="co-banner bg-orange-50 border-orange-200 text-orange-800">
            <strong>Hybrid Architecture</strong> — Combines all 6 COs into one pipeline:
            Agent perceives environment → A* finds candidate routes → CSP schedules visits →
            Bayesian Network predicts satisfaction → Utility selects best plan →
            Ethics audit checks bias in heuristics and uncertainty miscalibration.
          </div>
          <div className="co-banner bg-orange-50 border-orange-200 text-orange-800">
            <strong>Key limitations:</strong> Heuristic bias toward popular attractions,
            uncertainty miscalibration in crowd predictions, and CSP optimality
            vs. runtime tradeoffs. The system is a planning aid, not a substitute
            for human judgment.
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Pipeline Execution</p>
            <div className="space-y-1.5">
              {result.pipeline_trace?.map((entry, i) => {
                const stageDef = STAGES.find(s => s.key === entry.stage)
                return (
                  <div key={i} className="flex items-center gap-3 text-xs">
                    <span className="text-gray-400 w-14 text-right tabular-nums shrink-0">{entry.elapsed_ms}ms</span>
                    <div className="w-2.5 h-2.5 rounded-full bg-orange-500 shrink-0" />
                    <span className={stageDef?.color || 'text-gray-500 font-medium'}>{stageDef?.label || entry.stage}</span>
                    {entry.status === 'ok' && <span className="text-emerald-500">✅</span>}
                    {entry.status === 'fail' && <span className="text-red-500">❌</span>}
                  </div>
                )
              })}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
              Total runtime: <strong className="text-gray-700">{result.total_runtime_ms} ms</strong>
            </div>
          </div>

          <div className="card p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Stage Details</p>
            <div className="flex flex-wrap gap-1.5 mb-3">
              {STAGES.map(s => (
                <button key={s.key} onClick={() => setActiveStage(activeStage === s.key ? null : s.key)}
                  className={`text-xs px-3 py-2 rounded-lg font-medium transition-all border touch-target min-h-[36px]
                    ${activeStage === s.key ? 'border-orange-500 bg-orange-50 text-orange-700' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}>
                  {s.short}
                </button>
              ))}
            </div>

            {activeStage === 'co1_setup' && result.co1_setup && (
              <div className="bg-gray-50 rounded-lg p-3 text-xs space-y-1.5">
                <div className="font-semibold text-gray-700">PEAS Actuators: {(result.co1_setup.peas?.actuators || []).join(' · ')}</div>
                <div className="text-gray-500">Environment: {result.co1_setup.environment_type?.observability} | {result.co1_setup.environment_type?.determinism}</div>
                <div className="text-gray-500">Rules fired: {(result.co1_setup.rules_fired || []).join(', ') || 'None'}</div>
                {(result.co1_setup.rule_advice || []).map((a, i) => (
                  <div key={i} className="text-amber-600 font-medium">⚡ {a}</div>
                ))}
              </div>
            )}

            {activeStage === 'co2_search' && result.co2_search && (
              <div className="bg-blue-50 rounded-lg p-3 text-xs space-y-1.5">
                <div className="font-semibold text-blue-700">Candidate paths: {result.co2_search.candidate_paths?.length}</div>
                {(result.co2_search.candidate_paths || []).map((p, i) => (
                  <div key={i} className="text-blue-600 flex flex-col sm:flex-row sm:justify-between gap-0.5">
                    <span className="font-medium">{p.algorithm}:</span>
                    <span>{p.total_distance_km?.toFixed(2)}km | {p.nodes_expanded} expanded</span>
                  </div>
                ))}
              </div>
            )}

            {activeStage === 'co3_csp' && result.co3_csp?.csp_result && (
              <div className="bg-emerald-50 rounded-lg p-3 text-xs space-y-1.5">
                <div className="font-semibold text-emerald-700">
                  {result.co3_csp.csp_result.success ? 'Schedule Found' : 'Failed — ' + mapFriendlyError(result.co3_csp.csp_result.failure_reason)}
                </div>
                {result.co3_csp.csp_result.success && Object.entries(result.co3_csp.csp_result.schedule || {}).map(([id, s]) => (
                  <div key={id} className="text-emerald-600">[{s.slot}] {s.name}</div>
                ))}
              </div>
            )}

            {activeStage === 'co5_probabilistic' && result.co5_probabilistic && (
              <div className="bg-violet-50 rounded-lg p-3 text-xs space-y-1.5">
                <div className="text-violet-700">P(satisfaction=good): <strong>{result.co5_probabilistic.satisfaction_inference?.['P(satisfaction=good)']}</strong></div>
                <div className="text-gray-500 text-[10px]">Crowd levels: {JSON.stringify(result.co5_probabilistic.crowd_inference)}</div>
                <div className="text-violet-700">HMM state: <strong>{result.co5_probabilistic.hmm_tracking?.most_likely_current_state}</strong></div>
              </div>
            )}

            {activeStage === 'co4_decision' && result.co4_decision && (
              <div className="bg-amber-50 rounded-lg p-3 text-xs space-y-1.5">
                {(result.co4_decision.scored_routes || []).map((r, i) => (
                  <div key={i} className={i === 0 ? 'text-amber-700 font-semibold' : 'text-gray-500'}>
                    {i === 0 ? 'Winner — ' : `#${i + 1} `}
                    {r.algorithm}: U={r.utility?.toFixed(4)} EU={r.expected_utility_adjusted?.toFixed(4)}
                  </div>
                ))}
                <div className="text-gray-500">Minimax value: {result.co4_decision.minimax_result?.minimax_value}</div>
                <div className="text-gray-500">Alpha-Beta pruned: {result.co4_decision.minimax_result?.nodes_pruned}</div>
              </div>
            )}

            {activeStage === 'co6_hybrid' && result.co6_hybrid && (
              <div className="bg-orange-50 rounded-lg p-3 text-xs space-y-1.5">
                {(result.co6_hybrid.bias_analysis || []).map((b, i) => (
                  <div key={i} className={`flex items-start gap-2 ${b.severity === 'high' ? 'text-red-600' : b.severity === 'medium' ? 'text-orange-600' : 'text-yellow-700'}`}>
                    <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">[{b.severity.toUpperCase()}] {b.type}: </span>
                      {b.description}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {rec && (
            <div className="card p-4 border-orange-200 bg-orange-50 space-y-2">
              <div className="flex items-center gap-2 text-orange-700">
                <Shield size={16} />
                <span className="text-sm font-bold">Final Recommendation</span>
              </div>
              {rec.explanation?.map((line, i) => (
                <div key={i} className={`text-xs ${line.startsWith('  •') ? 'text-gray-500 pl-3' : 'text-gray-700 font-medium'}`}>{line}</div>
              ))}
              {Object.keys(schedule).length > 0 && (
                <div className="mt-2">
                  <p className="text-xs font-bold text-orange-600 mb-1">CSP Schedule:</p>
                  <div className="space-y-0.5">
                    {Object.entries(schedule).map(([id, s]) => (
                      <div key={id} className="text-xs text-gray-600 flex flex-col sm:flex-row sm:justify-between bg-white rounded-lg px-3 py-1.5 border border-orange-100 gap-0.5">
                        <span>[{s.slot}] <strong>{s.name}</strong></span>
                        <span className="text-gray-400">INR{s.entry_cost || 0} · {s.duration_min || 0} min</span>
                      </div>
                    ))}
                    {route && (() => {
                      const entryCostsSum = Object.values(schedule).reduce((acc, s) => acc + (s.entry_cost || 0), 0)
                      const transportCost = Math.max(0, (route.total_cost || 0) - entryCostsSum)
                      const durationSum = Object.values(schedule).reduce((acc, s) => acc + (s.duration_min || 0), 0)
                      const travelTime = Math.max(0, (route.total_time_min || 0) - durationSum)
                      if (transportCost > 0 || travelTime > 0) {
                        return <div className="text-xs text-gray-600 flex flex-col sm:flex-row sm:justify-between bg-white rounded-lg px-3 py-1.5 border border-orange-100 font-medium gap-0.5"><span>Transport / Travel</span><span className="text-gray-400">INR{transportCost.toFixed(0)} · {travelTime.toFixed(0)} min</span></div>
                      }
                      return null
                    })()}
                  </div>
                </div>
              )}
              {route && (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <div className="bg-white rounded-lg px-3 py-2 text-xs text-center flex-1 border border-orange-100">
                    <span className="text-gray-400 block text-[10px]">Distance</span>
                    <span className="font-bold text-gray-800">{route.total_distance_km?.toFixed(2)} km</span>
                  </div>
                  <div className="bg-white rounded-lg px-3 py-2 text-xs text-center flex-1 border border-orange-100">
                    <span className="text-gray-400 block text-[10px]">Total Cost</span>
                    <span className="font-bold text-gray-800">INR{route.total_cost?.toFixed(0)}</span>
                  </div>
                  <div className="bg-white rounded-lg px-3 py-2 text-xs text-center flex-1 border border-orange-100">
                    <span className="text-gray-400 block text-[10px]">Total Time</span>
                    <span className="font-bold text-gray-800">{route.total_time_min?.toFixed(0)} min</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {result.co6_hybrid?.bias_analysis && (
            <div className="card p-4 space-y-2">
              <div className="flex items-center gap-2 text-gray-700">
                <Shield size={16} />
                <span className="text-sm font-bold">Ethics & Limitations Summary</span>
              </div>
              <div className="text-xs text-gray-500 leading-relaxed space-y-1">
                <p><strong>Technical biases identified:</strong></p>
                <ul className="list-disc pl-4 space-y-1">
                  {result.co6_hybrid.bias_analysis.map((b, i) => (
                    <li key={i}><span className="font-medium">{b.type}:</span> {b.description}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {result.co2_search?.astar_trace && (
            <TraceViewer trace={result.co2_search.astar_trace} title="A* Hybrid Pipeline Trace" routePath={routePath} attractions={attractions} />
          )}
        </div>
      )}
    </PageLayout>
  )
}
