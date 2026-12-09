import React, { useState, useEffect } from 'react'
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, ResponsiveContainer } from 'recharts'
import PageLayout from '../components/PageLayout'
import { useApp } from '../context/AppContext'
import { api } from '../utils/api'
import { MODULES } from '../utils/brand'
import { Scale, Swords, CloudRain, Users, ChevronDown } from 'lucide-react'

// Map backend failure reasons / caught errors to traveler-friendly text.
function mapFriendlyError(raw) {
  const msg = String(raw || '').toLowerCase()
  if (msg.includes('budget') || msg.includes('cost')) return 'This plan exceeds your budget. Try raising the budget or removing some places.'
  if (msg.includes('schedule') || msg.includes('slot') || msg.includes('constraint') || msg.includes('time') || msg.includes('ac-3')) return "We couldn't create a schedule that fits your selected time and places. Try fewer places or increase your trip time."
  return 'Something went wrong talking to the planner. Please try again.'
}

const CATEGORIES = ['historical', 'nature', 'religious', 'museum', 'entertainment', 'cultural', 'shopping', 'modern']

export default function CO4Page() {
  const { attractions, routePath, setLoading, setStatus, loading, resolveRoutingIds, resolveRoutingId, startId, goalIds, liveEnv } = useApp()
  const [budget, setBudget] = useState(600)
  const [maxTime, setMaxTime] = useState(400)
  const [totalCost, setTotalCost] = useState(200)
  const [totalTime, setTotalTime] = useState(180)
  const [timeSlot, setTimeSlot] = useState('afternoon')
  const [prefCats, setPrefCats] = useState(['historical'])
  const [depthLimit, setDepthLimit] = useState(4)
  const [rainProb, setRainProb] = useState(0.3)
  const [utilResult, setUtilResult] = useState(null)
  const [minimaxResult, setMinimaxResult] = useState(null)
  const [euResult, setEuResult] = useState(null)
  const [negResult, setNegResult] = useState(null)
  const [showHowItWorks, setShowHowItWorks] = useState(false)

  useEffect(() => { if (liveEnv && liveEnv.prob_rain !== undefined) setRainProb(liveEnv.prob_rain) }, [liveEnv])

  function toggleCat(cat) { setPrefCats(c => c.includes(cat) ? c.filter(x => x !== cat) : [...c, cat]) }

  async function runUtility() {
    if (!routePath.length) { setStatus(`Run a route search first (${MODULES.co2.label})`); return }
    setLoading(true); setStatus('Computing utility...')
    try {
      const data = await api.computeUtility({ path: resolveRoutingIds(routePath), total_cost: totalCost, total_time_min: totalTime, time_slot: timeSlot, preferred_categories: prefCats, budget_inr: budget, max_time_min: maxTime })
      setUtilResult(data)
      setStatus(`Utility: ${data.utility?.toFixed(4)}`)
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  async function runMinimax() {
    if (!routePath.length) { setStatus(`Run a route search first (${MODULES.co2.label})`); return }
    setLoading(true); setStatus('Running Minimax + Alpha-Beta...')
    try {
      const data = await api.runMinimax({ attractions: resolveRoutingIds(routePath), depth_limit: depthLimit, budget_inr: budget, max_time_min: maxTime, preferred_categories: prefCats })
      setMinimaxResult(data)
      setStatus(`Minimax: value=${data.minimax_value}, pruned=${data.nodes_pruned}`)
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  async function runEU() {
    if (!routePath.length) { setStatus(`Run a route search first (${MODULES.co2.label})`); return }
    setLoading(true); setStatus('Computing expected utility...')
    try {
      const data = await api.expectedUtility({ attraction_ids: resolveRoutingIds(routePath), weather_prob_rain: rainProb, preferred_categories: prefCats, budget_inr: budget, max_time_min: maxTime })
      setEuResult(data)
      setStatus('Expected utility computed')
    } catch (e) { setStatus(mapFriendlyError(e?.message)) }
    setLoading(false)
  }

  async function runNegotiation() {
    if (startId === null || startId === undefined || !goalIds.length) { setStatus('Select Start and Goals on the Home page first'); return }
    const resolvedGoalIds = resolveRoutingIds(goalIds)
    if (!resolvedGoalIds.length) { setStatus('Select at least 1 routable goal on the Home page'); return }
    if (resolvedGoalIds.length > 8) { setStatus('Negotiation is limited to 8 goals max (compare-all limit).'); return }
    setLoading(true); setStatus(`Generating candidate routes from ${MODULES.co2.label} algorithms...`)
    try {
      const compareData = await api.compareSearch({ start_id: resolveRoutingId(startId), goal_ids: resolvedGoalIds, budget_inr: budget, max_time_min: maxTime, cost_mode: 'distance' })
      const candidate_routes = Object.entries(compareData.comparison || {}).map(([alg, res]) => ({ algorithm: alg, path: res.path, total_cost: res.total_cost, total_time_min: res.total_time_min })).filter(r => r.path && r.path.length > 0)
      if (!candidate_routes.length) { setStatus('No valid routes found to negotiate over'); setLoading(false); return }
      setStatus('Negotiating Nash Bargaining Solution...')
      const negData = await api.negotiate({ routes: candidate_routes })
      setNegResult(negData)
      setStatus(`Negotiation complete! Winning route: ${negData.winning_route?.algorithm}`)
    } catch (e) {
      console.error(e)
      setStatus(mapFriendlyError(e?.message))
    }
    setLoading(false)
  }

  const radarData = utilResult?.components ? [
    { axis: 'Rating', val: +(utilResult.components.rating_score * 100).toFixed(1) },
    { axis: 'Cost Eff', val: +(utilResult.components.cost_efficiency * 100).toFixed(1) },
    { axis: 'Time Eff', val: +(utilResult.components.time_efficiency * 100).toFixed(1) },
    { axis: 'Preference', val: +(utilResult.components.preference_score * 100).toFixed(1) },
    { axis: 'Low Crowd', val: +((1 - utilResult.components.crowd_penalty) * 100).toFixed(1) },
  ] : []

  const hasRoute = routePath.length > 0

  return (
    <PageLayout title={MODULES.co4.label} subtitle="Compares your options and picks the best plan for you" accentClass="text-amber-700">
      <div className="card p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Common Configuration</p>
        <div>
          <p className="text-xs font-medium text-gray-500 mb-1.5">Preferred Categories</p>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map(c => (
              <button key={c} onClick={() => toggleCat(c)}
                className={`text-xs px-2.5 py-2 rounded-lg font-medium transition-all touch-target min-h-[36px]
                  ${prefCats.includes(c) ? 'bg-amber-500 text-white shadow-sm' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="co4-budget" className="text-xs font-medium text-gray-500 mb-1 block">Budget (INR)</label>
            <input id="co4-budget" aria-label="Budget in INR" type="number" value={budget} onChange={e => setBudget(+e.target.value)} className="inp text-sm" />
          </div>
          <div>
            <label htmlFor="co4-time" className="text-xs font-medium text-gray-500 mb-1 block">Max Time (min)</label>
            <input id="co4-time" aria-label="Maximum time in minutes" type="number" value={maxTime} onChange={e => setMaxTime(+e.target.value)} className="inp text-sm" />
          </div>
        </div>
        {!hasRoute && (
          <div className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2">
            Run a route search on the {MODULES.co2.label} page first to get a route
          </div>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-amber-700">
          <Scale size={16} />
          <span className="text-sm font-bold">1. Utility Function U(route)</span>
        </div>
        <p className="text-xs text-gray-500">
          Route: {hasRoute ? routePath.map(id => attractions.find(a => a.id === id)?.name?.split(' ')[0]).join(' → ') : '—'}
        </p>
        <button onClick={runUtility} disabled={loading || !hasRoute} className="btn-primary w-full touch-target">
          Compute Utility
        </button>
        {utilResult && (
          <div className="space-y-2">
            <div className="text-center">
              <span className="text-3xl font-bold text-amber-600">{utilResult.utility?.toFixed(4)}</span>
              <span className="text-xs text-gray-400 ml-2">/ ~1.0</span>
            </div>
            {radarData.length > 0 && (
              <ResponsiveContainer width="100%" height={180}>
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10, fill: '#64748b' }} />
                  <Radar dataKey="val" fill="#f59e0b" fillOpacity={0.3} stroke="#f59e0b" strokeWidth={2} />
                </RadarChart>
              </ResponsiveContainer>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs text-gray-500">
              {Object.entries(utilResult.components || {}).map(([k, v]) => (
                <div key={k} className="flex justify-between px-2 py-1.5 bg-gray-50 rounded-lg">
                  <span>{k.replace(/_/g, ' ')}</span>
                  <span className="text-gray-800 font-semibold">{(+v).toFixed(4)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-amber-700">
          <Swords size={16} />
          <span className="text-sm font-bold">2. Minimax + Alpha-Beta Pruning</span>
        </div>
        <div>
          <div className="flex justify-between items-center mb-1">
            <div className="text-xs font-medium text-gray-500 block">Depth Limit: {depthLimit}</div>
          </div>
          <input id="co4-depth" aria-label="Depth limit" type="range" min={2} max={6} value={depthLimit} onChange={e => setDepthLimit(+e.target.value)} className="w-full accent-amber-500" />
        </div>
        <button onClick={runMinimax} disabled={loading || !hasRoute} className="btn-primary w-full touch-target">
          Run Minimax
        </button>
        {minimaxResult && (
          <div className="space-y-2 text-xs">
            <div className="bg-amber-50 rounded-lg px-3 py-2 space-y-1">
              <div className="flex justify-between"><span className="text-gray-500">Minimax Value</span><span className="font-bold text-amber-700">{minimaxResult.minimax_value}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Best First Choice</span><span className="font-semibold text-gray-800">{minimaxResult.optimal_first_choice}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-1 text-gray-500">
              {[
                { label: 'Evaluated', value: minimaxResult.nodes_evaluated },
                { label: 'Pruned', value: minimaxResult.nodes_pruned },
                { label: 'Prune Ratio', value: `${(minimaxResult.pruning_ratio * 100).toFixed(1)}%` },
                { label: 'Runtime', value: `${minimaxResult.runtime_ms} ms` },
              ].map(s => (
                <div key={s.label} className="flex justify-between px-2 py-1.5 bg-gray-50 rounded-lg">
                  <span>{s.label}</span><span className="font-semibold text-gray-700">{s.value}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-amber-700">
          <CloudRain size={16} />
          <span className="text-sm font-bold">3. Expected Utility (Weather Uncertainty)</span>
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium text-gray-500 mb-1">
            <span>Probability of Rain: {(rainProb * 100).toFixed(0)}%</span>
            <span>Sunny: {((1 - rainProb) * 100).toFixed(0)}%</span>
          </div>
          <input id="co4-rain" aria-label="Probability of rain" type="range" min={0} max={1} step={0.05} value={rainProb} onChange={e => setRainProb(+e.target.value)} className="w-full accent-amber-500" />
          <div className="flex justify-between text-[10px] text-gray-400 mt-0.5"><span>Sunny</span><span>Rainy</span></div>
        </div>
        <button onClick={runEU} disabled={loading || !hasRoute} className="btn-primary w-full touch-target">
          Compute Expected Utility
        </button>
        {euResult && (
          <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <div className="min-w-[480px]">
              <div className="grid grid-cols-5 gap-2 text-[10px] text-gray-400 font-semibold uppercase tracking-wider border-b border-gray-100 pb-1.5 mb-1">
                <div className="text-left">Attraction</div>
                <div className="text-right">U(sunny)</div>
                <div className="text-right">U(rain)</div>
                <div className="text-right">EU</div>
                <div className="text-right">OK?</div>
              </div>
              {(euResult.results || []).map((r, i) => (
                <div key={i} className="grid grid-cols-5 gap-2 text-xs py-1.5 border-b border-gray-50">
                  <div className="text-left truncate">{r.name}</div>
                  <div className="text-right">{r.utility_sunny?.toFixed(3)}</div>
                  <div className="text-right">{r.utility_rain?.toFixed(3)}</div>
                  <div className="text-right font-semibold text-amber-600">{r.expected_utility?.toFixed(3)}</div>
                  <div className="text-right">{r.recommended ? '✅' : '❌'}</div>
                </div>
              ))}
              <div className="grid grid-cols-5 gap-2 text-xs py-2 font-bold border-t border-gray-200 text-amber-700 bg-amber-50/50 rounded-lg mt-1 px-2">
                <div className="text-left pl-1">Total Expected Utility</div>
                <div className="text-right"></div>
                <div className="text-right"></div>
                <div className="text-right pr-1">{((euResult.results || []).reduce((acc, r) => acc + (r.expected_utility || 0), 0)).toFixed(3)}</div>
                <div className="text-right"></div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2 text-amber-700">
          <Users size={16} />
          <span className="text-sm font-bold">4. Multi-Agent Negotiation</span>
        </div>
        <p className="text-xs text-gray-500">
          Simulates conflicting tourist preferences. Calculates Nash Bargaining Solution across candidate routes.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {[
            { name: 'Alice (Backpacker)', desc: 'High weight on Cost. Prefers Nature.', color: 'bg-blue-50 border-blue-100 text-blue-700', emoji: '🎒' },
            { name: 'Bob (Luxury Historian)', desc: 'High weight on Ratings & History.', color: 'bg-purple-50 border-purple-100 text-purple-700', emoji: '📸' },
            { name: 'Charlie (Impatient)', desc: 'High weight on Fast Travel & Entertainment.', color: 'bg-green-50 border-green-100 text-green-700', emoji: '⏱' },
          ].map(p => (
            <div key={p.name} className={`${p.color} border rounded-lg p-2.5 text-[10px] md:text-xs`}>
              <p className="font-bold">{p.emoji} {p.name}</p>
              <p className="mt-0.5 opacity-80">{p.desc}</p>
            </div>
          ))}
        </div>

        <button onClick={runNegotiation} disabled={loading} className="btn-primary w-full touch-target">
          Generate Routes & Run Negotiation
        </button>
        {negResult && (
          <div className="mt-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
            <div className="min-w-[400px]">
              <div className="grid grid-cols-4 gap-2 text-[10px] text-gray-400 font-semibold uppercase tracking-wider border-b border-gray-100 pb-1.5 mb-1.5">
                <div className="text-left">Route</div>
                {negResult.agents.map(a => <div key={a} className="text-center">{a.split(' ')[0]}</div>)}
                <div className="text-right">Nash Product</div>
              </div>
              {negResult.negotiated_routes.map((r, i) => (
                <div key={i} className={`grid grid-cols-4 gap-2 text-xs py-2 border-b border-gray-50 ${i === 0 ? 'bg-indigo-50/50' : ''}`}>
                  <div className="font-medium">{r.algorithm}{i === 0 && <span className="ml-1.5 text-[10px] bg-indigo-500 text-white px-1.5 py-0.5 rounded">WINNER</span>}</div>
                  {negResult.agents.map(a => (
                    <div key={a} className="text-center">{r.scores[a]?.toFixed(2)}</div>
                  ))}
                  <div className="text-right font-bold text-indigo-700">{r.nash_product?.toFixed(4)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="card p-4">
        <button type="button" onClick={() => setShowHowItWorks(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-sm font-bold text-gray-700 touch-target min-h-[44px]">
          <span>How does this work?</span>
          <ChevronDown size={16} className={`shrink-0 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`} />
        </button>
        <div className={showHowItWorks ? 'mt-3 space-y-3' : 'hidden'}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{MODULES.co4.tech}</p>
          <div className="co-banner bg-amber-50 border-amber-200 text-amber-800">
            <strong>Decision Theory</strong> — Utility function U(route) combines rating,
            cost efficiency, time efficiency, category preference, and crowd penalty.
            Minimax models tourist (MAX) vs. nature (MIN). Alpha-Beta pruning cuts
            irrelevant branches. Expected utility handles weather uncertainty.
          </div>
          <div className="co-banner bg-amber-50 border-amber-200 text-amber-800">
            <strong>Minimax</strong> — Tourist (MAX) selects best attraction vs. Nature (MIN)
            that disrupts with crowds/weather.
          </div>
          <div className="co-banner bg-amber-50 border-amber-200 text-amber-800">
            <strong>Expected Utility</strong> — EU = P(sunny) · U(sunny) + P(rain) · U(rain).
            Uses Bayesian probability from {MODULES.co5.label}.
          </div>
        </div>
      </div>
    </PageLayout>
  )
}
