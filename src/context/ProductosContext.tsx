import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import type { Producto } from '../data/productos';
import { productosAPI } from '../api';
import { productos as productosIniciales } from '../data/productos';

interface ProductosContextType {
    productos: Producto[];
    loading: boolean;
    error: string | null;
    cargarProductos: () => Promise<void>;
    obtenerProductoPorId: (id: number) => Producto | undefined;
    filtrarPorForma: (forma: string) => Producto[];
    filtrarPorTamaño: (tamaño: string) => Producto[];
}

const ProductosContext = createContext<ProductosContextType | undefined>(undefined);

export const ProductosProvider = ({ children }: { children: ReactNode }) => {
    const [productos, setProductos] = useState<Producto[]>(productosIniciales);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const cargarProductos = async () => {
        setLoading(true);
        setError(null);
        try {
            console.log('Cargando productos desde el backend...');
            const productosBackend = await productosAPI.obtenerTodos();
            console.log('Productos cargados:', productosBackend.length);
            
            // Normalizar valores para asegurar consistencia con los filtros
            const normalizarTamaño = (tamaño: string | undefined | null): string => {
                if (!tamaño) return 'Grande'; 
                const tamañoLower = tamaño.toLowerCase();
                if (tamañoLower === 'grande') return 'Grande';
                if (tamañoLower === 'pequeña' || 
                    tamañoLower === 'pequena' || 
                    tamañoLower === 'pequeño' || 
                    tamañoLower === 'pequenia') {
                    return 'Pequeña';
                }
                return tamaño; 
            };

            const normalizarForma = (forma: string | undefined | null): string => {
                if (!forma) return 'Circulares'; 
                const formaLower = forma.toLowerCase();
                if (formaLower === 'circulares' || formaLower === 'circular') return 'Circulares';
                if (formaLower === 'cuadrada' || formaLower === 'cuadrado') return 'Cuadrada';
                return forma; 
            };
            
            const productosConvertidos = productosBackend.map(p => ({
                id: p.id,
                titulo: p.titulo || '',
                imagen: p.imagen || '',
                forma: normalizarForma(p.forma),
                tamaño: normalizarTamaño(p.tamanio), 
                precio: p.precio || 0,
                descripcion: p.descripcion || '',
                stock: p.stock ?? 0
            }));
            console.log('Productos convertidos correctamente:', productosConvertidos.length);
            setProductos(productosConvertidos);
        } catch (err) {
            console.error('Error al cargar productos:', err);
            setError('No se pudieron cargar los productos del servidor. Usando datos locales.');
            setProductos(productosIniciales);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        cargarProductos();
    }, []);

    const obtenerProductoPorId = (id: number): Producto | undefined => {
        return productos.find(p => p.id === id);
    };

    const filtrarPorForma = (forma: string): Producto[] => {
        return productos.filter(p => p.forma === forma);
    };

    const filtrarPorTamaño = (tamaño: string): Producto[] => {
        return productos.filter(p => p.tamaño === tamaño);
    };

    return (
        <ProductosContext.Provider
            value={{
                productos,
                loading,
                error,
                cargarProductos,
                obtenerProductoPorId,
                filtrarPorForma,
                filtrarPorTamaño
            }}
        >
            {children}
        </ProductosContext.Provider>
    );
};

export const useProductos = () => {
    const context = useContext(ProductosContext);
    if (!context) {
        throw new Error('useProductos debe ser usado dentro de ProductosProvider');
    }
    return context;
};
