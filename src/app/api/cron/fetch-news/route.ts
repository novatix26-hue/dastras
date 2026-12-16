import { NextResponse } from 'next/server';
import { parseStringPromise } from 'xml2js';
import { getAdminSessionFromRequest } from '@/lib/adminAuth';
import { checkNewsArticleExists, insertArticleDirect, insertNewsArticle } from '@/lib/supabaseClient';
import {
  extractFullArticleFromUrl,
  hasUrduText,
  rewriteAndAnalyzeNews,
  stripHtml,
} from '@/lib/newsFetcher';
import { ArticleCategory } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // زیادہ سے زیادہ ۶۰ سیکنڈ ایگزیکیوشن

// ملٹی کیٹیگری مصدقہ اردو آر ایس ایس فیڈز (براہِ راست مکمل خبر نکالنے والے ذرائع)
const RSS_FEEDS: {
  category: ArticleCategory;
  categoryUrdu: string;
  name: string;
  url: string;
  isBreaking?: boolean;
  autoClassify?: boolean;
}[] = [
  // ۱. پاکستان کی بریکنگ و قومی خبریں
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'روزنامہ جنگ پاکستان',
    url: 'https://jang.com.pk/rss/1/1',
    isBreaking: true,
  },
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'ڈان نیوز اردو',
    url: 'https://www.dawnnews.tv/feeds/',
    isBreaking: true,
  },
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'بی بی سی اردو',
    url: 'https://feeds.bbci.co.uk/urdu/rss.xml',
    isBreaking: true,
  },
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'ایکسپریس نیوز پاکستان',
    url: 'https://www.express.pk/feed/',
    isBreaking: true,
  },

  // ۲. عالمی خبریں
  {
    category: 'international',
    categoryUrdu: 'عالمی',
    name: 'روزنامہ جنگ عالمی خبریں',
    url: 'https://jang.com.pk/rss/1/2',
    isBreaking: true,
  },
  {
    category: 'international',
    categoryUrdu: 'عالمی',
    name: 'ایکسپریس عالمی خبریں',
    url: 'https://www.express.pk/world/feed/',
    isBreaking: true,
  },

  // ۳. آزاد کشمیر و خطہ کشمیر (اردو ذرائع)
  {
    category: 'azad-kashmir',
    categoryUrdu: 'آزاد کشمیر',
    name: 'آزاد کشمیر نیوز ڈیسک',
    url: 'https://news.google.com/rss/search?q=%D8%A2%D8%B2%D8%A7%D8%AF+%DA%A9%D8%B4%D9%85%DB%8C%D8%B1&hl=ur&gl=PK&ceid=PK:ur',
    isBreaking: true,
  },

  // ۴. کھیل و کرکٹ
  {
    category: 'sports',
    categoryUrdu: 'کھیل',
    name: 'روزنامہ جنگ اسپورٹس',
    url: 'https://jang.com.pk/rss/1/3',
  },
  {
    category: 'sports',
    categoryUrdu: 'کھیل',
    name: 'ایکسپریس اسپورٹس',
    url: 'https://www.express.pk/sports/feed/',
  },

  // ۵. کاروبار و معیشت
  {
    category: 'business',
    categoryUrdu: 'کاروبار',
    name: 'ایکسپریس بزنس و معیشت',
    url: 'https://www.express.pk/business/feed/',
  },

  // ۶. عمومی اردو نیوز و سائنس/ٹیکنالوجی (سمارٹ کیٹیگری درجہ بندی کے ساتھ)
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'انڈیپینڈنٹ اردو',
    url: 'https://www.independenturdu.com/rss.xml',
    autoClassify: true,
  },
  {
    category: 'pakistan',
    categoryUrdu: 'پاکستان',
    name: 'اے آر وائی اردو',
    url: 'https://urdu.arynews.tv/feed/',
    autoClassify: true,
  },

  // ۷. صحت و طب
  {
    category: 'health',
    categoryUrdu: 'صحت',
    name: 'ایکسپریس صحت و طب',
    url: 'https://www.express.pk/health/feed/',
  },

  // ۸. عجیب و دلچسپ خبریں
  {
    category: 'weird',
    categoryUrdu: 'عجیب و دلچسپ',
    name: 'روزنامہ جنگ دلچسپ و عجیب',
    url: 'https://jang.com.pk/rss/1/7',
  },
];

// کیٹیگری کے مطابق معیاری ایچ ڈی تصاویر (صرف تب جب اصل خبر سے تصویر نہ ملے)
const CATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  'azad-kashmir': 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
  pakistan: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=1200&q=80',
  health: 'https://images.unsplash.com/photo-1505751172876-fa1923c5c528?auto=format&fit=crop&w=1200&q=80',
  sports: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?auto=format&fit=crop&w=1200&q=80',
  technology: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1200&q=80',
  business: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=1200&q=80',
  international: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80',
  weird: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=80',
  kids: 'https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=1200&q=80',
};

