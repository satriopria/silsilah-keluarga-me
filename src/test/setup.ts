import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Mock CapacitorSQLite
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {
    initWebStore: vi.fn().mockResolvedValue(undefined),
    createConnection: vi.fn().mockResolvedValue({
      open: vi.fn().mockResolvedValue(undefined),
      execute: vi.fn().mockResolvedValue({}),
      query: vi.fn().mockResolvedValue({ values: [] }),
      run: vi.fn().mockResolvedValue({ changes: { changes: 1 } }),
      close: vi.fn().mockResolvedValue(undefined),
    }),
    retrieveConnection: vi.fn().mockResolvedValue({
      open: vi.fn().mockResolvedValue(undefined),
      execute: vi.fn().mockResolvedValue({}),
      query: vi.fn().mockResolvedValue({ values: [] }),
      run: vi.fn().mockResolvedValue({ changes: { changes: 1 } }),
      close: vi.fn().mockResolvedValue(undefined),
    }),
  },
}));

// Mock Capacitor Core
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: vi.fn().mockReturnValue('web'),
  },
}));

// Mock family-chart
vi.mock('family-chart', () => ({
  createChart: vi.fn().mockReturnValue({
    setOrientationVertical: vi.fn(),
    setOrientationHorizontal: vi.fn(),
    setCardYSpacing: vi.fn(),
    setCardXSpacing: vi.fn(),
    setTransitionTime: vi.fn(),
    setAncestryDepth: vi.fn(),
    setProgenyDepth: vi.fn(),
    setShowSiblingsOfMain: vi.fn(),
    setSingleParentEmptyCard: vi.fn(),
    setPersonDropdown: vi.fn(),
    updateData: vi.fn(),
    updateMainId: vi.fn(),
    updateTree: vi.fn(),
  }),
  formatData: vi.fn((data) => data),
}));