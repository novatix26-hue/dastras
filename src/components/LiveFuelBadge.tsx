'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fuel } from 'lucide-react';
import { FuelSummary, PetrolPricesData, extractFuelSummary } from '@/lib/api/petrol';

type Listener = (summary: FuelSummary) => void;

let sharedSummary: FuelSummary | null = null;
let inflightPromise: Promise<FuelSummary | null> | null = null;
let lastSyncedAt = 0;
const listeners = new Set<Listener>();

function notifyAll(summary: FuelSummary) {
  sharedSummary = summary;
  listeners.forEach((fn) => fn(summary));
}

export function syncSharedFuelFromData(data?: PetrolPricesData | null) {
  if (!data) return;
  const next = extractFuelSummary(data);
  lastSyncedAt = Date.now();
  notifyAll(next);
}

async function fetchLatestFuelSummary(force = false): Promise<FuelSummary | null> {
  const now = Date.now();
  if (!force && sharedSummary && now - lastSyncedAt < 30 * 1000) {
    return sharedSummary;
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch('/api/petrol', { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as PetrolPricesData;
      const next = extractFuelSummary(data);
      lastSyncedAt = Date.now();
      notifyAll(next);
      return next;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

interface LiveFuelBadgeProps {
  variant: 'topbar' | 'navbar';
  initialPetrol: number;
  initialDiesel: number;
  initialLpg: number;
}

export default function LiveFuelBadge({
  variant,
  initialPetrol,
  initialDiesel,
  initialLpg,
}: LiveFuelBadgeProps) {
  const pathname = usePathname();
  const [rates, setRates] = useState<FuelSummary>(
    () =>
      sharedSummary || {
        petrol: initialPetrol,
        diesel: initialDiesel,
        lpg: initialLpg,
      }
  );

  useEffect(() => {
    if (!sharedSummary) {
      sharedSummary = {
        petrol: initialPetrol,
        diesel: initialDiesel,
        lpg: initialLpg,
      };
    }

    const onUpdate: Listener = (next) => setRates(next);
    listeners.add(onUpdate);

    fetchLatestFuelSummary(false);

    const onFocus = () => fetchLatestFuelSummary(true);
    window.addEventListener('focus', onFocus);

    return () => {
      listeners.delete(onUpdate);
      window.removeEventListener('focus', onFocus);
    };
  }, [initialPetrol, initialDiesel, initialLpg]);

  useEffect(() => {
    fetchLatestFuelSummary(false);
  }, [pathname]);

  if (variant === 'topbar') {
    return (
      <Link
        href="/petrol-prices"
        className="flex items-center gap-1.5 hover:text-amber-400 transition-colors bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/60"
        title="پاکستان میں پٹرول، ڈیزل اور ایل پی جی کے سرکاری نوٹیفائیڈ ریٹس"
      >
        <span className="text-amber-400 font-bold">⛽</span>
        <span className="text-slate-100">پٹرول: روپے {rates.petrol}</span>
        <span className="text-slate-300 hidden sm:inline">| ڈیزل: روپے {rates.diesel}</span>
        <span className="text-amber-300 font-bold">| ایل پی جی: روپے {rates.lpg}</span>
      </Link>
    );
  }

  return (
    <Link
      href="/petrol-prices"
      className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold font-urdu-sans border border-amber-200/80 transition-colors shadow-sm"
      title="پٹرول، ڈیزل و ایل پی جی سرکاری ریٹس"
    >
      <Fuel className="w-4 h-4 text-amber-700" />
      <span>
        پٹرول: {rates.petrol}
        <span className="hidden xl:inline"> | ڈیزل: {rates.diesel}</span>
        {' '}| ایل پی جی: {rates.lpg} روپے
      </span>
    </Link>
  );
}
