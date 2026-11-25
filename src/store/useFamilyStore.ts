import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Person } from '../db/database';
import { getAllPersons, getPerson, createPerson, updatePerson, deletePerson, searchPersons, getSpouses, getChildren, getParents, getSiblings, getGenerationStats } from '../db/repository';

interface FamilyState {
  persons: Person[];
  currentPersonId: string | null;
  searchQuery: string;
  searchResults: Person[];
  viewMode: 'tree' | 'list' | 'fan' | 'descendant';
  theme: 'light' | 'dark';
  generationStats: { generation: number; count: number }[];
  isLoading: boolean;
  error: string | null;

  loadAll: () => Promise<void>;
  loadPerson: (id: string) => Promise<Person | null>;
  addPerson: (data: Omit<Person, 'id' | 'createdAt' | 'updatedAt'>) => Promise<Person>;
  editPerson: (id: string, data: Partial<Person>) => Promise<Person | null>;
  removePerson: (id: string) => Promise<void>;
  search: (query: string) => Promise<void>;
  setCurrentPerson: (id: string | null) => void;
  setViewMode: (mode: 'tree' | 'list' | 'fan' | 'descendant') => void;
  setTheme: (theme: 'light' | 'dark') => void;
  loadStats: () => Promise<void>;
  getSpouses: (id: string) => Promise<Person[]>;
  getChildren: (id: string) => Promise<Person[]>;
  getParents: (id: string) => Promise<{ father?: Person; mother?: Person }>;
  getSiblings: (id: string) => Promise<Person[]>;
  clearError: () => void;
}

export const useFamilyStore = create<FamilyState>()(
  persist(
    (set) => ({
      persons: [],
      currentPersonId: null,
      searchQuery: '',
      searchResults: [],
      viewMode: 'tree',
      theme: 'light',
      generationStats: [],
      isLoading: false,
      error: null,

      loadAll: async () => {
        set({ isLoading: true, error: null });
        try {
          const persons = await getAllPersons();
          set({ persons, isLoading: false });
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat data', isLoading: false });
        }
      },

      loadPerson: async (id) => {
        try {
          return await getPerson(id);
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat person' });
          return null;
        }
      },

      addPerson: async (data) => {
        set({ isLoading: true, error: null });
        try {
          const person = await createPerson(data);
          set((state) => ({ persons: [...state.persons, person], isLoading: false }));
          return person;
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal menambah person', isLoading: false });
          throw error;
        }
      },

      editPerson: async (id, data) => {
        set({ isLoading: true, error: null });
        try {
          const person = await updatePerson(id, data);
          if (person) {
            set((state) => ({
              persons: state.persons.map(p => p.id === id ? person : p),
              isLoading: false
            }));
          }
          return person;
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal mengedit person', isLoading: false });
          return null;
        }
      },

      removePerson: async (id) => {
        set({ isLoading: true, error: null });
        try {
          await deletePerson(id);
          set((state) => ({
            persons: state.persons.filter(p => p.id !== id),
            currentPersonId: state.currentPersonId === id ? null : state.currentPersonId,
            isLoading: false
          }));
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal menghapus person', isLoading: false });
        }
      },

      search: async (query) => {
        set({ searchQuery: query });
        if (!query.trim()) {
          set({ searchResults: [] });
          return;
        }
        try {
          const results = await searchPersons(query);
          set({ searchResults: results });
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal mencari' });
        }
      },

      setCurrentPerson: (id) => set({ currentPersonId: id }),

      setViewMode: (mode) => set({ viewMode: mode }),
      setTheme: (theme) => set({ theme }),

      loadStats: async () => {
        try {
          const stats = await getGenerationStats();
          set({ generationStats: stats });
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat statistik' });
        }
      },

      getSpouses: async (id) => {
        try {
          return await getSpouses(id);
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat pasangan' });
          return [];
        }
      },

      getChildren: async (id) => {
        try {
          return await getChildren(id);
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat anak' });
          return [];
        }
      },

      getParents: async (id) => {
        try {
          return await getParents(id);
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat orang tua' });
          return {};
        }
      },

      getSiblings: async (id) => {
        try {
          return await getSiblings(id);
        } catch (error) {
          set({ error: error instanceof Error ? error.message : 'Gagal memuat saudara' });
          return [];
        }
      },

      clearError: () => set({ error: null })
    }),
    {
      name: 'family-store',
      partialize: (state) => ({
        currentPersonId: state.currentPersonId,
        viewMode: state.viewMode,
        theme: state.theme
      })
    }
  )
);