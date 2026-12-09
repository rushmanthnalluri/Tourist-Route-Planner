import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import TraceViewer from '../src/components/TraceViewer.jsx';
import NavSidebar from '../src/components/NavSidebar.jsx';

import { MemoryRouter } from 'react-router-dom';
import { AppProvider } from '../src/context/AppProvider';

vi.mock('../src/utils/api.js', () => ({
  api: {
    getAttractions: vi.fn().mockResolvedValue([]),
    getGraph: vi.fn().mockResolvedValue({}),
  }
}));

const Wrap = ({ children }) => (
  <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <AppProvider>
      {children}
    </AppProvider>
  </MemoryRouter>
);

describe('Misc Components', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  describe('TraceViewer', () => {
    it('renders and paginates trace', () => {
      const trace = Array.from({ length: 12 }, (_, i) => ({
        step: i, node: i, f: 1, g: 1, h: 1, queue_len: 1, action: 'expand', open_set: [1]
      }));

      render(<TraceViewer trace={trace} />);
      const buttons = screen.getAllByRole('button');
      if (buttons.length > 0) fireEvent.click(buttons[0]);
      
      render(<TraceViewer trace={[{ step: 1, state: 'x', observation: 'y', belief: {} }]} />);
    });
  });

  describe('NavSidebar', () => {
    it('renders with ok backend', async () => {
      await act(async () => {
        render(<NavSidebar />, { wrapper: Wrap });
      });
      expect(screen.getByText('Home')).toBeInTheDocument();
    });
  });
});
