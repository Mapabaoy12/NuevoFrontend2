import { createContext, useContext, useReducer, useEffect, type ReactNode } from 'react';
import type { CartState, CartAction, CartContextType } from '../interfaces/cartInterface';
import type { Producto } from '../data/productos';
import { pedidosAPI, type CrearPedidoRequest } from '../api/pedidos';
import { productosAPI } from '../api/productos';
import { useUser } from './UserContext';
import { useProductos } from './ProductosContext';

// Codigos promocionales válidos
const VALID_PROMO_CODES: Record<string, number> = {
    'FELICES50': 10 
};

// Estado inicial del carrito
const initialState: CartState = {
    items: [],
    total: 0,
    itemCount: 0,
    promoCode: null,
    subtotal: 0,
    discount: 0,
};

// Funciones helper para cálculos
const calculateSubtotal = (items: CartState['items']): number => {
    return items.reduce((sum, item) => sum + item.precio * item.quantity, 0);
};

const calculateTotal = (subtotal: number, discount: number): number => {
    return subtotal - discount;
};

const calculateDiscount = (subtotal: number, promoCode: CartState['promoCode']): number => {
    if (!promoCode || !promoCode.isValid) return 0;
    return Math.round(subtotal * (promoCode.discount / 100));
};

const calculateItemCount = (items: CartState['items']): number => {
    return items.reduce((count, item) => count + item.quantity, 0);
};

// Reducer para manejar las acciones del carrito
const cartReducer = (state: CartState, action: CartAction): CartState => {
    switch (action.type) {
        case 'ADD_TO_CART': {
            const existingItemIndex = state.items.findIndex(
                item => item.id === action.payload.id
            );

            let newItems;
            if (existingItemIndex > -1) {
                // Si el producto ya existe, verificar stock antes de incrementar
                const currentItem = state.items[existingItemIndex];
                const newQuantity = currentItem.quantity + 1;
                
                // Validar contra stock disponible
                if (action.payload.stock !== undefined && newQuantity > action.payload.stock) {
                    console.warn(` No se puede agregar más. Stock disponible: ${action.payload.stock}`);
                    return state; // No modificar el estado
                }
                
                newItems = state.items.map((item, index) =>
                    index === existingItemIndex
                        ? { ...item, quantity: newQuantity, stock: action.payload.stock }
                        : item
                );
            } else {
                // Si es nuevo, verificar que haya stock
                if (action.payload.stock !== undefined && action.payload.stock < 1) {
                    console.warn('Producto sin stock disponible');
                    return state;
                }
                newItems = [...state.items, { ...action.payload, quantity: 1 }];
            }

            const subtotal = calculateSubtotal(newItems);
            const discount = calculateDiscount(subtotal, state.promoCode);
            const total = calculateTotal(subtotal, discount);

            return {
                ...state,
                items: newItems,
                subtotal,
                discount,
                total,
                itemCount: calculateItemCount(newItems),
            };
        }

        case 'REMOVE_FROM_CART': {
            const newItems = state.items.filter(item => item.id !== action.payload);
            const subtotal = calculateSubtotal(newItems);
            const discount = calculateDiscount(subtotal, state.promoCode);
            const total = calculateTotal(subtotal, discount);

            return {
                ...state,
                items: newItems,
                subtotal,
                discount,
                total,
                itemCount: calculateItemCount(newItems),
            };
        }

        case 'UPDATE_QUANTITY': {
            const { id, quantity } = action.payload;
            
            // Si la cantidad es 0 o menor, remover el item
            if (quantity <= 0) {
                const newItems = state.items.filter(item => item.id !== id);
                const subtotal = calculateSubtotal(newItems);
                const discount = calculateDiscount(subtotal, state.promoCode);
                const total = calculateTotal(subtotal, discount);

                return {
                    ...state,
                    items: newItems,
                    subtotal,
                    discount,
                    total,
                    itemCount: calculateItemCount(newItems),
                };
            }

            // Actualizar la cantidad
            const newItems = state.items.map(item => {
                if (item.id === id) {
                    // Validar contra stock disponible si existe
                    if (item.stock !== undefined && quantity > item.stock) {
                        console.warn(`Cantidad solicitada (${quantity}) excede el stock disponible (${item.stock})`);
                        return { ...item, quantity: item.stock }; // Limitar al stock máximo
                    }
                    return { ...item, quantity };
                }
                return item;
            });

            const subtotal = calculateSubtotal(newItems);
            const discount = calculateDiscount(subtotal, state.promoCode);
            const total = calculateTotal(subtotal, discount);

            return {
                ...state,
                items: newItems,
                subtotal,
                discount,
                total,
                itemCount: calculateItemCount(newItems),
            };
        }

        case 'APPLY_PROMO_CODE': {
            const subtotal = calculateSubtotal(state.items);
            const discount = calculateDiscount(subtotal, action.payload);
            const total = calculateTotal(subtotal, discount);

            return {
                ...state,
                promoCode: action.payload,
                discount,
                total,
            };
        }

        case 'REMOVE_PROMO_CODE': {
            const subtotal = calculateSubtotal(state.items);
            const total = calculateTotal(subtotal, 0);

            return {
                ...state,
                promoCode: null,
                discount: 0,
                total,
            };
        }

        case 'CLEAR_CART':
            return initialState;

        case 'LOAD_CART':
            return action.payload;

        default:
            return state;
    }
};

