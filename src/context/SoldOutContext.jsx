'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { computeSoldOutItems } from '../lib/menu-recipes';

const SoldOutContext = createContext();

export function SoldOutProvider({ children }) {
  const [soldOutItems, setSoldOutItems] = useState(new Set());
  const [loading, setLoading] = useState(true);

  function buildSoldOutFromInventory(rows) {
    const outOfStock = new Set(
      rows.filter((row) => Number(row.current_stock) === 0).map((row) => row.ingredient_id).filter(Boolean),
    );
    return computeSoldOutItems(outOfStock);
  }

  useEffect(() => {
    let mounted = true;

    // Initial fetch from POS inventory table
    supabase
      .from('inventory')
      .select('ingredient_id, item_name, current_stock')
      .then(({ data, error }) => {
        if (!mounted) return;
        if (!error && data) {
          setSoldOutItems(buildSoldOutFromInventory(data));
        }
        setLoading(false);
      });

    // Real-time subscription to inventory changes
    const channel = supabase
      .channel('pos-inventory')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory' },
        () => {
          // Re-fetch full inventory on any change (simpler than patching in-memory state)
          supabase
            .from('inventory')
            .select('ingredient_id, item_name, current_stock')
            .then(({ data, error }) => {
              if (!mounted) return;
              if (!error && data) {
                setSoldOutItems(buildSoldOutFromInventory(data));
              }
            });
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const isSoldOut = (itemName) => soldOutItems.has(itemName);

  return (
    <SoldOutContext.Provider value={{ soldOutItems, isSoldOut, loading }}>
      {children}
    </SoldOutContext.Provider>
  );
}

export function useSoldOut() {
  const ctx = useContext(SoldOutContext);
  if (!ctx) throw new Error('useSoldOut must be used inside SoldOutProvider');
  return ctx;
}
