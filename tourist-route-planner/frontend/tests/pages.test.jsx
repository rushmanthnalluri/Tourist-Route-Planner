import React from 'react';
import { render, act, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import CO1Page from '../src/pages/CO1Page.jsx';
import CO2Page from '../src/pages/CO2Page.jsx';
import CO3Page from '../src/pages/CO3Page.jsx';
import CO4Page from '../src/pages/CO4Page.jsx';
import CO5Page from '../src/pages/CO5Page.jsx';
import CO6Page from '../src/pages/CO6Page.jsx';
import HomePage from '../src/pages/HomePage.jsx';

import { useApp } from '../src/context/AppContext';
import { MemoryRouter } from 'react-router-dom';
import { api } from '../src/utils/api.js';

global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Shared, mutable context state for the HomePage multi-city trip flow — the
// useApp mock below reads it fresh on every render.
const shared = vi.hoisted(() => ({ tripPlan: null }));

vi.mock('../src/utils/api.js', () => ({
  api: {
    getAttractions: vi.fn().mockResolvedValue([]),
    getGraph: vi.fn().mockResolvedValue({}),
    getCities: vi.fn().mockResolvedValue([]),
    getStates: vi.fn().mockResolvedValue([]),
    runSearch: vi.fn(),
    compareSearch: vi.fn(),
    scheduleCSP: vi.fn(),
    computeUtility: vi.fn(),
    runMinimax: vi.fn(),
    expectedUtility: vi.fn(),
    bayesUpdate: vi.fn(),
    infer: vi.fn(),
    hmmTrack: vi.fn(),
    hybridPlan: vi.fn(),
    planTrip: vi.fn()
  }
}));

vi.mock('react-leaflet', () => {
  const React = require('react');
  const div = (props) => React.createElement('div', props, props.children);
  return {
    MapContainer: div, TileLayer: div, Marker: div, Popup: div, Polyline: div,
    useMap: () => ({ setView: vi.fn(), fitBounds: vi.fn() }),
    useMapEvents: vi.fn()
  };
});

vi.mock('../src/context/AppContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useApp: () => ({
      attractions: [{id: 1, name: 'Charminar', category: 'historical', lat: 17, lng: 78}], 
      startId: 1, goalIds: [1], routePath: [1],
      loading: false, statusMsg: 'Ready', setStartId: vi.fn(), toggleGoalId: vi.fn(),
      toggleGoal: vi.fn(), handleMapPick: vi.fn(), mapPickActive: false, addCustomPlace: vi.fn(),
      startMapPick: vi.fn(), cancelMapPick: vi.fn(), setStatus: vi.fn(), setLoading: vi.fn(),
      routingPayload: vi.fn((extra = {}) => ({ start_id: 1, goal_ids: [1], ...extra })),
      removeCustomPlace: vi.fn(),
      resolveRoutingId: vi.fn((id) => id),
      resolveRoutingIds: vi.fn((ids) => ids),
      cities: [
        { key: 'hyderabad', name: 'Hyderabad', state: 'Telangana', center_lat: 17.38, center_lng: 78.48, attraction_count: 1 },
        { key: 'jaipur', name: 'Jaipur', state: 'Rajasthan', center_lat: 26.91, center_lng: 75.79, attraction_count: 1 }
      ],
      states: ['Telangana'],
      selectedCity: 'hyderabad',
      setSelectedCity: vi.fn(),
      setGoalIds: vi.fn(),
      tripPlan: shared.tripPlan,
      setTripPlan: (p) => { shared.tripPlan = p }
    })
  };
});

const Wrap = ({ children }) => (
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{children}</MemoryRouter>
);

