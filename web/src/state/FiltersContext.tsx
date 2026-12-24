import React, {createContext, useCallback, useContext, useMemo, useState} from 'react';
import type {ReactNode} from 'react';
import type {ColoringMode, FiltersState} from '../types';

interface FiltersContextValue {
  filters: FiltersState;
  togglePeriode: (periode: string) => void;
  toggleType: (type: string) => void;
  togglePays: (pays: string) => void;
  setColorMode: (mode: ColoringMode) => void;
  reset: () => void;
  applyFilters: (patch: Partial<FiltersState>) => void;
}

const DEFAULT_FILTERS: FiltersState = {
  periodes: [],
  types: [],
  pays: [],
  colorMode: 'type',
};

const FiltersContext = createContext<FiltersContextValue | undefined>(undefined);

function toggleInArray(arr: string[], value: string): string[] {
  return arr.includes(value) ? arr.filter((v) => v !== value) : [...arr, value];
}

export function FiltersProvider({children}: {children: ReactNode}) {
  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);

  const togglePeriode = useCallback((periode: string) => {
    setFilters((f) => ({...f, periodes: toggleInArray(f.periodes, periode)}));
  }, []);

  const toggleType = useCallback((type: string) => {
    setFilters((f) => ({...f, types: toggleInArray(f.types, type)}));
  }, []);

  const togglePays = useCallback((pays: string) => {
    setFilters((f) => ({...f, pays: toggleInArray(f.pays, pays)}));
  }, []);

  const setColorMode = useCallback((mode: ColoringMode) => {
    setFilters((f) => ({...f, colorMode: mode}));
  }, []);

  const reset = useCallback(() => setFilters(DEFAULT_FILTERS), []);

  const applyFilters = useCallback((patch: Partial<FiltersState>) => {
    setFilters((f) => ({...f, ...patch}));
  }, []);

  const value = useMemo(
    () => ({
      filters,
      togglePeriode,
      toggleType,
      togglePays,
      setColorMode,
      reset,
      applyFilters,
    }),
    [filters, togglePeriode, toggleType, togglePays, setColorMode, reset, applyFilters]
  );

  return <FiltersContext.Provider value={value}>{children}</FiltersContext.Provider>;
}

export function useFilters(): FiltersContextValue {
  const ctx = useContext(FiltersContext);
  if (!ctx) {
    throw new Error('useFilters doit être utilisé dans un <FiltersProvider>');
  }
  return ctx;
}