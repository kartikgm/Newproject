import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { cartApi } from '../services/api';
import { useAuth } from './AuthContext';

const CartContext = createContext(null);

const EMPTY_CART = {
  items: [],
  vendor_groups: [],
  vendor_count: 0,
  total_items: 0,
  subtotal: 0,
  tax_rate: 0.05,
  tax_amount: 0,
  grand_total: 0,
};

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [cartLoading, setCartLoading] = useState(false);

  const loadCart = useCallback(async () => {
    if (!user || user.role !== 'CUSTOMER') {
      setCart(EMPTY_CART);
      return;
    }
    setCartLoading(true);
    try {
      const res = await cartApi.getCart();
      setCart(res.data || EMPTY_CART);
    } catch {
      setCart(EMPTY_CART);
    } finally {
      setCartLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const addToCart = async (menuItemId, quantity = 1, notes = '') => {
    const res = await cartApi.addItem({ menu_item_id: menuItemId, quantity, notes });
    setCart(res.data);
    return res.data;
  };

  const updateCartItem = async (cartItemId, quantity, notes) => {
    const res = await cartApi.updateItem(cartItemId, { quantity, notes });
    setCart(res.data);
    return res.data;
  };

  const removeCartItem = async (cartItemId) => {
    const res = await cartApi.removeItem(cartItemId);
    setCart(res.data);
    return res.data;
  };

  const clearCart = async () => {
    const res = await cartApi.clearCart();
    setCart(res.data);
    return res.data;
  };

  return (
    <CartContext.Provider
      value={{ cart, cartLoading, loadCart, addToCart, updateCartItem, removeCartItem, clearCart }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