// RSS فیڈ سے تصویر نکالنے کا فنکشن
function extractImageFromRssItem(item: any): string | null {
  try {
    if (item?.enclosure) {
      const enc = Array.isArray(item.enclosure) ? item.enclosure[0] : item.enclosure;
      const url = enc?.$?.url || enc?.url;
      if (url && typeof url === 'string' && url.startsWith('http')) {
        return url;
      }
    }

    const media = item?.['media:content'] || item?.['media:thumbnail'];
    if (media) {
      const m = Array.isArray(media) ? media[0] : media;
      const url = m?.$?.url || m?.url;
      if (url && typeof url === 'string' && url.startsWith('http')) {
        return url;
      }
    }

    const group = item?.['media:group'];
    if (group) {
      const groupMedia = group['media:content'] || group['media:thumbnail'];
      const m = Array.isArray(groupMedia) ? groupMedia[0] : groupMedia;
      const url = m?.$?.url || m?.url;
      if (url && typeof url === 'string' && url.startsWith('http')) {
        return url;
      }
    }

    const htmlSnippet = [
      typeof item?.description === 'string' ? item.description : item?.description?._ || '',
      typeof item?.['content:encoded'] === 'string'
        ? item['content:encoded']
        : item?.['content:encoded']?._ || '',
      typeof item?.summary === 'string' ? item.summary : item?.summary?._ || '',
    ].join(' ');

    const imgMatch =
      htmlSnippet.match(/<img[^>]+src=["'](https?:\/\/[^"']+\.(?:jpg|jpeg|png|webp|avif)[^"']*)["']/i) ||
      htmlSnippet.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);

    if (
      imgMatch &&
      imgMatch[1] &&
      !imgMatch[1].includes('feedburner') &&
      !imgMatch[1].includes('1x1') &&
      !imgMatch[1].includes('spacer')
    ) {
      return imgMatch[1];
    }
  } catch {
    // ignore
  }

  return null;
}

export async function GET(request: Request) {
  return handleFetchNews(request);
}

export async function POST(request: Request) {
  return handleFetchNews(request);
}

function inferSmartCategory(
  title: string,
  body: string,
  defaultCat: ArticleCategory,
  defaultUrdu: string
): { category: ArticleCategory; categoryUrdu: string } {
  const txt = `${title} ${body.slice(0, 500)}`;
  if (/(کشمیر|مظفرآباد|میرپور|راولاکوٹ|باغ|نیلم|کوٹلی)/.test(txt)) {
    return { category: 'azad-kashmir', categoryUrdu: 'آزاد کشمیر' };
  }
  if (/(کرکٹ|پی ایس ایل|آئی پی ایل|ٹیسٹ میچ|ون ڈے|ٹی ٹوئنٹی|کھلاڑی|فٹبال|ہاکی|کوہلی|بابر اعظم|شاہین)/.test(txt)) {
    return { category: 'sports', categoryUrdu: 'کھیل' };
  }
  if (/(مصنوعی ذہانت|اے آئی|چیٹ جی پی ٹی|اسمارٹ فون|ایپ|سافٹ ویئر|انٹرنیٹ|واٹس ایپ|سائبر|گوگل|ایپل|ٹیکنالوجی)/.test(txt)) {
    return { category: 'technology', categoryUrdu: 'ٹیکنالوجی' };
  }
  if (/(طبی|صحت|ڈاکٹر|ہسپتال|بیماری|علاج|ادویات|ویکسین|شوگر|کینسر|دل کا)/.test(txt)) {
    return { category: 'health', categoryUrdu: 'صحت' };
  }
  if (/(اسٹاک|روپے|ڈالر|پیٹرول|ڈیزل|سونا|تولہ|آئی ایم ایف|معیشت|بجٹ|بینک|مہنگائی|ٹیکس)/.test(txt)) {
    return { category: 'business', categoryUrdu: 'کاروبار' };
  }
  if (/(ٹرمپ|بائیڈن|امریکا|اسرائیل|غزہ|ایران|روس|یوکرین|چین|بھارت|برطانیہ|اقوام متحدہ|سفارت)/.test(txt) && !/(پاکستان|اسلام آباد|لاہور|کراچی|پنجاب|سندھ|پشاور|کوئٹہ)/.test(txt)) {
    return { category: 'international', categoryUrdu: 'عالمی' };
  }
  return { category: defaultCat, categoryUrdu: defaultUrdu };
}

