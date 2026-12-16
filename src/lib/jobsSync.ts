import * as cheerio from 'cheerio';
import { getSupabaseAdmin } from './adminAuth';
import { Job, JobRegion, JobSector } from './types';

export interface LiveJobCandidate {
  title: string;
  organization: string;
  region: JobRegion;
  city?: string | null;
  sector: JobSector;
  vacancies?: string | null;
  newspaper?: string | null;
  posted_date?: string | null;
  deadline?: string | null;
  apply_url: string;
  description?: string | null;
  is_active: boolean;
  source_feed: string;
}

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,ur;q=0.8',
};

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

export function getTodayPktIso(): string {
  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return pktNow.toISOString().slice(0, 10);
}

function addDaysIso(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(ms)) return isoDate;
  return new Date(ms + days * 86400000).toISOString().slice(0, 10);
}

export function parseFlexibleDateToIso(raw?: string | null): string | null {
  if (!raw) return null;
  const s = raw.replace(/(\d+)(st|nd|rd|th)/gi, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;

  // DD-MMM-YYYY or DD MMM YY (e.g. 04-Jan-27 or 15 Dec 26 or 13-Dec-2026)
  const dmy = s.match(/\b(\d{1,2})[-\/\s]([A-Za-z]{3,9})[-\/\s](\d{2,4})\b/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const mon = MONTH_MAP[dmy[2].toLowerCase()];
    const rawYear = dmy[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (mon && Number(day) >= 1 && Number(day) <= 31) return `${year}-${mon}-${day}`;
  }

  // MMM DD YYYY (e.g. Dec 28 2026 or Jan 03 2027)
  const mdy = s.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})\s+(\d{2,4})\b/);
  if (mdy) {
    const mon = MONTH_MAP[mdy[1].toLowerCase()];
    const day = mdy[2].padStart(2, '0');
    const rawYear = mdy[3];
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    if (mon && Number(day) >= 1 && Number(day) <= 31) return `${year}-${mon}-${day}`;
  }

  return null;
}

function detectRegion(text: string, forcedRegion?: JobRegion): JobRegion {
  if (forcedRegion) return forcedRegion;
  const lower = text.toLowerCase();

  // میرپور ماتھیلو / میرپور خاص سندھ میں ہیں، آزاد کشمیر میں نہیں
  const hasSindhMirpur = /mirpur\s*(mathelo|khas)/i.test(lower);
  if (
    /azad\s*kashmir|\bajk\b|ajkpsc|muzaffarabad|rawalakot|kotli|bhimber|neelum|poonch|sudhanoti|haveli|hattian|آزاد کشمیر/.test(
      lower
    ) ||
    (!hasSindhMirpur && /\bmirpur\b/.test(lower))
  ) {
    return 'آزاد کشمیر';
  }
  if (/islamabad|rawalpindi|\bfpsc\b|\bndma\b|federal|ministry of|cabinet division/.test(lower)) {
    return 'اسلام آباد';
  }
  if (/punjab|lahore|multan|faisalabad|sialkot|gujranwala|bahawalpur|murree|sargodha|chakwal|jhelum|wah\b|\bppsc\b|peef|pvtc|psdf/.test(lower)) {
    return 'پنجاب';
  }
  if (/sindh|karachi|hyderabad|sukkur|larkana|mirpur\s*khas|mirpur\s*mathelo|\bspsc\b/.test(lower)) {
    return 'سندھ';
  }
  if (/\bkpk\b|khyber|peshawar|abbottabad|mardan|swat|karak|kohat|bannu|mansehra|etea|\bkppsc\b/.test(lower)) {
    return 'خیبر پختونخوا';
  }
  if (/balochistan|quetta|gwadar|pishin|panjgur|turbat|loralai|khuzdar|\bbpsc\b/.test(lower)) {
    return 'بلوچستان';
  }
  if (/gilgit|baltistan|skardu|hunza/.test(lower)) {
    return 'گلگت بلتستان';
  }
  return 'پاکستان';
}

function detectSector(text: string, forcedSector?: JobSector): JobSector {
  if (forcedSector) return forcedSector;
  if (
    /govt|government|ministry|department|army|navy|air force|paf|police|frontier corps|\bfc\b|wapda|nadra|railways|national bank|nbp|state bank|university|college|court|hospital|psc\b|fbr|ogdcl|ptcl|ndma|peef|pvtc|fwmc|psdf|airport|authority|corporation|municipal|phed|cadet|teaching staff|commission|secretariat/i.test(
      text
    )
  ) {
    return 'سرکاری';
  }
  return 'نجی';
}

