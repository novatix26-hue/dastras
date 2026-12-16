import { NextResponse } from 'next/server';
import { syncLiveJobs } from '@/lib/jobsSync';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function handleSync(request: Request) {
  const startedAt = Date.now();
  try {
    const { searchParams } = new URL(request.url);
    const force = searchParams.get('force') === '1' || request.method === 'POST';

    const result = await syncLiveJobs({ force });

    return NextResponse.json(
      {
        success: true,
        message: 'پاکستان اور آزاد کشمیر کی تازہ ترین جابز کامیابی سے سنک ہو گئیں',
        skipped: result.skipped,
        scrapedCount: result.scrapedCount,
        inserted: result.inserted,
        totalActive: result.jobs.length,
        dbPersisted: result.dbPersisted,
        dbNote: result.dbNote || null,
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        jobs: result.jobs,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.error('Jobs sync error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'جابز سنک کرنے میں خرابی آئی',
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return handleSync(request);
}

export async function POST(request: Request) {
  return handleSync(request);
}