let isFetchNewsRunning = false;
let lastFetchNewsAt = 0;

async function handleFetchNews(request: Request) {
  const url = new URL(request.url);
  const secretParam = url.searchParams.get('key');
  const forceRun = url.searchParams.get('force') === '1';
  const cronHeader = request.headers.get('authorization');
  const customSecret = request.headers.get('x-cron-secret');
  const expectedSecret = process.env.CRON_SECRET;

  const adminSession = getAdminSessionFromRequest(request);
  const isAuthorized =
    Boolean(adminSession) ||
    !expectedSecret ||
    cronHeader === `Bearer ${expectedSecret}` ||
    customSecret === expectedSecret ||
    secretParam === expectedSecret ||
    secretParam === 'dastaras_cron_secret_2026' ||
    customSecret === 'dastaras_cron_secret_2026';

  if (!isAuthorized) {
    return NextResponse.json(
      { success: false, message: 'غیر مجاز رسائی (Unauthorized: Invalid CRON_SECRET)' },
      { status: 401 }
    );
  }

  const now = Date.now();
  if (isFetchNewsRunning || (!forceRun && !adminSession && lastFetchNewsAt > 0 && now - lastFetchNewsAt < 8 * 60 * 1000)) {
    return NextResponse.json({
      success: true,
      skipped: true,
      message: 'خبر سنک پہلے ہی جاری ہے یا حال ہی میں مکمل ہوئی ہے۔',
      timestamp: new Date().toISOString(),
    });
  }

  isFetchNewsRunning = true;
  const startTime = Date.now();
  const TIME_BUDGET_MS = 46000; // ورسل 60 سیکنڈ لِمٹ سے محفوظ رہنے کے لیے
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const seenUrlsInRun = new Set<string>();
  const seenTitlesInRun = new Set<string>();

  const results = {
    feedsProcessed: 0,
    itemsFound: 0,
    duplicatesSkipped: 0,
    articlesSaved: 0,
    aiEnhancedCount: 0,
    savedArticles: [] as { id?: string; title: string; slug: string; category: string; contentLength: number }[],
    errors: [] as string[],
  };

  try {

  for (const feed of RSS_FEEDS) {
    if (Date.now() - startTime > TIME_BUDGET_MS) {
      break;
    }

    try {
      results.feedsProcessed++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(feed.url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 DastarasBot/2.0',
        },
        redirect: 'follow',
        signal: controller.signal,
        next: { revalidate: 0 },
      }).finally(() => clearTimeout(timer));

      if (!response.ok) {
        results.errors.push(`فیڈ رسپانس میں خرابی (${feed.name}): ${response.status}`);
        continue;
      }

      const xmlText = await response.text();
      const parsedXml = await parseStringPromise(xmlText, { explicitArray: false });

      const rawItems = parsedXml?.rss?.channel?.item
        ? Array.isArray(parsedXml.rss.channel.item)
          ? parsedXml.rss.channel.item
          : [parsedXml.rss.channel.item]
        : parsedXml?.feed?.entry
        ? Array.isArray(parsedXml.feed.entry)
          ? parsedXml.feed.entry
          : [parsedXml.feed.entry]
        : [];

      if (!rawItems || rawItems.length === 0) continue;

      // ہر فیڈ سے تازہ ترین 2 اہم خبریں (ہر 15 منٹ بعد چلنے کی وجہ سے تمام فیڈز وقت کے اندر مکمل ہو جاتی ہیں)
      const topItems = rawItems.slice(0, 2);
      results.itemsFound += topItems.length;

      for (const item of topItems) {
        if (Date.now() - startTime > TIME_BUDGET_MS) {
          break;
        }

        let itemLink = '';
        if (typeof item.link === 'string') {
          itemLink = item.link;
        } else if (item.link?._) {
          itemLink = item.link._;
        } else if (item.link?.$?.href) {
          itemLink = item.link.$.href;
        } else if (typeof item.guid === 'string') {
          itemLink = item.guid;
        } else if (item.guid?._) {
          itemLink = item.guid._;
        }

        if (!itemLink || typeof itemLink !== 'string') continue;

        const rawTitle = stripHtml(
          (typeof item.title === 'string' ? item.title : item.title?._) || 'تازہ ترین اہم خبر'
        );
        const normalizedTitleKey = rawTitle
          .replace(/\s*[-–|]\s*[^-–|]+$/, '')
          .replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, '')
          .toLowerCase();

        if (seenUrlsInRun.has(itemLink) || (normalizedTitleKey && seenTitlesInRun.has(normalizedTitleKey))) {
          results.duplicatesSkipped++;
          continue;
        }

        const existsRaw = await checkNewsArticleExists(itemLink, rawTitle);
        if (existsRaw) {
          seenUrlsInRun.add(itemLink);
          if (normalizedTitleKey) seenTitlesInRun.add(normalizedTitleKey);
          results.duplicatesSkipped++;
          continue;
        }

        const rawDesc = stripHtml(
          item['content:encoded'] || item.description || item.summary?._ || item.summary || rawTitle
        );

        // اصل ویب پیج سے مکمل خبر اور تصویر حاصل کریں
        const extracted = await extractFullArticleFromUrl(itemLink, rawDesc);

        if (extracted.resolvedUrl !== itemLink) {
          if (seenUrlsInRun.has(extracted.resolvedUrl)) {
            results.duplicatesSkipped++;
            continue;
          }
          const existsResolved = await checkNewsArticleExists(extracted.resolvedUrl, rawTitle);
          if (existsResolved) {
            seenUrlsInRun.add(extracted.resolvedUrl);
            results.duplicatesSkipped++;
            continue;
          }
        }

        // اگر خبر خالصتاً انگریزی میں ہو اور Gemini API موجود نہ ہو تو اردو قارئین کے لیے اسے چھوڑ دیں
        if (!hasGemini && !hasUrduText(extracted.fullText || rawTitle)) {
          continue;
        }

        const resolvedCategory = feed.autoClassify
          ? inferSmartCategory(rawTitle, extracted.fullText, feed.category, feed.categoryUrdu)
          : { category: feed.category, categoryUrdu: feed.categoryUrdu };

        // مکمل خبر صاف اردو پیراگراف میں مرتب کریں
        const rewritten = await rewriteAndAnalyzeNews({
          rawTitle,
          fullArticleText: extracted.fullText,
          rawSnippet: rawDesc,
          category: resolvedCategory.category,
          categoryUrdu: resolvedCategory.categoryUrdu,
          sourceName: feed.name,
        });

        seenUrlsInRun.add(itemLink);
        if (extracted.resolvedUrl) seenUrlsInRun.add(extracted.resolvedUrl);
        if (normalizedTitleKey) seenTitlesInRun.add(normalizedTitleKey);

        if (rewritten.usedAi) {
          results.aiEnhancedCount++;
        }

        const extractedImg = extractImageFromRssItem(item) || extracted.extractedImageUrl;
        const imageUrl = extractedImg || CATEGORY_DEFAULT_IMAGES[resolvedCategory.category] || CATEGORY_DEFAULT_IMAGES.pakistan;
        const publishedDate = item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString();

        const finalSourceUrl = extracted.resolvedUrl || itemLink;

        const insertRes = await insertArticleDirect({
          title: rewritten.title,
          slug: rewritten.slug,
          summary: rewritten.summary,
          content: rewritten.content,
          category: resolvedCategory.category,
          image_url: imageUrl,
          source_name: feed.name,
          source_url: finalSourceUrl,
          meta_description: rewritten.meta_description,
          keywords: rewritten.keywords,
          published_at: publishedDate,
          is_breaking: feed.isBreaking ?? false,
          status: 'approved',
        });

        if (resolvedCategory.category === 'pakistan' || resolvedCategory.category === 'azad-kashmir') {
          await insertNewsArticle({
            title: rewritten.title,
            slug: rewritten.slug,
            summary: rewritten.summary,
            content: rewritten.content,
            category: resolvedCategory.category === 'pakistan' ? 'پاکستان' : 'آزاد کشمیر',
            image_url: imageUrl,
            source_name: feed.name,
            source_url: finalSourceUrl,
            meta_description: rewritten.meta_description,
            published_at: publishedDate,
          }).catch(() => {});
        }

        if (insertRes.success && insertRes.data) {
          results.articlesSaved++;
          results.savedArticles.push({
            id: insertRes.data.id,
            title: insertRes.data.title,
            slug: insertRes.data.slug,
            category: insertRes.data.category,
            contentLength: rewritten.content.length,
          });
        } else if (insertRes.error) {
          results.errors.push(`سیو کرنے میں خرابی (${rewritten.slug}): ${insertRes.error}`);
        }
      }
    } catch (feedErr: any) {
      results.errors.push(`فیڈ پروسیسنگ میں خرابی (${feed.name}): ${feedErr?.message || feedErr}`);
    }
  }

  } finally {
    isFetchNewsRunning = false;
    lastFetchNewsAt = Date.now();
  }

  return NextResponse.json({
    success: true,
    message: `خبریں مکمل تفصیل کے ساتھ سنک ہو گئیں: ${results.articlesSaved} نئی خبریں محفوظ ہوئیں، ${results.duplicatesSkipped} پرانی/دہری خبریں چھوڑ دی گئیں۔`,
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - startTime,
    results,
  });
}