function cleanTitleText(raw: string): string {
  return raw
    .replace(/\bApply Online\b/gi, '')
    .replace(/\bLatest Advertisement\b/gi, '')
    .replace(/\bLatest Vacancies\b/gi, '')
    .replace(/\bLast Date\b/gi, '')
    .replace(/\bCurrent Openings Advertisement\b/gi, '')
    .replace(/\bCareer Offers\b/gi, '')
    .replace(/\bLatest\b$/gi, '')
    .replace(/^Apply(?:\s+Online)?\s+in\s+/i, '')
    .replace(/^Join\s+/i, '')
    .replace(/^Online\s+Apply\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractOrganizationFromTitle(title: string): string {
  const cleaned = cleanTitleText(title);
  const inMatch = cleaned.match(/\b(?:jobs?|vacancies|career opportunities)\s+in\s+(.+?)(?:\s+20\d{2}|\s+jan|\s+feb|\s+dec|$)/i);
  if (inMatch?.[1] && inMatch[1].trim().length >= 3) {
    return inMatch[1].trim();
  }
  const beforeJobs = cleaned.split(/\s+(?:jobs?|vacancies|entry|apprenticeship|trainee|recruitment)\b/i)[0]?.trim();
  if (beforeJobs && beforeJobs.length >= 3 && beforeJobs.length <= 75) {
    return beforeJobs;
  }
  return cleaned.slice(0, 65);
}

function inferCityFromText(text: string, forcedCity?: string): string | null {
  if (forcedCity) return forcedCity;
  const cityPairs: [RegExp, string][] = [
    [/muzaffarabad/i, 'مظفرآباد'],
    [/mirpur\s*mathelo/i, 'میرپور ماتھیلو'],
    [/mirpur\s*khas/i, 'میرپور خاص'],
    [/\bmirpur\b/i, 'میرپور'],
    [/rawalakot/i, 'راولاکوٹ'],
    [/kotli/i, 'کوٹلی'],
    [/bhimber/i, 'بھمبر'],
    [/bagh\b/i, 'باغ'],
    [/islamabad/i, 'اسلام آباد'],
    [/rawalpindi/i, 'راولپنڈی'],
    [/lahore/i, 'لاہور'],
    [/karachi/i, 'کراچی'],
    [/peshawar/i, 'پشاور'],
    [/quetta/i, 'کوئٹہ'],
    [/multan/i, 'ملتان'],
    [/faisalabad/i, 'فیصل آباد'],
    [/sialkot/i, 'سیالکوٹ'],
    [/murree/i, 'مری'],
    [/karak/i, 'کرک'],
    [/pishin/i, 'پشین'],
    [/panjgur/i, 'پنجگور'],
    [/loralai/i, 'لورالائی'],
    [/wah\b/i, 'واہ کینٹ'],
    [/gilgit/i, 'گلگت'],
  ];
  for (const [regex, label] of cityPairs) {
    if (regex.test(text)) return label;
  }
  return null;
}

async function fetchWithTimeout(url: string, timeoutMs = 5500): Promise<Response> {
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

async function scrapeIlmkidunyaJobsUrl(
  url: string,
  sourceLabel: string,
  todayIso: string,
  options: { forcedRegion?: JobRegion; forcedCity?: string; forcedSector?: JobSector } = {}
): Promise<LiveJobCandidate[]> {
  const results: LiveJobCandidate[] = [];
  try {
    const res = await fetchWithTimeout(url, 5500);
    if (!res.ok) return results;
    const html = await res.text();
    const $ = cheerio.load(html);

    const seen = new Set<string>();
    $('.box-left').each((_, leftEl) => {
      const boxLeft = $(leftEl);
      const container = boxLeft.parent();
      const boxRight = container.find('.box-right').first();
      if (!boxRight.length) return;

      const postedRaw = boxLeft.find('strong').first().text().trim();
      const orgName = boxLeft.find('a').first().text().replace(/\s+/g, ' ').trim();
      if (!orgName || orgName.length < 3) return;

      const paragraphs = boxRight
        .find('ul li p')
        .map((__, p) => $(p).text().replace(/\s+/g, ' ').trim())
        .get()
        .filter(Boolean);

      const postRole = paragraphs[0] || 'ملازمت کا موقع';
      const vacanciesRaw = paragraphs.find((p) => /\bjobs?\b/i.test(p)) || null;
      const boxRightText = boxRight.text().replace(/\s+/g, ' ').trim();
      const lastDateMatch = boxRightText.match(/Last Date\s*([0-9]{1,2}[-\/\s][A-Za-z]{3,9}[-\/\s][0-9]{2,4})/i);
      const deadline = parseFlexibleDateToIso(lastDateMatch?.[1] || boxRightText);

      // ختم شدہ تاریخ والی جاب شامل نہ کریں
      if (!deadline || deadline < todayIso) return;

      const viewHref = boxRight.find('a[href*="/jobs/"]').last().attr('href') || boxLeft.find('a').first().attr('href') || '';
      const applyUrl = viewHref.startsWith('http')
        ? viewHref
        : viewHref.startsWith('/')
        ? `https://www.ilmkidunya.com${viewHref}`
        : url;

      if (seen.has(applyUrl)) return;
      seen.add(applyUrl);

      const combinedText = `${orgName} ${postRole} ${viewHref}`;
      const region = detectRegion(combinedText, options.forcedRegion);
      const sector = detectSector(combinedText, options.forcedSector);
      const city = inferCityFromText(combinedText, options.forcedCity);
      const postedIso = parseFlexibleDateToIso(postedRaw) || todayIso;

      results.push({
        title: `${postRole} — ${orgName}`,
        organization: orgName,
        region,
        city,
        sector,
        vacancies: vacanciesRaw ? vacanciesRaw.replace(/Jobs?/i, 'آسامیاں').trim() : null,
        newspaper: null,
        posted_date: postedIso,
        deadline,
        apply_url: applyUrl,
        description: `${orgName} میں ${postRole} کی اسامیوں کا اعلان کر دیا گیا ہے۔ ${
          city ? `مقام: ${city} (${region})۔ ` : `علاقہ: ${region}۔ `
        }اہلیت و شرائط دیکھ کر مقررہ آخری تاریخ سے قبل آن لائن یا اشتہار کے مطابق درخواست جمع کروائیں۔`,
        is_active: true,
        source_feed: sourceLabel,
      });
    });
  } catch (err) {
    console.warn(`[Jobs Sync] Failed scraping ${url}:`, err);
  }
  return results;
}

async function scrapeJobsAlert(todayIso: string): Promise<LiveJobCandidate[]> {
  const results: LiveJobCandidate[] = [];
  try {
    const res = await fetchWithTimeout('https://jobsalert.pk/', 5500);
    if (!res.ok) return results;
    const html = await res.text();
    const $ = cheerio.load(html);

    const seen = new Set<string>();
    $('table tr').each((_, tr) => {
      const tds = $(tr)
        .find('td')
        .map((__, td) => $(td).text().replace(/\s+/g, ' ').trim())
        .get();
      if (tds.length < 4) return;

      const postedIso = parseFlexibleDateToIso(tds[0]);
      const rawTitle = tds[1] || '';
      const newspaper = tds[2] || null;
      const deadline = parseFlexibleDateToIso(tds[3]);
      const href = $(tr).find('a').first().attr('href') || '';

      if (!rawTitle || !href.startsWith('http')) return;
      if (!deadline || deadline < todayIso) return;
      if (seen.has(href)) return;
      seen.add(href);

      const cleanTitle = cleanTitleText(rawTitle);
      const organization = extractOrganizationFromTitle(rawTitle);
      const region = detectRegion(rawTitle);
      const sector = detectSector(rawTitle);
      const city = inferCityFromText(rawTitle);

      results.push({
        title: cleanTitle || rawTitle,
        organization,
        region,
        city,
        sector,
        vacancies: null,
        newspaper: newspaper && newspaper.length <= 25 ? newspaper : null,
        posted_date: postedIso || todayIso,
        deadline,
        apply_url: href,
        description: `${organization} کی جانب سے ${
          newspaper ? `روزنامہ ${newspaper} میں ` : ''
        }نئی ملازمتوں کا اشتہار جاری کر دیا گیا ہے۔ ${city ? `شہر: ${city}۔ ` : ''}مکمل اشتہار و طریقہ کار دیکھنے کے لیے نیچے لنک پر کلک کریں۔`,
        is_active: true,
        source_feed: 'JobsAlert Pakistan',
      });
    });
  } catch (err) {
    console.warn('[Jobs Sync] JobsAlert failed:', err);
  }
  return results;
}

async function scrapePakistanJobsBank(
  url: string,
  todayIso: string,
  forcedRegion?: JobRegion
): Promise<LiveJobCandidate[]> {
  const results: LiveJobCandidate[] = [];
  const minRecentPostedIso = addDaysIso(todayIso, -21);
  try {
    const res = await fetchWithTimeout(url, 5500);
    if (!res.ok) return results;
    const html = await res.text();
    const $ = cheerio.load(html);

    const seen = new Set<string>();
    $('tr').each((_, tr) => {
      const linkEl = $(tr).find('a[href*="/Jobs/"]').first();
      const href = linkEl.attr('href') || '';
      if (!href) return;

      const applyUrl = href.startsWith('http') ? href : `https://www.pakistanjobsbank.com${href}`;
      if (seen.has(applyUrl)) return;

      const rowText = $(tr).text().replace(/\s+/g, ' ').trim();
      const linkTitle = linkEl.text().replace(/\s+/g, ' ').trim();
      if (!linkTitle || linkTitle.length < 10) return;
      // اسکالرشپ / فری کورسز کو جابز سے الگ رکھیں
      if (/scholarship|free courses/i.test(linkTitle)) return;

      const postedIso = parseFlexibleDateToIso(rowText.slice(0, 30));
      if (!postedIso || postedIso < minRecentPostedIso) return;

      seen.add(applyUrl);

      const cleanTitle = cleanTitleText(linkTitle);
      const organization = extractOrganizationFromTitle(linkTitle);
      const region = detectRegion(`${linkTitle} ${rowText}`, forcedRegion);
      const sector = detectSector(linkTitle);
      const city = inferCityFromText(`${linkTitle} ${rowText}`);
      const npMatch = rowText.match(/-\s*(Dawn|Jang|The News|The Nation|Express|Nawaiwaqt|Dunya|Khabrain)\b/i);

      results.push({
        title: cleanTitle || linkTitle,
        organization,
        region,
        city,
        sector,
        vacancies: null,
        newspaper: npMatch?.[1] || null,
        posted_date: postedIso,
        deadline: addDaysIso(postedIso, 15),
        apply_url: applyUrl,
        description: `${organization} میں بھرتیوں کا تازہ اشتہار شائع ہوا ہے۔ تفصیلات، مطلوبہ قابلیت اور آن لائن/فارم اپلائی کی ہدایات اشتہار میں موجود ہیں۔`,
        is_active: true,
        source_feed: forcedRegion === 'آزاد کشمیر' ? 'PakistanJobsBank AJK' : 'PakistanJobsBank',
      });
    });
  } catch (err) {
    console.warn(`[Jobs Sync] PJB failed for ${url}:`, err);
  }
  return results;
}

let lastJobsSyncAt = 0;
let cachedLiveJobs: Job[] = [];

export async function syncLiveJobs(options: { force?: boolean } = {}): Promise<{
  skipped: boolean;
  jobs: Job[];
  scrapedCount: number;
  inserted: number;
  dbPersisted: boolean;
  dbNote?: string;
}> {
  const todayIso = getTodayPktIso();
  const now = Date.now();
  const COOLDOWN_MS = 10 * 60 * 1000;

  if (!options.force && cachedLiveJobs.length > 0 && now - lastJobsSyncAt < COOLDOWN_MS) {
    return {
      skipped: true,
      jobs: cachedLiveJobs.filter((j) => !j.deadline || j.deadline >= todayIso),
      scrapedCount: cachedLiveJobs.length,
      inserted: 0,
      dbPersisted: false,
    };
  }

  // تمام پاکستان و آزاد کشمیر کے لائیو ذرائع بیک وقت فیچ کریں
  const batches = await Promise.all([
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/', 'Ilmkidunya Pakistan Jobs', todayIso),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/industry/govt-service', 'Ilmkidunya Govt Jobs', todayIso, {
      forcedSector: 'سرکاری',
    }),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/city-wise/jobs-in-muzaffarabad', 'Ilmkidunya Muzaffarabad (AJK)', todayIso, {
      forcedRegion: 'آزاد کشمیر',
      forcedCity: 'مظفرآباد',
    }),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/city-wise/jobs-in-mirpur', 'Ilmkidunya Mirpur (AJK)', todayIso, {
      forcedRegion: 'آزاد کشمیر',
      forcedCity: 'میرپور',
    }),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/city-wise/jobs-in-rawalakot', 'Ilmkidunya Rawalakot (AJK)', todayIso, {
      forcedRegion: 'آزاد کشمیر',
      forcedCity: 'راولاکوٹ',
    }),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/city-wise/jobs-in-bhimber', 'Ilmkidunya Bhimber (AJK)', todayIso, {
      forcedRegion: 'آزاد کشمیر',
      forcedCity: 'بھمبر',
    }),
    scrapeIlmkidunyaJobsUrl('https://www.ilmkidunya.com/jobs/city-wise/jobs-in-bagh', 'Ilmkidunya Bagh (AJK)', todayIso, {
      forcedRegion: 'آزاد کشمیر',
      forcedCity: 'باغ',
    }),
    scrapeJobsAlert(todayIso),
    scrapePakistanJobsBank('https://www.pakistanjobsbank.com/', todayIso),
    scrapePakistanJobsBank('https://www.pakistanjobsbank.com/Loc/AJK/', todayIso, 'آزاد کشمیر'),
  ]);

  const combined = batches.flat();
  const dedupedMap = new Map<string, LiveJobCandidate>();

  for (const item of combined) {
    const dedupeKey = `${item.organization.toLowerCase().slice(0, 35)}::${item.title.toLowerCase().slice(0, 40)}::${item.region}::${item.city || ''}`;
    if (!dedupedMap.has(dedupeKey)) {
      dedupedMap.set(dedupeKey, item);
    }
  }

  const deduped = Array.from(dedupedMap.values())
    .sort((a, b) => {
      // آزاد کشمیر کی فعال جابز کبھی بھی کیپ کی وجہ سے کٹ نہ ہوں
      if (a.region === 'آزاد کشمیر' && b.region !== 'آزاد کشمیر') return -1;
      if (b.region === 'آزاد کشمیر' && a.region !== 'آزاد کشمیر') return 1;
      const dateA = a.posted_date || '0000-00-00';
      const dateB = b.posted_date || '0000-00-00';
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
    })
    .slice(0, 85);

  const mappedJobs: Job[] = deduped.map((item, idx) => ({
    id: `live-job-${idx}-${Buffer.from(item.apply_url).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)}`,
    ...item,
    created_at: new Date().toISOString(),
  }));

  let dbPersisted = false;
  let inserted = 0;
  let dbNote: string | undefined;
  let finalJobs = mappedJobs;

  const supabase = getSupabaseAdmin();
  if (supabase && deduped.length > 0) {
    try {
      await supabase.from('jobs').delete().lt('deadline', todayIso);
      const { data: existingRows, error: fetchErr } = await supabase
        .from('jobs')
        .select('*')
        .eq('is_active', true)
        .or(`deadline.gte.${todayIso},deadline.is.null`)
        .order('posted_date', { ascending: false })
        .limit(80);

      if (!fetchErr && existingRows) {
        const existingKeys = new Set(
          existingRows.map(
            (r) =>
              `${String(r.organization || '').toLowerCase().slice(0, 35)}::${String(r.title || '').toLowerCase().slice(0, 40)}`
          )
        );
        const toInsert = deduped
          .filter(
            (c) =>
              !existingKeys.has(
                `${c.organization.toLowerCase().slice(0, 35)}::${c.title.toLowerCase().slice(0, 40)}`
              )
          )
          .slice(0, 40);

        if (toInsert.length > 0) {
          const { error: insErr } = await supabase.from('jobs').insert(toInsert);
          if (!insErr) {
            inserted = toInsert.length;
            dbPersisted = true;
          } else {
            dbNote = insErr.message;
          }
        } else {
          dbPersisted = true;
        }

        const { data: freshRows } = await supabase
          .from('jobs')
          .select('*')
          .eq('is_active', true)
          .or(`deadline.gte.${todayIso},deadline.is.null`)
          .order('posted_date', { ascending: false })
          .limit(80);

        if (freshRows && freshRows.length > 0) {
          finalJobs = freshRows as Job[];
        }
      } else if (fetchErr) {
        dbNote = fetchErr.message;
      }
    } catch (e: unknown) {
      dbNote = e instanceof Error ? e.message : String(e);
    }
  }

  if (finalJobs.length > 0) {
    cachedLiveJobs = finalJobs;
    lastJobsSyncAt = now;
  }

  return {
    skipped: false,
    jobs: finalJobs,
    scrapedCount: combined.length,
    inserted,
    dbPersisted,
    dbNote,
  };
}
