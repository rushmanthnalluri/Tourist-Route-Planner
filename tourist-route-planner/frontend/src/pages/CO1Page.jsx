import React, { useState, useMemo } from 'react'
import PageLayout from '../components/PageLayout'
import { useApp } from '../context/AppContext'
import { MODULES } from '../utils/brand'
import { ChevronDown } from 'lucide-react'

const ENV_BADGES = {
  PARTIALLY_OBSERVABLE: 'bg-yellow-100 text-yellow-700',
  STOCHASTIC: 'bg-red-100 text-red-700',
  SEQUENTIAL: 'bg-blue-100 text-blue-700',
  DYNAMIC: 'bg-orange-100 text-orange-700',
  DISCRETE: 'bg-green-100 text-green-700',
  SINGLE: 'bg-gray-100 text-gray-600',
}

const PEAS_DATA = {
  Performance: [
    'Maximize total attraction rating covered',
    'Minimize total travel cost (INR)',
    'Minimize total travel + visit time',
    'Maximize category preference match',
    'Minimize crowd exposure (if avoid_crowds=True)',
  ],
  // The city/attraction-count line is prepended dynamically at render time.
  Environment: [
    'Road network with weighted edges (km, time, cost)',
    'Dynamic crowd levels varying by time of day',
    'Weather conditions (sunny / cloudy / rainy)',
    'Tourist budget & time constraints',
  ],
  Actuators: [
    'Route planner — selects next attraction',
    'Schedule generator — assigns time slots',
    'Itinerary formatter — human-readable plan',
    'Alert system — warns on budget/time overrun',
  ],
  Sensors: [
    'GPS module — current location (lat/lng)',
    'Clock — current time of day (24h)',
    'Budget tracker — remaining INR',
    'Crowd sensor — estimated crowd level',
    'Weather API — current conditions',
  ],
}

const ENV_TYPES = [
  { label: 'Observability', value: 'PARTIALLY OBSERVABLE', badge: 'bg-yellow-100 text-yellow-700', why: 'Crowd levels and exact travel times are uncertain until visited.' },
  { label: 'Determinism', value: 'STOCHASTIC', badge: 'bg-red-100 text-red-700', why: 'Traffic, weather, and crowds are stochastic — same action → different outcomes.' },
  { label: 'Episodic', value: 'SEQUENTIAL', badge: 'bg-blue-100 text-blue-700', why: 'Each visit decision affects future budget, time, and visited set.' },
  { label: 'Dynamism', value: 'DYNAMIC', badge: 'bg-orange-100 text-orange-700', why: 'Crowds and traffic change while the agent is deliberating.' },
  { label: 'Discreteness', value: 'DISCRETE', badge: 'bg-green-100 text-green-700', why: 'Finite set of attractions and time slots.' },
  { label: 'Agents', value: 'SINGLE AGENT', badge: 'bg-gray-100 text-gray-600', why: `Single tourist agent. ${MODULES.co4.label} adds adversarial weather as a second player.` },
]

const KNOWLEDGE_TYPES = [
  // Graph description is built dynamically at render time (attraction count).
  { type: 'Graph', desc: '', color: 'bg-blue-50 border-blue-200' },
  { type: 'Rule-based', desc: `IF-THEN rules: e.g. "IF budget > 80% spent THEN prefer free attractions". Fires at each state (${MODULES.co1.label}).`, color: 'bg-amber-50 border-amber-200' },
  { type: 'Constraint', desc: `Hard limits: budget ≤ B, time ≤ T, attraction open, unique visits. Enforced by CSP (${MODULES.co3.label}).`, color: 'bg-emerald-50 border-emerald-200' },
  { type: 'Probabilistic', desc: `Bayesian network CPTs for crowd, weather, satisfaction. Used by probabilistic inference (${MODULES.co5.label}).`, color: 'bg-violet-50 border-violet-200' },
]

const RULES = [
  { name: 'BUDGET_CRITICAL', trigger: 'cost > 80% of budget', advice: 'Prefer free attractions' },
  { name: 'TIME_CRITICAL', trigger: 'time > 75% elapsed', advice: 'Head toward must-visit goals' },
  { name: 'MORNING_RELIGIOUS', trigger: '6:00 ≤ hour < 10:00', advice: 'Ideal time for religious sites' },
  { name: 'AVOID_AFTERNOON_CROWDS', trigger: 'avoid_crowds=True & 12–16h', advice: 'Prefer indoor museums' },
  { name: 'CLOSING_SOON', trigger: 'goal closes within 1 hour', advice: 'Prioritize immediately' },
]