describe('Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shared.tripPlan = null;
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders CO1Page', async () => {
    render(<CO1Page />, { wrapper: Wrap });
    expect(screen.getByText('Smart Planner')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Environment Types'));
    fireEvent.click(screen.getByText('Knowledge Repr.'));
    fireEvent.click(screen.getByText('Problem Formulation'));
  }, 10000);

  it('renders CO2Page', async () => {
    api.runSearch.mockResolvedValue({ success: true, path: [1], trace: [{step:1}] });
    api.compareSearch.mockResolvedValue({ comparison: { BFS: { nodes_expanded: 1, runtime_ms: 1, total_distance_km: 1, success: true } } });
    render(<CO2Page />, { wrapper: Wrap });
    expect(screen.getByText('Route Finder')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText('DFS')); });
    await act(async () => { fireEvent.click(screen.getByText('Time')); });
    await act(async () => { fireEvent.change(screen.getAllByRole('spinbutton')[0], { target: { value: '100' } }); });
    await act(async () => { fireEvent.click(screen.getByText('Run Search')); });
    
    await act(async () => { fireEvent.click(screen.getByText('Compare All')); });
    
    api.runSearch.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Run Search')); });
    api.compareSearch.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Compare All')); });
  });

  it('renders CO3Page', async () => {
    api.scheduleCSP.mockResolvedValue({ success: true, schedule: [{time:'9:00', name:'A'}] });
    render(<CO3Page />, { wrapper: Wrap });
    expect(screen.getByText('Smart Schedule')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Min-Conflicts'));
    await act(async () => { fireEvent.click(screen.getByText('Schedule Attractions')); });
    
    api.scheduleCSP.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Schedule Attractions')); });
  });

  it('renders CO4Page', async () => {
    api.computeUtility.mockResolvedValue({ utility: 0.8, components: {a:1} });
    api.runMinimax.mockResolvedValue({ trace: [], minimax_value: 0.5, optimal_first_choice: 'A' });
    api.expectedUtility.mockResolvedValue({ results: [{name: 'A', expected_utility: 0.5, recommended: true}] });
    
    render(<CO4Page />, { wrapper: Wrap });
    expect(screen.getByText('Best Choice')).toBeInTheDocument();
    fireEvent.click(screen.getByText('historical'));
    await act(async () => { fireEvent.click(screen.getByText('Compute Expected Utility')); });
    await act(async () => { fireEvent.click(screen.getByText('Compute Utility')); });
    await act(async () => { fireEvent.click(screen.getByText('Run Minimax')); });

    api.computeUtility.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Compute Utility')); });
    api.runMinimax.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Run Minimax')); });
    api.expectedUtility.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Compute Expected Utility')); });
  });

  it('renders CO5Page', async () => {
    api.bayesUpdate.mockResolvedValue({ crowd_prob: 0.8, crowd_level: 'High' });
    api.infer.mockResolvedValue({ satisfaction_prob: 0.9, details: {} });
    api.hmmTrack.mockResolvedValue({ trace: [], most_likely_state: 'moving', state_probs: {} });

    render(<CO5Page />, { wrapper: Wrap });
    expect(screen.getByText('Smart Recommendations')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText('Run Bayes Update')); });
    await act(async () => { fireEvent.click(screen.getByText('Infer Satisfaction')); });
    await act(async () => { fireEvent.click(screen.getByText(/Track Tourist State/)); });
    
    fireEvent.click(screen.getByText('gps moving'));
    
    api.bayesUpdate.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Run Bayes Update')); });
    api.infer.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Infer Satisfaction')); });
    api.hmmTrack.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText(/Track Tourist State/)); });
  });

  it('renders CO6Page', async () => {
    api.hybridPlan.mockResolvedValue({ 
      co2_search: { path: [1] },
      co3_csp: { schedule: [] },
      co5_prob: { inference: { satisfaction_prob: 0.9 } },
      co4_decision: { minimax_result: { minimax_value: 0.8 } },
      co6_ethics: { passed: true, checks: [] },
      total_runtime_ms: 10
    });
    render(<CO6Page />, { wrapper: Wrap });
    expect(screen.getByText('AI Travel Planner')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText('Run Full Hybrid Pipeline')); });
    
    api.hybridPlan.mockRejectedValue(new Error('err'));
    await act(async () => { fireEvent.click(screen.getByText('Run Full Hybrid Pipeline')); });
  });

  it('renders HomePage', async () => {
    render(<HomePage />, { wrapper: Wrap });

    expect(screen.getAllByText(/YatraAI/i)[0]).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Search attractions/i), { target: { value: 'charminar' } });
    
    await act(async () => { fireEvent.click(screen.getByText('Add custom place')); });
    fireEvent.change(screen.getByPlaceholderText('Place name'), { target: { value: 'MyPlace' } });
    fireEvent.change(screen.getByPlaceholderText('Latitude'), { target: { value: '17.1' } });
    fireEvent.change(screen.getByPlaceholderText('Longitude'), { target: { value: '78.1' } });
    await act(async () => { fireEvent.click(screen.getByText('Save place')); });

    await act(async () => { fireEvent.click(screen.getByText('Add custom place')); });
    fireEvent.change(screen.getByPlaceholderText('Place name'), { target: { value: '' } });
    await act(async () => { fireEvent.click(screen.getByText('Save place')); });
    
    fireEvent.change(screen.getByPlaceholderText('Place name'), { target: { value: 'MyPlace' } });
    fireEvent.change(screen.getByPlaceholderText('Latitude'), { target: { value: 'invalid' } });
    await act(async () => { fireEvent.click(screen.getByText('Save place')); });

    await act(async () => { fireEvent.click(screen.getByText('Pick on map')); });

    await act(async () => { fireEvent.click(screen.getByText('Plan My Trip')); });
  });

  it('plans a multi-city trip from HomePage', async () => {
    api.planTrip.mockResolvedValue({
      success: true,
      cities: ['hyderabad', 'jaipur'],
      city_names: ['Hyderabad', 'Jaipur'],
      days: [
        { day: 1, city: 'hyderabad', city_name: 'Hyderabad', schedule: { morning: [{ attraction_id: 1, name: 'Charminar' }], afternoon: [], evening: [] }, note: null },
        { day: 2, city: 'jaipur', city_name: 'Jaipur', schedule: { morning: [{ attraction_id: 9, name: 'Hawa Mahal' }], afternoon: [], evening: [] }, note: null }
      ],
      legs: [{ from_city: 'hyderabad', to_city: 'jaipur', from_name: 'Hyderabad', to_name: 'Jaipur', distance_km: 240, mode: 'train', duration_min: 240, est_cost_inr: 600 }],
      total_est_cost_inr: 2400,
      total_distance_km: 240,
      explanation: 'A balanced two-city trip.',
      failure_reason: null
    });

    render(<HomePage />, { wrapper: Wrap });

    // Add Jaipur as a second city chip (Hyderabad stays the start city).
    fireEvent.click(screen.getByText('Add another city'));
    fireEvent.change(screen.getByLabelText('Add city'), { target: { value: 'jaipur' } });
    expect(screen.getByText('Jaipur')).toBeInTheDocument();

    await act(async () => { fireEvent.click(screen.getByText('Plan My Trip')); });

    console.log('DEBUG shared.tripPlan:', JSON.stringify(shared.tripPlan)?.slice(0, 80));
    console.log('DEBUG planTrip calls:', JSON.stringify(api.planTrip.mock.calls));
    await act(async () => {});
    fireEvent.change(screen.getByPlaceholderText(/Search attractions/i), { target: { value: 'x' } });
    console.log('DEBUG has Your Trip:', !!screen.queryByText('Your Trip'));
    expect(api.planTrip).toHaveBeenCalledWith(expect.objectContaining({
      cities: ['hyderabad', 'jaipur'],
      start_city: 'hyderabad'
    }));

    // The trip card renders the intercity leg and one block per day.
    expect(await screen.findByText((_, el) => el?.textContent === 'Hyderabad → Jaipur · 240 km · train · ~4h · ~₹600 est.')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === 'Day 1 — Hyderabad')).toBeInTheDocument();
    expect(screen.getByText((_, el) => el?.textContent === 'Day 2 — Jaipur')).toBeInTheDocument();
    expect(screen.getByText('Hawa Mahal')).toBeInTheDocument();
    expect(screen.getByText('A balanced two-city trip.')).toBeInTheDocument();
  });
});
