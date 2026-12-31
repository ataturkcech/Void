import { create } from 'zustand';
import type { VoidDialogAction } from '../components/ui/VoidDialogModal';

export interface VoidDialogRequest {
  title: string;
  body: string;
  actions: VoidDialogAction[];
  onDismiss?: () => void;
}

interface VoidDialogStoreState {
  current: VoidDialogRequest | null;
  show: (req: VoidDialogRequest) => void;
  close: () => void;
}

export const useVoidDialogStore = create<VoidDialogStoreState>((set) => ({
  current: null,
  show: (req) => set({ current: req }),
  close: () => set({ current: null }),
}));

export function showVoidDialog(req: VoidDialogRequest): void {
  useVoidDialogStore.getState().show(req);
}

export function closeVoidDialog(): void {
  useVoidDialogStore.getState().close();
}