export default function CO1Page() {
  const { startId, attractions, cities, selectedCity } = useApp()
  const [activeTab, setActiveTab] = useState('peas')
  const [showHowItWorks, setShowHowItWorks] = useState(false)

  // Defensive: cities/selectedCity may be unavailable — fall back to Hyderabad/25.
  const attractionCount = Array.isArray(attractions) && attractions.length > 0 ? attractions.length : 25
  const cityName = useMemo(() => {
    const list = Array.isArray(cities) ? cities : []
    const city = list.find(c => c && (c.key === selectedCity || c.id === selectedCity))
    return city?.name || city?.display_name || city?.label || 'Hyderabad'
  }, [cities, selectedCity])

  const peasData = useMemo(() => ({
    ...PEAS_DATA,
    Environment: [
      `${attractionCount} ${cityName} tourist attraction${attractionCount === 1 ? '' : 's'} (graph nodes)`,
      ...PEAS_DATA.Environment,
    ],
  }), [attractionCount, cityName])

  const knowledgeTypes = useMemo(() => KNOWLEDGE_TYPES.map(k => (
    k.type === 'Graph'
      ? { ...k, desc: `Attraction graph: ${attractionCount} nodes, edges with (road_km, time_min, cost_inr). Used by all search algorithms (${MODULES.co2.label}).` }
      : k
  )), [attractionCount])

  const tabs = [
    { id: 'peas', label: 'PEAS Model' },
    { id: 'env', label: 'Environment Types' },
    { id: 'know', label: 'Knowledge Repr.' },
    { id: 'state', label: 'Problem Formulation' },
  ]

  return (
    <PageLayout title={MODULES.co1.label} subtitle="Keeps an eye on your budget, time and crowds while you explore" accentClass="text-gray-700">
      <div className="card p-4">
        <p className="text-sm text-gray-700 leading-relaxed">
          Smart Planner is the brain of your trip. It knows where you are, what you still
          want to see, and how much time and money you have left — and adjusts the plan
          when conditions change.
        </p>
      </div>

      <div className="card p-4">
        <button type="button" onClick={() => setShowHowItWorks(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-sm font-bold text-gray-700 touch-target min-h-[44px]">
          <span>How does this work?</span>
          <ChevronDown size={16} className={`shrink-0 transition-transform ${showHowItWorks ? 'rotate-180' : ''}`} />
        </button>
        <div className={showHowItWorks ? 'mt-3 space-y-3' : 'hidden'}>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">{MODULES.co1.tech}</p>

          <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
            {tabs.map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                className={`flex-1 py-2.5 text-xs md:text-sm font-medium rounded-lg transition-colors touch-target min-h-[44px]
                  ${activeTab === t.id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'peas' && (
            <div className="space-y-3">
              <div className="co-banner bg-gray-50 border-gray-200 text-gray-700">
                <strong>PEAS</strong> = Performance · Environment · Actuators · Sensors.
                Describes what the Tourist Navigation Agent is trying to do and how it interacts with the world.
              </div>
              {Object.entries(peasData).map(([section, items]) => (
                <div key={section} className="card p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">{section}</p>
                  <ul className="space-y-1.5">
                    {items.map((item, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                        <span className="text-indigo-400 mt-0.5 shrink-0">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'env' && (
            <div className="space-y-3">
              <div className="co-banner bg-gray-50 border-gray-200 text-gray-700">
                The tourist navigation environment is classified on <strong>6 dimensions</strong>.
                Each classification affects which AI techniques are most appropriate.
              </div>
              {ENV_TYPES.map(e => (
                <div key={e.label} className="card p-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                    <div className="sm:w-28 shrink-0">
                      <p className="text-xs font-semibold text-gray-500">{e.label}</p>
                      <span className={`badge mt-1 ${e.badge}`}>{e.value}</span>
                    </div>
                    <p className="text-sm text-gray-600">{e.why}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'know' && (
            <div className="space-y-3">
              <div className="co-banner bg-gray-50 border-gray-200 text-gray-700">
                The system uses <strong>4 forms of knowledge representation</strong> — each suited to a different type of reasoning.
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {knowledgeTypes.map(k => (
                  <div key={k.type} className={`rounded-xl border p-4 ${k.color}`}>
                    <p className="text-sm font-bold text-gray-800">{k.type}</p>
                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">{k.desc}</p>
                  </div>
                ))}
              </div>

              <div className="card p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-3">Rule Base</p>
                <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
                  <div className="min-w-[360px]">
                    <div className="grid grid-cols-3 gap-2 text-[10px] text-gray-400 font-semibold uppercase tracking-wider border-b border-gray-100 pb-1.5 mb-1.5">
                      <div>Rule</div>
                      <div>Trigger Condition</div>
                      <div>Advice</div>
                    </div>
                    {RULES.map(r => (
                      <div key={r.name} className="grid grid-cols-3 gap-2 text-xs py-1.5 border-b border-gray-50">
                        <div className="font-mono text-indigo-600">{r.name}</div>
                        <div className="text-gray-600">{r.trigger}</div>
                        <div className="text-gray-700 font-medium">{r.advice}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'state' && (
            <div className="space-y-3">
              <div className="co-banner bg-gray-50 border-gray-200 text-gray-700">
                Formal problem definition used by all search and planning modules.
              </div>
              {[
                { label: 'State', color: 'bg-blue-50 border-blue-200 text-blue-800', content: 'TouristState(current_id, visited: tuple, time_elapsed_min, cost_spent, day_hour)\nHashable via (current_id, visited) for closed-set membership.' },
                { label: 'Initial State', color: 'bg-gray-50 border-gray-200 text-gray-700', content: `current_id=${startId}, visited=(${startId},), time=0, cost=0, hour=9.0` },
                { label: 'Actions', color: 'bg-indigo-50 border-indigo-200 text-indigo-800', content: 'Move(from_id → to_id) — precondition: destination open, budget OK, time OK, not already visited.' },
                { label: 'Transition Model', color: 'bg-emerald-50 border-emerald-200 text-emerald-800', content: 'T(state, action) → new_state\nnew visited = old visited + (to_id,)\nnew time = old time + travel_min + visit_duration\nnew cost = old cost + travel_fare + entry_fee' },
                { label: 'Goal Test', color: 'bg-amber-50 border-amber-200 text-amber-800', content: 'All goal_ids ⊆ visited' },
                { label: 'Step Cost', color: 'bg-rose-50 border-rose-200 text-rose-800', content: 'c(s, a, s′) depends on cost_mode:\ndistance → road_km\ncost → fare_inr + entry_fee_inr\ntime → travel_min + visit_min' },
              ].map(({ label, color, content }) => (
                <div key={label} className={`rounded-xl border p-4 ${color}`}>
                  <p className="text-xs font-bold uppercase tracking-wider mb-2">{label}</p>
                  <pre className="text-xs whitespace-pre-wrap font-mono leading-relaxed">{content}</pre>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageLayout>
  )
}
