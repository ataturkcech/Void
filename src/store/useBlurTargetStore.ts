import type React from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

interface BlurTargetStore {
  blurTarget: React.RefObject<View | null> | undefined;
  setBlurTarget: (ref: React.RefObject<View | null> | undefined) => void;
}

export const useBlurTargetStore = create<BlurTargetStore>((set) => ({
  blurTarget: undefined,
  setBlurTarget: (blurTarget) => set({ blurTarget }),
}));
