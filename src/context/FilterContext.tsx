import { createContext, useContext, useState, type ReactNode } from 'react';
import type { Producto } from '../data/productos';

// Tipos de filtros disponibles
export interface Filters {
    formas: string[];
    tamaños: string[];
}

// Tipo del contexto
interface FilterContextType {
    filters: Filters;
    toggleForma: (forma: string) => void;
    toggleTamaño: (tamaño: string) => void;
    clearFilters: () => void;
    applyFilters: (productos: Producto[]) => Producto[];
}

// Estado inicial de filtros
const initialFilters: Filters = {
    formas: [],
    tamaños: [],
};

// Crear el contexto
const FilterContext = createContext<FilterContextType | undefined>(undefined);

// Provider de filtros
export const FilterProvider = ({ children }: { children: ReactNode }) => {
    const [filters, setFilters] = useState<Filters>(initialFilters);

    // Toggle forma (agregar/quitar)
    const toggleForma = (forma: string) => {
        setFilters(prev => ({
            ...prev,
            formas: prev.formas.includes(forma)
                ? prev.formas.filter(f => f !== forma)
                : [...prev.formas, forma]
        }));
    };

    // Toggle tamaño (agregar/quitar)
    const toggleTamaño = (tamaño: string) => {
        setFilters(prev => ({
            ...prev,
            tamaños: prev.tamaños.includes(tamaño)
                ? prev.tamaños.filter(t => t !== tamaño)
                : [...prev.tamaños, tamaño]
        }));
    };

    // Limpiar todos los filtros
    const clearFilters = () => {
        setFilters(initialFilters);
    };

    // Aplicar filtros a un array de productos
    const applyFilters = (productos: Producto[]): Producto[] => {
        let filtered = productos;

        // Filtrar por forma
        if (filters.formas.length > 0) {
            filtered = filtered.filter(p => 
                filters.formas.some(f => f.toLowerCase() === p.forma.toLowerCase())
            );
        }

        // Filtrar por tamaño
        if (filters.tamaños.length > 0) {
            filtered = filtered.filter(p => 
                filters.tamaños.some(t => t.toLowerCase() === p.tamaño.toLowerCase())
            );
        }

        return filtered;
    };

    return (
        <FilterContext.Provider
            value={{
                filters,
                toggleForma,
                toggleTamaño,
                clearFilters,
                applyFilters,
            }}
        >
            {children}
        </FilterContext.Provider>
    );
};

// Hook personalizado para usar los filtros
export const useFilters = () => {
    const context = useContext(FilterContext);
    if (!context) {
        throw new Error('useFilters debe ser usado con FilterProvider');
    }
    return context;
};
