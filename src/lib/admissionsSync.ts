import * as cheerio from 'cheerio';
import { getSupabaseAdmin } from '@/lib/adminAuth';
import { Admission } from '@/lib/types';

export interface LiveAdmissionCandidate {
  title: string;
  university_name: string;
  degree_level: string;
  deadline: string | null;
  apply_url: string;
  description: string;
  is_active: boolean;
  source_feed: string;
}

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9,ur;q=0.8',
};

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
};

export function getTodayPktIso(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return parts; // YYYY-MM-DD
}

export function parseDeadlineToIso(raw?: string | null): string | null {
  if (!raw) return null;
  const s = raw.trim();

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return s;
  }

  // DD-MMM-YYYY e.g. 10-Jan-2027 or 31-Dec-2026
  const mmmMatch = s.match(/(\d{1,2})[-\/\s]([A-Za-z]{3})[-\/\s](\d{4})/);
  if (mmmMatch) {
    const day = mmmMatch[1].padStart(2, '0');
    const mon = MONTH_MAP[mmmMatch[2].toLowerCase()];
    const year = mmmMatch[3];
    if (mon) return `${year}-${mon}-${day}`;
  }

  // DD-MM-YYYY e.g. 15-12-2026
  const numMatch = s.match(/(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (numMatch) {
    const day = numMatch[1].padStart(2, '0');
    const mon = numMatch[2].padStart(2, '0');
    const year = numMatch[3];
    if (Number(mon) >= 1 && Number(mon) <= 12 && Number(day) >= 1 && Number(day) <= 31) {
      return `${year}-${mon}-${day}`;
    }
  }

  return null;
}

function inferUrduDegreeLevel(rawText: string): string {
  const lower = rawText.toLowerCase();
  const hasBachelor = /undergraduate|bachelor|\bbs\b|\bb\.s\b|bba|b\.sc|mbbs|bds|pharm/i.test(lower);
  const hasMasters = /master|\bms\b|mphil|m\.phil/i.test(lower);
  const hasPhd = /doctorate|\bphd\b|ph\.d/i.test(lower);
  const hasMedical = /medical|nursing|dentistry|health sciences|cmh|mbbs|bds/i.test(lower);
  const hasEngineering = /engineering|uet|must|nust|technology/i.test(lower);
  const hasCollege = /cadet college|intermediate|fsc|fa\b|ics|matric/i.test(lower);

  if (hasMedical) return 'میڈیکل و ہیلتھ سائنسز';
  if (hasBachelor && hasMasters && hasPhd) return 'بی ایس، ایم ایس و پی ایچ ڈی';
  if (hasBachelor && (hasMasters || hasPhd)) return 'بی ایس و ایم ایس / ایم فل';
  if (hasPhd || hasMasters) return 'ایم ایس / ایم فل و پی ایچ ڈی';
  if (hasEngineering) return 'بی ایس انجینئرنگ و ٹیکنالوجی';
  if (hasBachelor) return 'بی ایس / انڈرگریجویٹ';
  if (hasCollege) return 'کالج و انٹرمیڈیٹ داخلے';
  return 'بی ایس، ایم ایس و دیگر پروگرامز';
}

function cleanUniversityName(raw: string): string {
  return raw
    .replace(/^admission\s+open\s+in\s+/i, '')
    .replace(/,?\s*[A-Z]{2,8}\s+admission\s+open$/i, '')
    .replace(/,?\s*admission\s+open$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchWithTimeout(url: string, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: REQUEST_HEADERS,
      signal: controller.signal,
      redirect: 'follow',
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer);
  }
}

async function scrapeIlmkidunyaAdmissions(todayIso: string): Promise<LiveAdmissionCandidate[]> {
  const results: LiveAdmissionCandidate[] = [];
  try {
    const res = await fetchWithTimeout('https://www.ilmkidunya.com/admissions/', 9000);
    if (!res.ok) return results;
    const html = await res.text();
    const $ = cheerio.load(html);

    const seenUrls = new Set<string>();
    $('a[href^="/admissions/"][href$=".aspx"]').each((_, el) => {
      const href = $(el).attr('href') || '';
      if (!/\-\d+\.aspx$/i.test(href)) return;

      const applyUrl = `https://www.ilmkidunya.com${href}`;
      if (seenUrls.has(applyUrl)) return;
      seenUrls.add(applyUrl);

      const linkTitle = $(el).text().replace(/\s+/g, ' ').trim();
      const containerText = $(el)
        .closest('li, tr, div.admission-box, div.col-md-12, div[class*="box"], div[class*="row"]')
        .text()
        .replace(/\s+/g, ' ')
        .trim();

      const lastDateMatch = containerText.match(/Last Date\s*([0-9]{1,2}-[A-Za-z]{3}-[0-9]{4})/i);
      const deadline = parseDeadlineToIso(lastDateMatch?.[1] || null);

      // پرانی یا گزر چکی تاریخوں والے داخلے ہرگز شامل نہ کریں
      if (!deadline || deadline < todayIso) return;

      const universityName = cleanUniversityName(linkTitle);
      if (!universityName || universityName.length < 4) return;

      const degreeLevel = inferUrduDegreeLevel(`${universityName} ${href}`);
      results.push({
        title: `${universityName} — تازہ ترین داخلے کھلے ہیں`,
        university_name: universityName,
        degree_level: degreeLevel,
        deadline,
        apply_url: applyUrl,
        description: `${universityName} میں ${degreeLevel} کے لیے نئے تعلیمی سیشن کے داخلوں کا اعلان کر دیا گیا ہے۔ خواہشمند طلبہ آخری تاریخ سے قبل آن لائن درخواست جمع کروا سکتے ہیں۔`,
        is_active: true,
        source_feed: 'Ilmkidunya Live Admissions',
      });
    });
  } catch (err) {
    console.warn('[Admissions Sync] Ilmkidunya fetch failed:', err);
  }
  return results;
}

async function scrapeEduvisionAdmissions(todayIso: string): Promise<LiveAdmissionCandidate[]> {
  const results: LiveAdmissionCandidate[] = [];
  try {
    const res = await fetchWithTimeout('https://www.eduvision.edu.pk/admissions.php', 9000);
    if (!res.ok) return results;
    const html = await res.text();
    const $ = cheerio.load(html);

    $('table tr').each((_, tr) => {
      const tds = $(tr).find('td');
      if (tds.length < 4) return;

      const instCell = $(tds[1]).text().replace(/\s+/g, ' ').trim();
      const degreeCell = $(tds[2]).text().replace(/\s+/g, ' ').trim();
      const disciplineCell = $(tds[3]).text().replace(/\s+/g, ' ').trim();
      const lastDateCell = $(tds[4] || tds[tds.length - 1])
        .text()
        .replace(/\s+/g, ' ')
        .trim();
      const link = $(tr).find('a').first().attr('href') || '';

      const deadline = parseDeadlineToIso(lastDateCell);
      if (!deadline || deadline < todayIso) return;
      if (!instCell || !link || !link.startsWith('http')) return;

      const universityName = cleanUniversityName(instCell);
      const degreeLevel = inferUrduDegreeLevel(degreeCell);
      const disciplinesText = disciplineCell
        ? `مضامین و شعبہ جات: ${disciplineCell}۔ `
        : '';

      results.push({
        title: `${universityName} — نئے داخلہ اشتہارات`,
        university_name: universityName,
        degree_level: degreeLevel,
        deadline,
        apply_url: link,
        description: `${universityName} میں ${degreeLevel} پروگرامز میں داخلے جاری ہیں۔ ${disciplinesText}مکمل اہلیت و آن لائن اپلائی کی تفصیلات پورٹل پر دستیاب ہیں۔`,
        is_active: true,
        source_feed: 'Eduvision Live Admissions',
      });
    });
  } catch (err) {
    console.warn('[Admissions Sync] Eduvision fetch failed:', err);
  }
  return results;
}

// ان میموری کول ڈاؤن تاکہ ہر صفحہ لوڈ پر غیر ضروری ری اسکراپنگ نہ ہو (10 منٹ)
let lastAutoSyncTime = 0;

export async function syncLiveAdmissions(options: { force?: boolean } = {}): Promise<{
  success: boolean;
  syncedCount: number;
  removedExpiredCount: number;
  admissions: Admission[];
  skippedDueToCooldown?: boolean;
  error?: string;
}> {
  const now = Date.now();
  const todayIso = getTodayPktIso();
  const supabase = getSupabaseAdmin();

  // 1. ہمیشہ سب سے پہلے گزر چکی تاریخوں یا 2025 کے پرانے اشتہارات صاف کریں
  let removedExpiredCount = 0;
  try {
    const [{ data: expDeadlines }, { data: old2025 }] = await Promise.all([
      supabase.from('admissions').delete().lt('deadline', todayIso).select('id'),
      supabase.from('admissions').delete().ilike('title', '%2025%').select('id'),
    ]);
    removedExpiredCount = (expDeadlines?.length || 0) + (old2025?.length || 0);
  } catch (cleanErr) {
    console.warn('[Admissions Sync] Cleanup warning:', cleanErr);
  }

  // اگر کول ڈاؤن فعال ہو اور force نہ ہو تو موجودہ تازہ ڈیٹا بیس لسٹ واپس کریں
  if (!options.force && now - lastAutoSyncTime < 10 * 60 * 1000) {
    const { data: current } = await supabase
      .from('admissions')
      .select('*')
      .eq('is_active', true)
      .or(`deadline.gte.${todayIso},deadline.is.null`)
      .order('deadline', { ascending: true })
      .limit(36);

    if (current && current.length >= 6) {
      return {
        success: true,
        syncedCount: 0,
        removedExpiredCount,
        admissions: current as Admission[],
        skippedDueToCooldown: true,
      };
    }
  }

  // 2. دونوں پاکستانی لائیو ایڈمیشن سورسز سے متوازی تازہ ترین داخلے حاصل کریں
  const [ikdList, eduList] = await Promise.all([
    scrapeIlmkidunyaAdmissions(todayIso),
    scrapeEduvisionAdmissions(todayIso),
  ]);

  const combinedRaw = [...ikdList, ...eduList];

  // یونیورسٹی + آخری تاریخ یا لنک کی بنیاد پر تکرار ختم کریں
  const seenKeys = new Set<string>();
  const uniqueCandidates: LiveAdmissionCandidate[] = [];
  for (const item of combinedRaw) {
    const normUni = item.university_name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
    const key = `${normUni}|${item.deadline || ''}`;
    if (seenKeys.has(key) || seenKeys.has(item.apply_url)) continue;
    seenKeys.add(key);
    seenKeys.add(item.apply_url);
    uniqueCandidates.push(item);
  }

  let syncedCount = 0;
  if (uniqueCandidates.length > 0) {
    const { data: existingRows } = await supabase
      .from('admissions')
      .select('id, title, apply_url, university_name, deadline');

    const existingUrls = new Set((existingRows || []).map((r) => r.apply_url));
    const existingKeys = new Set(
      (existingRows || []).map(
        (r) =>
          `${(r.university_name || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '')}|${
            r.deadline || ''
          }`
      )
    );

    const toInsert = uniqueCandidates
      .filter((c) => {
        const normUni = c.university_name.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]/g, '');
        const key = `${normUni}|${c.deadline || ''}`;
        return !existingUrls.has(c.apply_url) && !existingKeys.has(key);
      })
      .slice(0, 30);

    if (toInsert.length > 0) {
      const { data: inserted, error: insErr } = await supabase
        .from('admissions')
        .insert(toInsert)
        .select();

      if (!insErr && inserted) {
        syncedCount = inserted.length;
      } else if (insErr) {
        console.warn('[Admissions Sync] Insert error:', insErr.message);
      }
    }

    lastAutoSyncTime = Date.now();
  }

  // 3. تازہ ترین فعال فہرست واپس کریں
  const { data: finalRows } = await supabase
    .from('admissions')
    .select('*')
    .eq('is_active', true)
    .or(`deadline.gte.${todayIso},deadline.is.null`)
    .order('deadline', { ascending: true })
    .limit(40);

  return {
    success: true,
    syncedCount,
    removedExpiredCount,
    admissions: (finalRows || []) as Admission[],
  };
}
