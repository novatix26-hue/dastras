import { NextResponse } from 'next/server';
import { syncLiveAdmissions } from '@/lib/admissionsSync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 45;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const force = url.searchParams.get('force') === '1';
  return handleSync(force);
}

export async function POST() {
  return handleSync(true);
}

async function handleSync(force: boolean) {
  const startTime = Date.now();
  try {
    const result = await syncLiveAdmissions({ force });

    return NextResponse.json(
      {
        success: true,
        message:
          result.syncedCount > 0
            ? `${result.syncedCount} نئے داخلہ اشتہارات کامیابی کے ساتھ اپڈیٹ ہو گئے ہیں۔`
            : 'تمام داخلہ اشتہارات تازہ ترین اور فعال ہیں۔',
        syncedCount: result.syncedCount,
        scrapedCount: result.scrapedCount,
        removedExpiredCount: result.removedExpiredCount,
        totalActive: result.admissions.length,
        ...(result.dbWriteWarning ? { dbWriteWarning: result.dbWriteWarning } : {}),
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        admissions: result.admissions,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (error: any) {
    console.error('Admissions sync error:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'داخلہ اشتہارات سنک کرنے میں خرابی واقع ہوئی ہے۔',
        error: error?.message || 'نامعلوم خرابی',
      },
      { status: 500 }
    );
  }
}
