import type React from 'react';
import { create } from 'zustand';

interface PortalEntry {
  id: string;
  node: React.ReactNode;
}

interface BottomSheetPortalStore {
  entries: PortalEntry[];
  mount: (id: string, node: React.ReactNode) => void;
  unmount: (id: string) => void;
}

export const useBottomSheetPortalStore = create<BottomSheetPortalStore>((set) => ({
  entries: [],
  mount: (id, node) =>
    set((state) => {
      const idx = state.entries.findIndex((e) => e.id === id);
      if (idx === -1) {
        return { entries: [...state.entries, { id, node }] };
      }
      const next = [...state.entries];
      next[idx] = { id, node };
      return { entries: next };
    }),
  unmount: (id) =>
    set((state) => {
      const next = state.entries.filter((e) => e.id !== id);
      return next.length === state.entries.length ? state : { entries: next };
    }),
}));