// Crear el contexto
const CartContext = createContext<CartContextType | undefined>(undefined);

// Provider del carrito
export const CartProvider = ({ children }: { children: ReactNode }) => {
    const [cart, dispatch] = useReducer(cartReducer, initialState);
    const { user } = useUser();
    const {cargarProductos} = useProductos();

    // Cargar el carrito desde localStorage al iniciar
    useEffect(() => {
        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
            try {
                const parsedCart = JSON.parse(savedCart);
                dispatch({ type: 'LOAD_CART', payload: parsedCart });
            } catch {
                // Si hay error, usar carrito vacio
                localStorage.removeItem('cart');
            }
        }
    }, []);

    // Verificar y actualizar stock del carrito periódicamente
    useEffect(() => {
        const verificarStockCarrito = async () => {
            if (cart.items.length === 0) return;

            try {
                // Verificar stock actual de cada producto en el carrito
                const verificaciones = cart.items.map(async (item) => {
                    try {
                        const productoActual = await productosAPI.obtenerPorId(item.id);
                        return {
                            id: item.id,
                            stockActual: productoActual.stock,
                            cantidadEnCarrito: item.quantity,
                            stockAnterior: item.stock
                        };
                    } catch {
                        return null;
                    }
                });

                const resultados = await Promise.all(verificaciones);
                
                // Actualizar cantidades si el stock ha cambiado
                resultados.forEach((resultado) => {
                    if (!resultado) return;
                    
                    const { id, stockActual, cantidadEnCarrito, stockAnterior } = resultado;
                    
                    // Si el stock cambió, actualizar el item en el carrito
                    if (stockActual !== stockAnterior) {
                        const item = cart.items.find(i => i.id === id);
                        if (item) {
                            // Actualizar stock en el item
                            const newItems = cart.items.map(i => 
                                i.id === id ? { ...i, stock: stockActual } : i
                            );
                            
                            // Si la cantidad en carrito excede el stock disponible, ajustar
                            if (cantidadEnCarrito > stockActual) {
                                console.warn(`Stock actualizado para "${item.titulo}". Ajustando cantidad de ${cantidadEnCarrito} a ${stockActual}`);
                                dispatch({ 
                                    type: 'UPDATE_QUANTITY', 
                                    payload: { id, quantity: Math.max(0, stockActual) } 
                                });
                            } else {
                                // Solo actualizar el stock sin cambiar cantidad
                                const subtotal = calculateSubtotal(newItems);
                                const discount = calculateDiscount(subtotal, cart.promoCode);
                                const total = calculateTotal(subtotal, discount);
                                
                                dispatch({ 
                                    type: 'LOAD_CART', 
                                    payload: {
                                        ...cart,
                                        items: newItems,
                                        subtotal,
                                        discount,
                                        total
                                    }
                                });
                            }
                        }
                    }
                });
            } catch (error) {
                console.error('Error al verificar stock del carrito:', error);
            }
        };

        // Verificar stock al cargar el carrito
        verificarStockCarrito();

        // Verificar stock cada 30 segundos si hay items en el carrito
        const intervalo = setInterval(verificarStockCarrito, 30000);

        return () => clearInterval(intervalo);
    }, [cart.items.length]); // Solo re-ejecutar cuando cambie el número de items

    // Guardar el carrito en localStorage cada vez que cambie
    useEffect(() => {
        localStorage.setItem('cart', JSON.stringify(cart));
    }, [cart]);

    // Funciones publicas del contexto
    const addToCart = (producto: Producto) => {
        dispatch({ type: 'ADD_TO_CART', payload: producto });
    };

    const removeFromCart = (id: number) => {
        dispatch({ type: 'REMOVE_FROM_CART', payload: id });
    };

    const updateQuantity = (id: number, quantity: number) => {
        dispatch({ type: 'UPDATE_QUANTITY', payload: { id, quantity } });
    };

    const applyPromoCode = (code: string): boolean => {
        const upperCode = code.toUpperCase().trim();
        const discount = VALID_PROMO_CODES[upperCode];

        if (discount !== undefined) {
            dispatch({
                type: 'APPLY_PROMO_CODE',
                payload: {
                    code: upperCode,
                    discount,
                    isValid: true,
                },
            });
            return true;
        }

        return false;
    };

    const removePromoCode = () => {
        dispatch({ type: 'REMOVE_PROMO_CODE' });
    };

    const clearCart = () => {
        dispatch({ type: 'CLEAR_CART' });
    };

    // Confirmar pedido y enviarlo al backend
    const confirmarPedido = async (): Promise<{ success: boolean; error?: string; productosProblematicos?: string[] }> => {
        if (!user) {
            console.error('Usuario no autenticado');
            return { success: false, error: 'Usuario no autenticado' };
        }

        if (cart.items.length === 0) {
            console.error('Carrito vacío');
            return { success: false, error: 'El carrito está vacío' };
        }

        try {
            // Verificar stock actualizado de TODOS los productos ANTES de confirmar
            console.log('Verificando stock actualizado antes de confirmar pedido...');
            
            const verificacionesStock = await Promise.all(
                cart.items.map(async (item) => {
                    try {
                        const productoActual = await productosAPI.obtenerPorId(item.id);
                        return {
                            id: item.id,
                            titulo: item.titulo,
                            cantidadSolicitada: item.quantity,
                            stockDisponible: productoActual.stock,
                            disponible: productoActual.stock >= item.quantity
                        };
                    } catch (error) {
                        console.error(`Error al verificar producto ${item.id}:`, error);
                        return {
                            id: item.id,
                            titulo: item.titulo,
                            cantidadSolicitada: item.quantity,
                            stockDisponible: 0,
                            disponible: false
                        };
                    }
                })
            );

            //  Identificar productos con stock insuficiente
            const productosProblematicos = verificacionesStock.filter(v => !v.disponible);
            
            if (productosProblematicos.length > 0) {
                console.error('Stock insuficiente para los siguientes productos:');
                productosProblematicos.forEach(p => {
                    console.error(`  - ${p.titulo}: Solicitado ${p.cantidadSolicitada}, Disponible ${p.stockDisponible}`);
                    
                    // Actualizar el carrito con el stock real
                    if (p.stockDisponible > 0) {
                        dispatch({ 
                            type: 'UPDATE_QUANTITY', 
                            payload: { id: p.id, quantity: p.stockDisponible } 
                        });
                    } else {
                        dispatch({ type: 'REMOVE_FROM_CART', payload: p.id });
                    }
                });

                const nombresProblematicos = productosProblematicos.map(p => 
                    `${p.titulo} (disponible: ${p.stockDisponible}, solicitado: ${p.cantidadSolicitada})`
                );

                return { 
                    success: false, 
                    error: 'Stock insuficiente',
                    productosProblematicos: nombresProblematicos
                };
            }

            //Todo el stock está disponible, proceder con el pedido
            console.log('Stock verificado. Todos los productos están disponibles.');

            const pedidoRequest: CrearPedidoRequest = {
                usuarioEmail: user.email,
                items: cart.items.map(item => ({
                    productoId: item.id,
                    cantidad: item.quantity
                })),
                codigoPromo: cart.promoCode?.code
            };

            console.log('Creando pedido:', pedidoRequest);
            const pedidoCreado = await pedidosAPI.crear(pedidoRequest);
            console.log('Pedido creado exitosamente:', pedidoCreado);
            
            // PASO 4: Recargar productos para actualizar el stock en la UI
            await cargarProductos();

            // PASO 5: Limpiar carrito después de confirmar
            clearCart();
            
            return { success: true };
        } catch (error: any) {
            console.error('Error al crear pedido:', error);
            console.error('Detalles:', error.response?.data);
            
            // Manejar errores específicos del backend
            const errorMessage = error.response?.data?.message || error.response?.data?.error || 'Error al procesar el pedido';
            
            // Si el backend indica falta de stock, actualizar el carrito
            if (errorMessage.toLowerCase().includes('stock')) {
                console.warn('El backend rechazó el pedido por falta de stock. Recargando productos...');
                await cargarProductos();
            }
            
            return { success: false, error: errorMessage };
        }
    };

    return (
        <CartContext.Provider
            value={{
                cart,
                addToCart,
                removeFromCart,
                updateQuantity,
                applyPromoCode,
                removePromoCode,
                clearCart,
                confirmarPedido,
            }}
        >
            {children}
        </CartContext.Provider>
    );
};

// Hook personalizado para usar el carrito
export const useCart = () => {
    const context = useContext(CartContext);
    if (!context) {
        throw new Error('useCart debe ser usado con CartProvider');
    }
    return context;
};
