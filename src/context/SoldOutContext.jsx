'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const SoldOutContext = createContext();

export function SoldOutProvider({ children }) {
  const [soldOutItems, setSoldOutItems] = useState(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Initial fetch
    fetch('/api/sold-out')
      .then((res) => res.json())
      .then((data) => setSoldOutItems(new Set(data.soldOut || [])))
      .catch(() => {})
      .finally(() => setLoading(false));

    // Real-time subscription
    const channel = supabase
      .channel('menu-sold-out')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu_sold_out' }, (payload) => {
        if (payload.eventType === 'DELETE') {
          setSoldOutItems((prev) => {
            const next = new Set(prev);
            next.delete(payload.old.item_name);
            return next;
          });
        } else {
          const { item_name, sold_out } = payload.new;
          setSoldOutItems((prev) => {
            const next = new Set(prev);
            if (sold_out) {
              next.add(item_name);
            } else {
              next.delete(item_name);
            }
            return next;
          });
        }
      })
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, []);

  const isSoldOut = (itemName) => soldOutItems.has(itemName);

  const toggleSoldOut = async (itemName, accessToken) => {
    const currentlySoldOut = soldOutItems.has(itemName);
    const newState = !currentlySoldOut;

    // Optimistic update
    setSoldOutItems((prev) => {
      const next = new Set(prev);
      if (newState) next.add(itemName);
      else next.delete(itemName);
      return next;
    });

    const res = await fetch('/api/sold-out', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ itemName, soldOut: newState }),
    });

    if (!res.ok) {
      // Rollback on failure
      setSoldOutItems((prev) => {
        const next = new Set(prev);
        if (currentlySoldOut) next.add(itemName);
        else next.delete(itemName);
        return next;
      });
    }
  };

  return (
    <SoldOutContext.Provider value={{ soldOutItems, isSoldOut, toggleSoldOut, loading }}>
      {children}
    </SoldOutContext.Provider>
  );
}

export function useSoldOut() {
  const ctx = useContext(SoldOutContext);
  if (!ctx) throw new Error('useSoldOut must be used inside SoldOutProvider');
  return ctx;
}
