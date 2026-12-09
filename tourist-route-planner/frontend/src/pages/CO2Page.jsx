import React, { useState, useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import PageLayout from '../components/PageLayout'
import TraceViewer from '../components/TraceViewer'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { MODULES } from '../utils/brand'
import { Cpu, Route, DollarSign, Clock, GitCompare, ChevronDown } from 'lucide-react'

// Map backend failure reasons / caught errors to traveler-friendly text.
function mapFriendlyError(raw) {
  const msg = String(raw || '').toLowerCase()
  if (msg.includes('budget') || msg.includes('cost')) return 'This plan exceeds your budget. Try raising the budget or removing some places.'
  if (msg.includes('schedule') || msg.includes('slot') || msg.includes('constraint') || msg.includes('time') || msg.includes('ac-3')) return "We couldn't create a schedule that fits your selected time and places. Try fewer places or increase your trip time."
  return 'Something went wrong talking to the planner. Please try again.'
}

const ALGORITHMS = [
  { id: 'astar',   label: 'A*',       color: '#f97316', bg: 'bg-orange-500' },
  { id: 'bfs',     label: 'BFS',      color: '#3b82f6', bg: 'bg-blue-500' },
  { id: 'dfs',     label: 'DFS',      color: '#22c55e', bg: 'bg-emerald-500' },
  { id: 'ucs',     label: 'UCS',      color: '#a855f7', bg: 'bg-purple-500' },
  { id: 'greedy',  label: 'Greedy',   color: '#ec4899', bg: 'bg-pink-500' },
  { id: 'idastar', label: 'IDA*',     color: '#14b8a6', bg: 'bg-teal-500' },
]

const COST_MODES = [
  { id: 'distance', label: 'Distance', icon: Route },
  { id: 'cost',     label: 'Cost',     icon: DollarSign },
  { id: 'time',     label: 'Time',     icon: Clock },
]

const ALG_COLORS = {
  astar: '#f97316', bfs: '#3b82f6', dfs: '#22c55e',
  ucs: '#a855f7', greedy: '#ec4899', idastar: '#14b8a6',
}

const GOAL_LIMITS = { dfs: 24, bfs: 12, ucs: 12, astar: 18, greedy: 24, idastar: 4 }
const COMPARE_GOAL_LIMIT = 8

export default function CO2Page() {
  const { attractions, startId, goalIds, routePath, setRoutePath, setTraceSteps, setLoading, setStatus, loading } = useApp()
  const [algorithm, setAlgorithm] = useState('astar')
  const [costMode, setCostMode] = useState('distance')
  const [budget, setBudget] = useState(600)
  const [maxTime, setMaxTime] = useState(400)
  const [result, setResult] = useState(null)
  const [profile, setProfile] = useState(null)
  const [showHowItWorks, setShowHowItWorks] = useState(false)

  const bestAlgorithm = useMemo(() => {
    if (!profile) return null
    const successful = Object.entries(profile).filter(([, d]) => d.success)
    if (!successful.length) return null
    const minDist = Math.min(...successful.map(([, d]) => d.total_distance_km))
    const optimal = successful.filter(([, d]) => Math.abs(d.total_distance_km - minDist) < 0.01)
    optimal.sort((a, b) => a[1].nodes_expanded - b[1].nodes_expanded || a[1].runtime_ms - b[1].runtime_ms)
    return optimal[0]
  }, [profile])

  async function runSearch() {
    if (startId === null || startId === undefined) { setStatus('Select Start on the Home page first'); return }
    if (!goalIds.length) { setStatus('Select at least 1 goal on the Home page'); return }
    const limit = GOAL_LIMITS[algorithm]
    if (limit && goalIds.length > limit) { setStatus(`${String(algorithm || 'astar').toUpperCase()} supports max ${limit} goals. Select fewer goals or choose another algorithm.`); return }
    setLoading(true); setStatus(`Running ${String(algorithm || 'astar').toUpperCase()}...`)
    try {
      const data = await api.runSearch({ start_id: startId, goal_ids: goalIds, budget_inr: budget, max_time_min: maxTime, algorithm, cost_mode: costMode })
      setResult(data)
      if (data.success && data.path) { setRoutePath(data.path); setTraceSteps(data.trace || []); setStatus(`${String(algorithm || 'astar').toUpperCase()} — ${data.path.length} stops, ${data.nodes_expanded} expanded`) }
      else { setStatus('No path found — try relaxing budget/time') }
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  async function compareAll() {
    if (startId === null || startId === undefined) { setStatus('Select Start on the Home page first'); return }
    if (!goalIds.length) { setStatus('Select at least 1 goal on the Home page'); return }
    if (goalIds.length > COMPARE_GOAL_LIMIT) { setStatus(`Compare All is limited to max ${COMPARE_GOAL_LIMIT} goals to prevent server timeout.`); return }
    setLoading(true); setStatus('Comparing all algorithms...')
    try {
      const data = await api.compareSearch({ start_id: startId, goal_ids: goalIds, budget_inr: budget, max_time_min: maxTime, algorithm: 'all', cost_mode: costMode })
      const comparison = data.comparison || {}
      setProfile(comparison)
      const successCount = Object.values(comparison).filter(d => d.success).length
      if (successCount > 0) { setStatus(`Comparison done — ${successCount} algorithm${successCount === 1 ? '' : 's'} found a route`) }
      else { setStatus('No algorithm found a route — increase budget/time or remove distant expensive goals') }
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  const chartData = useMemo(() => profile ? Object.entries(profile).map(([alg, d]) => ({ alg, expanded: d.nodes_expanded, time: d.runtime_ms, dist: d.total_distance_km, success: d.success })) : [], [profile])

  return (
    <PageLayout title={MODULES.co2.label} subtitle="Finds the best route between the places you pick" accentClass="text-blue-700">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Algorithm</p>
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
          {ALGORITHMS.map(a => (
            <button key={a.id} onClick={() => setAlgorithm(a)}
              className={`py-2.5 text-xs md:text-sm font-bold rounded-xl transition-all touch-target
                ${algorithm === a.id ? `${a.bg} text-white shadow-md` : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Cost Mode</p>
        <div className="grid grid-cols-3 gap-2">
          {COST_MODES.map(m => (
            <button key={m.id} onClick={() => setCostMode(m.id)}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-xs md:text-sm font-medium rounded-xl transition-all touch-target
                ${costMode === m.id ? 'bg-blue-600 text-white shadow-sm' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
              <m.icon size={14} />
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="co2-budget" className="text-xs font-medium text-gray-500 mb-1 block">Budget (INR)</label>
          <input id="co2-budget" aria-label="Budget in INR" type="number" value={budget} onChange={e => setBudget(+e.target.value)} className="inp text-sm" />
        </div>
        <div>
          <label htmlFor="co2-time" className="text-xs font-medium text-gray-500 mb-1 block">Max Time (min)</label>
          <input id="co2-time" aria-label="Maximum time in minutes" type="number" value={maxTime} onChange={e => setMaxTime(+e.target.value)} className="inp text-sm" />
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={runSearch} disabled={loading} className="btn-primary flex-1 touch-target">
          <Cpu size={15} /> Run Search
        </button>
        <button onClick={compareAll} disabled={loading} className="btn-secondary flex-1 touch-target">
          <GitCompare size={15} /> Compare All
        </button>
      </div>

      {result && (
        <div className={`card p-4 ${result.success ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
          {result.success ? (
            <div className="space-y-2">
              <p className="text-sm font-bold text-emerald-700">Path Found</p>
              <div className="flex flex-wrap gap-1">
                {result.path.map((id, idx) => {
                  const a = attractions.find(x => x.id === id)
                  return (
                    <span key={id} className="text-xs bg-white px-2 py-1.5 rounded-full border border-gray-200 font-medium text-gray-700">
                      {idx > 0 && <span className="text-gray-300 mr-1">→</span>}
                      {a?.name || `#${id}`}
                    </span>
                  )
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {[
                  { label: 'Distance', value: `${result.total_distance_km?.toFixed(2)} km` },
                  { label: 'Cost', value: `INR${result.total_cost?.toFixed(0)}` },
                  { label: 'Time', value: `${result.total_time_min?.toFixed(0)} min` },
                  { label: 'Expanded', value: `${result.nodes_expanded} nodes` },
                  { label: 'Generated', value: result.nodes_generated },
                  { label: 'Runtime', value: `${result.runtime_ms?.toFixed(1)} ms` },
                ].map(s => (
                  <div key={s.label} className="bg-white rounded-lg px-3 py-2 border border-gray-100 text-center">
                    <p className="text-[10px] text-gray-400 uppercase tracking-wider">{s.label}</p>
                    <p className="text-sm font-bold text-gray-800">{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-sm text-red-600">
              No path found — try relaxing constraints or selecting different goals
            </div>
          )}
        </div>
      )}

      {profile && chartData.length > 0 && (
        <div className="card p-4 space-y-3">
          {!bestAlgorithm ? (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg text-xs">
              <strong className="font-bold">No feasible route found.</strong>
              <p className="mt-0.5">Try increasing budget/time or removing distant expensive goals.</p>
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-lg text-xs">
              <div className="font-bold text-sm">Best Performer: {bestAlgorithm[0]}</div>
              <p className="mt-0.5 text-emerald-600">
                Optimal path found while expanding only <b>{bestAlgorithm[1].nodes_expanded} nodes</b> in <b>{bestAlgorithm[1].runtime_ms?.toFixed(1)} ms</b>.
              </p>
            </div>
          )}
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Algorithm Comparison</p>
          <ResponsiveContainer width="100%" height={130}>
            <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <XAxis dataKey="alg" tick={{ fontSize: 10, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
              <Tooltip contentStyle={{ background: '#fff', border: '1px solid #e2e8f0', fontSize: 11, borderRadius: 8 }} />
              <Bar dataKey="expanded" radius={[4, 4, 0, 0]}>
                {chartData.map((d, i) => (
                  <Cell key={i} fill={d.success ? (ALG_COLORS[d.alg] || '#64748b') : '#cbd5e1'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <div className="min-w-[500px]">
              <div className="grid grid-cols-6 gap-2 text-[10px] text-gray-400 font-semibold uppercase tracking-wider border-b border-gray-100 pb-1.5 mb-1.5 hidden md:grid">
                <div className="text-left">Algorithm</div>
                <div className="text-right">Expanded</div>
                <div className="text-right">Dist</div>
                <div className="text-right">Runtime</div>
                <div className="text-right">Gap</div>
                <div className="text-left pl-2">Reason</div>
              </div>
              {Object.entries(profile).map(([alg, d]) => {
                const success = d.success
                return (
                  <div key={alg} className={`grid grid-cols-1 md:grid-cols-6 gap-1 md:gap-2 text-xs py-2 border-b border-gray-50 last:border-0 ${success ? 'text-gray-600' : 'text-gray-400'}`}>
                    <div className="font-semibold text-left" style={{ color: ALG_COLORS[alg] }}>{alg}</div>
                    <div className="text-right">{d.nodes_expanded}</div>
                    <div className="text-right">{success ? `${d.total_distance_km?.toFixed(2)} km` : '—'}</div>
                    <div className="text-right">{d.runtime_ms?.toFixed(1)} ms</div>
                    <div className="text-right">{success && d.optimality_gap_pct != null ? `${d.optimality_gap_pct}%` : '—'}</div>
                    <div className="text-left text-gray-400 md:pl-2">{success ? 'Route found' : mapFriendlyError(d.failure_reason)}</div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {result?.trace?.length > 0 && (
        <TraceViewer trace={result.trace} title={`${String(algorithm || 'astar').toUpperCase()} Trace`} routePath={routePath} attractions={attractions} />
      )}

      <div className="card p-4">
        <button type="button" onClick={() => setShowHowItWorks(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-sm font-bold text-gray-700 touch-target min-h-[44px]">
          <span>How does this work?</span>
          <ChevronDown size={16} className={`shrink-0 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`} />
        </button>
        <div className={showHowItWorks ? 'mt-3 space-y-3' : 'hidden'}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{MODULES.co2.tech}</p>
          <div className="co-banner bg-blue-50 border-blue-200 text-blue-800">
            <strong>Search Algorithms</strong> — BFS ensures completeness, UCS finds min-cost,
            A* (f=g+h) is optimally efficient with an admissible heuristic,
            Greedy (f=h) is fast but not optimal, IDA* is memory-bounded.
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
