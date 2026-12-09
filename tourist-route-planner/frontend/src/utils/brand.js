// Central product branding + user-friendly terminology.
// Internal AI modules keep their academic names (CO1–CO6) in code, routes and
// trace keys; only user-facing labels come from here.

export const BRAND_NAME = 'YatraAI';
export const BRAND_TAGLINE = 'AI Travel Planner for India';
export const BRAND_FULL_TITLE = `${BRAND_NAME} — ${BRAND_TAGLINE}`;

// Friendly labels for the six internal AI modules (CO1–CO6).
// `tech` is shown in the optional "How does this work?" sections.
export const MODULES = {
  co1: {
    path: '/co1',
    label: 'Smart Planner',
    tech: 'Intelligent agent · PEAS · Environment types · Knowledge rules',
    short: 'Agent',
  },
  co2: {
    path: '/co2',
    label: 'Route Finder',
    tech: 'Search algorithms · BFS · DFS · UCS · A* · Greedy · IDA*',
    short: 'Search',
  },
  co3: {
    path: '/co3',
    label: 'Smart Schedule',
    tech: 'Constraint satisfaction · Backtracking · AC-3 · MRV · LCV · Min-Conflicts',
    short: 'CSP',
  },
  co4: {
    path: '/co4',
    label: 'Best Choice',
    tech: 'Decision theory · Utility · Minimax · Expected utility · Negotiation',
    short: 'Decision',
  },
  co5: {
    path: '/co5',
    label: 'Smart Recommendations',
    tech: 'Probabilistic reasoning · Bayes · Bayesian network · HMM · Sensor fusion',
    short: 'Probabilistic',
  },
  co6: {
    path: '/co6',
    label: 'AI Travel Planner',
    tech: 'Hybrid pipeline · Agent → Search → CSP → Probabilistic → Decision → Ethics',
    short: 'Hybrid',
  },
};

export const MODULE_KEYS = Object.keys(MODULES);
