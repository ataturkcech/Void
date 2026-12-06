import { create } from 'zustand';

interface NavBarStore {
  navBarVisible: boolean;
  setNavBarVisible: (visible: boolean) => void;
}

export const useNavBarStore = create<NavBarStore>((set) => ({
  navBarVisible: true,
  setNavBarVisible: (visible: boolean) =>
    set((state) => (state.navBarVisible !== visible ? { navBarVisible: visible } : state)),
}));

