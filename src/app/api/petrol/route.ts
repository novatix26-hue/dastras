import { NextResponse } from 'next/server';
import { getLivePetrolPrices } from '@/lib/api/petrol';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const data = await getLivePetrolPrices(false);
  return NextResponse.json(data, {
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      'CDN-Cache-Control': 'no-store',
      'Vercel-CDN-Cache-Control': 'no-store',
    },
  });
}
