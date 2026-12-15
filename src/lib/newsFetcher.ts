import * as cheerio from 'cheerio';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ArticleCategory } from '@/lib/types';

export interface ExtractedArticle {
  fullText: string;
  paragraphs: string[];
  extractedImageUrl: string | null;
  resolvedUrl: string;
}

export interface RewrittenNewsResult {
  title: string;
  slug: string;
  meta_description: string;
  summary: string;
  content: string;
  keywords: string[];
  usedAi: boolean;
}

const REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ur,en-US;q=0.9,en;q=0.8',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
};

const BOILERPLATE_PATTERNS: RegExp[] = [
  /^فوٹو\s*[:：]/,
  /^فائل فوٹو/,
  /^،?\s*تصویر کا ذریعہ/,
  /^واٹس ایپ چینل/,
  /^مزید پڑھیں\s*[:：]?$/,
  /^یہ بھی پڑھیں\s*[:：]?/,
  /^پڑھیں\s*[:：]?$/,
  /^دیکھیں\s*[:：]?$/,
  /کم ڈیٹا استعمال کرنے کے لیے/,
  /پلے بیک سپورٹ دستیاب نہیں/,
  /بی بی سی پر کیوں اعتماد/,
  /بی بی سی اردو کی نئی ایپ/,
  /بی بی سی اردو اب واٹس ایپ/,
  /بریکنگ نیوز، فوری الرٹس، اور تفصیلی رپورٹس/,
  /نوٹ:\s*نئی ایپ برطانیہ اور امریکہ/,
  /اینڈرائیڈ صارفین/,
  /آئی او ایس صارفین/,
  /استعمال کے ضوابط/,
  /پرائیویسی پالیسی/,
  /تمام مواد کے جملہ حقوق/,
  /ایکسپریس میڈیا گروپ/,
  /ڈان نیوز براہ راست ملاحظہ/,
  /Subscribe to/i,
  /Copyright\s*©?/i,
  /Do not share or sell/i,
  /facebook\s*-->/i,
  /Messenger\s*Whatsapp/i,
  /^Live latest Urdu news/i,
  /^پہلا صفحہ\s+بریتھ پاکستان/,
  /^سیکشن\s+صفحۂ اول/,
];

export function stripHtml(html: unknown): string {
  if (!html) return '';
  const raw =
    typeof html === 'string'
      ? html
      : typeof (html as any)?._ === 'string'
      ? (html as any)._
      : String(html);

  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>?/gm, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanParagraph(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(فوٹو\s*[:：]\s*فائل|فائل فوٹو\s*[۔.]?\s*)/g, '')
    .trim();
}

function isBoilerplateParagraph(p: string): boolean {
  if (!p || p.length < 25) return true;
  if (!/[\u0600-\u06FFa-zA-Z]/.test(p)) return true;
  for (const pat of BOILERPLATE_PATTERNS) {
    if (pat.test(p)) return true;
  }
  return false;
}

export function hasUrduText(text: string): boolean {
  const urduMatches = text.match(/[\u0600-\u06FF]/g);
  return Boolean(urduMatches && urduMatches.length >= 15);
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * گوگل نیوز کے انکوڈڈ آر ایس ایس لنک سے اصل پبلشر یو آر ایل نکالنے کا فنکشن
 */
export async function resolveNewsUrl(rawUrl: string): Promise<string> {
  if (!rawUrl || !rawUrl.includes('news.google.com')) {
    return rawUrl;
  }

  try {
    const res = await fetchWithTimeout(rawUrl, { headers: REQUEST_HEADERS }, 8000);
    if (!res.ok) return rawUrl;
    const html = await res.text();
    const $ = cheerio.load(html);
    const dataP = $('c-wiz[data-p]').attr('data-p');

    if (dataP) {
      const obj = JSON.parse(dataP.replace('%.@.', '["garturlreq",'));
      const fReq = JSON.stringify([
        [['Fbv4je', JSON.stringify([...obj.slice(0, -6), ...obj.slice(-2)]), 'null', 'generic']],
      ]);
      const body = new URLSearchParams({ 'f.req': fReq }).toString();

      const postRes = await fetchWithTimeout(
        'https://news.google.com/_/DotsSplashUi/data/batchexecute',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': REQUEST_HEADERS['User-Agent'],
          },
          body,
        },
        8000
      );

      if (postRes.ok) {
        const text = await postRes.text();
        for (const line of text.split('\n')) {
          if (line.includes('garturlres')) {
            const parsed = JSON.parse(line);
            const inner = JSON.parse(parsed[0][2]);
            if (inner && typeof inner[1] === 'string' && inner[1].startsWith('http')) {
              return inner[1];
            }
          }
        }
      }
    }
  } catch {
    // خاموشی سے اصل یو آر ایل پر فال بیک
  }

  return rawUrl;
}

/**
 * اصل خبر کے ویب پیج سے مکمل متن اور تصویر نکالنے کا فنکشن
 */
export async function extractFullArticleFromUrl(
  articleUrl: string,
  fallbackSnippet = ''
): Promise<ExtractedArticle> {
  const resolvedUrl = await resolveNewsUrl(articleUrl);
  const cleanFallback = cleanParagraph(stripHtml(fallbackSnippet)).replace(/\.{2,}$/, '').trim();

  // اگر لنک ابھی بھی گوگل نیوز کا شیل ہو تو مزید اسکریپنگ سے گریز کریں
  if (resolvedUrl.includes('news.google.com')) {
    return {
      fullText: cleanFallback,
      paragraphs: cleanFallback ? [cleanFallback] : [],
      extractedImageUrl: null,
      resolvedUrl,
    };
  }

  try {
    const res = await fetchWithTimeout(resolvedUrl, { headers: REQUEST_HEADERS }, 9000);
    if (!res.ok) {
      return {
        fullText: cleanFallback,
        paragraphs: cleanFallback ? [cleanFallback] : [],
        extractedImageUrl: null,
        resolvedUrl,
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);

    // 1. میٹا تصویر نکالیں (og:image / twitter:image)
    const metaImg =
      $('meta[property="og:image"]').attr('content') ||
      $('meta[name="twitter:image"]').attr('content') ||
      null;
    const extractedImageUrl =
      metaImg &&
      metaImg.startsWith('http') &&
      !metaImg.includes('logo') &&
      !metaImg.includes('placeholder') &&
      !metaImg.includes('1x1')
        ? metaImg
        : null;

    // 2. JSON-LD سے articleBody چیک کریں
    let jsonLdBody = '';
    $('script[type="application/ld+json"]').each((_, el) => {
      try {
        const parsed = JSON.parse($(el).text());
        const nodes = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.['@graph'])
          ? parsed['@graph']
          : [parsed];
        for (const node of nodes) {
          if (typeof node?.articleBody === 'string' && node.articleBody.length > jsonLdBody.length) {
            jsonLdBody = cleanParagraph(stripHtml(node.articleBody));
          }
        }
      } catch {
        // invalid json-ld ignored
      }
    });

    // 3. غیر ضروری عناصر (مینو، سائیڈ بار، اشتہارات، متعلقہ خبریں) ہٹائیں
    $(
      'script, style, noscript, iframe, svg, nav, header, footer, aside, form, button, figcaption, ' +
        '[role="navigation"], [role="banner"], [role="contentinfo"], ' +
        '.sidebar, .related, .related-news, .related-posts, .related-stories, .most-popular, .popular, ' +
        '.comments, .social-share, .share-buttons, .share, .ad, .ads, .advertisement, .breadcrumb, .menu, .nav, .ticker, .tags'
    ).remove();

    // 4. معروف اردو و بین الاقوامی نیوز پورٹلز کے مخصوص سیلیکٹرز
    const selectors = [
      '.detail_view_content p', // روزنامہ جنگ
      '.story-text p', // ایکسپریس نیوز
      '.story__content p', // ڈان نیوز
      'main [data-component="text-block"] p', // بی بی سی اردو
      '.field--name-body p', // انڈیپینڈنٹ اردو
      '[itemprop="articleBody"] p',
      '.entry-content p', // اے آر وائی اردو و ورڈپریس سائٹس
      '.post-content p',
      '.article-content p',
      '.story-detail p',
      '.story-content p',
      'article p',
      'main p',
    ];

    let paragraphs: string[] = [];
    for (const sel of selectors) {
      const candidate = $(sel)
        .map((_, el) => cleanParagraph($(el).text()))
        .get()
        .filter((t) => !isBoilerplateParagraph(t));
      if (candidate.length >= 2 || (candidate.length === 1 && candidate[0].length > 180)) {
        paragraphs = candidate;
        break;
      }
    }

    // 5. فال بیک: سب سے زیادہ متن والا کنٹینر منتخب کریں
    if (paragraphs.length < 2) {
      let bestParas: string[] = [];
      let bestLen = 0;
      $('div, section, article, main').each((_, container) => {
        const ps = $(container)
          .children('p')
          .map((__, p) => cleanParagraph($(p).text()))
          .get()
          .filter((t) => !isBoilerplateParagraph(t));
        const total = ps.join(' ').length;
        if (total > bestLen) {
          bestLen = total;
          bestParas = ps;
        }
      });
      if (bestParas.join(' ').length > paragraphs.join(' ').length) {
        paragraphs = bestParas;
      }
    }

    // تکرار ختم کریں
    const seen = new Set<string>();
    const uniqueParas: string[] = [];
    for (const p of paragraphs) {
      if (!seen.has(p)) {
        seen.add(p);
        uniqueParas.push(p);
      }
    }

    let fullText = uniqueParas.join('\n\n');
    if (fullText.length < 250 && jsonLdBody.length > fullText.length + 100) {
      fullText = jsonLdBody;
    }

    if (!fullText || fullText.length < cleanFallback.length) {
      fullText = cleanFallback;
    }

    return {
      fullText,
      paragraphs: uniqueParas.length > 0 ? uniqueParas : cleanFallback ? [cleanFallback] : [],
      extractedImageUrl,
      resolvedUrl: res.url || resolvedUrl,
    };
  } catch {
    return {
      fullText: cleanFallback,
      paragraphs: cleanFallback ? [cleanFallback] : [],
      extractedImageUrl: null,
      resolvedUrl,
    };
  }
}

/**
 * جملے کے درمیان سے ٹوٹے بغیر مکمل اور بامعنی خلاصہ تیار کریں (کبھی ... پر ختم نہ ہو)
 */
export function buildCleanSummary(title: string, fullText: string): string {
  const source = cleanParagraph(fullText) || cleanParagraph(title);
  if (!source) return cleanParagraph(title);

  // اردو یا انگریزی مکمل جملوں میں تقسیم کریں
  const sentences = source
    .split(/(?<=[۔.؟!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && !s.endsWith('...') && !s.endsWith('…'));

  if (sentences.length > 0) {
    let summary = sentences[0];
    if (sentences.length > 1 && summary.length < 160) {
      summary = `${summary} ${sentences[1]}`;
    }
    if (!/[۔.؟!]$/.test(summary)) {
      summary += '۔';
    }
    return summary;
  }

  // اگر مکمل جملہ نہ ملا تو آخری مکمل لفظ پر ختم کر کے اردو ختمہ لگائیں
  const cleaned = source.replace(/\.{2,}$|…$/g, '').trim();
  if (cleaned.length <= 260) {
    return /[۔.؟!]$/.test(cleaned) ? cleaned : `${cleaned}۔`;
  }
  const cut = cleaned.slice(0, 260);
  const lastSpace = cut.lastIndexOf(' ');
  const safe = (lastSpace > 120 ? cut.slice(0, lastSpace) : cut).trim();
  return `${safe}۔`;
}

function inferAnalyticalTopic(combinedText: string, fallbackCategory: ArticleCategory): string {
  if (/(طبی|صحت|ڈاکٹر|ہسپتال|بیمار|علاج|ادویات|جنسی|سیکس|نفسیاتی|ورزش|غذائ|کینسر|ذیابیطس|دل کی دھڑکن)/.test(combinedText)) {
    return 'health';
  }
  if (/(کرکٹ|پی ایس ایل|آئی پی ایل|میچ|ٹیم|کھلاڑی|اسپورٹس|اولمپکس|فٹبال|ہاکی|ورلڈ کپ|بیٹسمین|باؤلر)/.test(combinedText)) {
    return 'sports';
  }
  if (/(اسٹاک|معیشت|معاشی|بینک|روپے|ڈالر|سونا|تولہ|پیٹرول|ڈیزل|بجلی|گیس|آئی ایم ایف|ٹیکس|برآمدات|درآمدات|مہنگائی|مانیٹری پالیسی)/.test(combinedText)) {
    return 'business';
  }
  if (/(مصنوعی ذہانت|اے آئی|چیٹ جی پی ٹی|ٹیکنالوجی|سافٹ ویئر|اسمارٹ فون|انٹرنیٹ|سائبر|ایپ|ڈیجیٹل|کمپیوٹر|ڈرون)/.test(combinedText)) {
    return 'technology';
  }
  if (/(کشمیر|مظفرآباد|میرپور|راولاکوٹ|باغ|نیلم|کوٹلی)/.test(combinedText)) {
    return 'azad-kashmir';
  }
  return fallbackCategory;
}

/**
 * خبر کے اصل مواد، اعداد و شمار اور موضوع کی بنیاد پر منفرد صحافتی تجزیہ تیار کریں (جب AI دستیاب نہ ہو)
 */
function generateContextualUrduAnalysis(
  title: string,
  fullText: string,
  category: ArticleCategory,
  categoryUrdu: string,
  sourceName: string
): string {
  const combined = `${title} ${fullText}`;
  const cleanTitle = title.replace(/\s*[-–|]\s*[^-–|]+$/, '').trim();
  const effectiveTopic = inferAnalyticalTopic(combined, category);

  // متن سے اہم اعداد و شمار یا فیصد/رقم نکالیں
  const numbersMatch = combined.match(/\d[\d,.]*\s*(?:فیصد|ارب|کروڑ|لاکھ|ہزار|ملین|بلین|روپے|ڈالر|افراد|میچ|رنز|وکٹ|گول|سال|ماہ|دن|میگاواٹ|کلومیٹر)?/g);
  const highlightedNumbers = Array.from(
    new Set((numbersMatch || []).map((n) => n.trim()).filter((n) => n.length >= 2))
  ).slice(0, 3);

  const numbersNote =
    highlightedNumbers.length > 0
      ? ` سامنے آنے والے اعداد و شمار (${highlightedNumbers.join('، ')}) اس پیش رفت کی عملی اہمیت اور وسعت کو واضح کرتے ہیں۔`
      : '';

  const categoryInsights: Record<string, string> = {
    pakistan: `قومی سطح پر "${cleanTitle}" سے متعلق یہ پیش رفت پالیسی سازی، گورننس اور عوامی مفادات کے تناظر میں خاص اہمیت رکھتی ہے۔${numbersNote} مبصرین کے نزدیک اس معاملے کے آئندہ مرحلے میں متعلقہ اداروں کے عملی اقدامات اور پارلیمانی یا انتظامی ردعمل کلیدی کردار ادا کریں گے۔`,
    'azad-kashmir': `آزاد جموں و کشمیر اور خطے کے سماجی و انتظامی ماحول میں "${cleanTitle}" کی خبر مقامی شہریوں کے لیے براہِ راست اہمیت رکھتی ہے۔${numbersNote} علاقائی مبصرین کا خیال ہے کہ ایسے معاملات پر بروقت پیش رفت عوامی سہولیات اور مقامی استحکام پر مثبت اثر ڈال سکتی ہے۔`,
    international: `عالمی سفارت کاری اور بین الاقوامی صورتحال کے پس منظر میں "${cleanTitle}" کا واقعہ علاقائی توازن اور عالمی معیشت و سیاست پر دور رس اثرات مرتب کر سکتا ہے۔${numbersNote} بین الاقوامی امور کے ماہرین کے مطابق اس پیش رفت کے اثرات آنے والے دنوں میں عالمی منڈیوں اور سفارتی روابط میں نمایاں طور پر دیکھے جا سکیں گے۔`,
    business: `معاشی اور کاروباری نقطۂ نظر سے "${cleanTitle}" کی پیش رفت مارکیٹ کے رجحانات، سرمایہ کاری اور مہنگائی کے دباؤ کو سمجھنے کے لیے اہم اشارہ ہے۔${numbersNote} معاشی تجزیہ کاروں کا ماننا ہے کہ کاروباری برادری اور صارفین دونوں کے لیے اس فیصلے یا تبدیلی کے اثرات آئندہ مالیاتی اشاریوں میں ظاہر ہوں گے۔`,
    sports: `کھیلوں کے میدان میں "${cleanTitle}" کا نتیجہ کھلاڑیوں کی حالیہ کارکردگی، ٹیم کی حکمتِ عملی اور شائقین کی توقعات کی عکاسی کرتا ہے۔${numbersNote} اسپورٹس مبصرین کے مطابق اس پیش رفت سے آئندہ مقابلوں میں ٹیم کے اعتماد اور درجہ بندی پر واضح فرق پڑ سکتا ہے۔`,
    technology: `جدید ٹیکنالوجی اور ڈیجیٹل دنیا کے تناظر میں "${cleanTitle}" اس بات کی علامت ہے کہ مصنوعی ذہانت اور سائنسی جدت روزمرہ زندگی اور صنعتوں کو تیزی سے بدل رہی ہے۔${numbersNote} ٹیک ماہرین کے نزدیک صارفین اور اداروں کے لیے ان نئی تبدیلیوں سے ہم آہنگ ہونا وقت کا اہم تقاضا بن چکا ہے۔`,
    health: `طبی و صحتِ عامہ کے حوالے سے "${cleanTitle}" کی رپورٹ قارئین میں آگاہی بڑھانے اور احتیاطی تدابیر اختیار کرنے کے لیے نہایت مفید ہے۔${numbersNote} ماہرینِ صحت اس بات پر زور دیتے ہیں کہ مستند طبی معلومات کی روشنی میں بروقت تشخیص، کھلی مشاورت اور متوازن طرزِ زندگی کئی پیچیدگیوں سے بچاؤ میں مددگار ثابت ہوتا ہے۔`,
    weird: `سماجی و انسانی دلچسپی کے لحاظ سے "${cleanTitle}" کا یہ منفرد واقعہ عام معمولات سے ہٹ کر قارئین کی توجہ کا مرکز بنا ہوا ہے۔${numbersNote} ماہرین کے مطابق ایسے غیر معمولی واقعات جدید دور میں معاشرتی رویوں اور انسانی تجسس کے نئے پہلو سامنے لاتے ہیں۔`,
  };

  const baseInsight =
    categoryInsights[effectiveTopic] ||
    `"${cleanTitle}" سے جڑی یہ پیش رفت اپنے شعبے میں غیر معمولی اہمیت کی حامل ہے۔${numbersNote} متعلقہ حلقوں اور ماہرین کے مطابق اس کے اثرات آنے والے دنوں میں مزید واضح ہو کر سامنے آئیں گے۔`;

  return `تجزیہ و پسِ منظر:\n${baseInsight} (${categoryUrdu} ڈیسک — ماخذ: ${sourceName})`;
}

function generateLocalSlug(title: string): string {
  const clean = title
    .trim()
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 75);
  return `${clean || 'news'}-${Date.now().toString().slice(-4)}-${Math.floor(100 + Math.random() * 900)}`;
}

/**
 * Gemini AI (یا اسمارٹ اردو سنتھیسائزر فال بیک) کے ذریعے مکمل خبر اور اپنے الفاظ میں تجزیہ تیار کریں
 */
export async function rewriteAndAnalyzeNews(params: {
  rawTitle: string;
  fullArticleText: string;
  rawSnippet: string;
  category: ArticleCategory;
  categoryUrdu: string;
  sourceName: string;
}): Promise<RewrittenNewsResult> {
  const { rawTitle, fullArticleText, rawSnippet, category, categoryUrdu, sourceName } = params;
  const cleanTitle = rawTitle.replace(/\s*[-–|]\s*[^-–|]+$/, '').trim() || rawTitle;
  const sourceBody =
    fullArticleText && fullArticleText.length > rawSnippet.length
      ? fullArticleText
      : cleanParagraph(stripHtml(rawSnippet)).replace(/\.{2,}$/, '').trim();

  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    const genAI = new GoogleGenerativeAI(apiKey);
    const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
    const truncatedInput = sourceBody.slice(0, 6500);

    const prompt = `آپ پاکستان کے صفِ اول کے اردو صحافی، سینئر ایڈیٹر اور حالاتِ حاضرہ کے تجزیہ کار ہیں۔
نیچے دی گئی مکمل خبر کا بغور مطالعہ کریں اور اسے دو حصوں میں مکمل طور پر منفرد (100% Plagiarism-Free) اور شستہ اردو میں تحریر کریں:
1) مکمل تفصیلی خبر (تمام اہم حقائق، ناموں، اعداد و شمار، تاریخوں اور بیانات سمیت — کوئی بات ادھوری نہ رہے)۔
2) اپنے الفاظ میں صحافتی تجزیہ و پسِ منظر (اس خبر کے اسباب، اہمیت، عوامی یا ملکی/عالمی اثرات اور مستقبل کے امکانات پر مدلل تبصرہ)۔

اہم ہدایات:
- خلاصہ (summary) دو مکمل جملوں پر مشتمل ہو جو اردو ختمہ (۔) پر ختم ہوں — ہرگز "..." یا ادھورا جملہ نہ لکھیں۔
- اگر اصل خبر انگریزی میں ہو تو اسے مکمل اور معیاری اردو میں منتقل کر کے تجزیہ لکھیں۔
- مکمل مضمون کم از کم 300 سے 500 الفاظ پر مشتمل ہو، 3 سے 4 واضح پیراگراف میں، اور آخر میں "تجزیہ و پسِ منظر:" کی ذیلی سرخی کے تحت 1 سے 2 پیراگراف کا جاندار تجزیہ شامل کریں۔
- کسی بھی فرضی یا غیر مصدقہ بات کا اضافہ نہ کریں۔

اصل عنوان: ${cleanTitle}
زمرہ: ${categoryUrdu} (${category})
اصل ذریعہ: ${sourceName}
خبر کا مکمل متن:
${truncatedInput}

صرف اور صرف درست JSON واپس کریں:
{
  "seo_title": "پرکشش اور واضح اردو سرخی",
  "slug": "short-english-seo-slug",
  "meta_description": "140 سے 160 حروف پر مشتمل مکمل میٹا تفصیل",
  "summary": "دو مکمل جملوں کا جامع خلاصہ جو ختمہ (۔) پر ختم ہو۔",
  "report_paragraphs": [
    "خبر کا پہلا تفصیلی پیراگراف",
    "خبر کا دوسرا تفصیلی پیراگراف",
    "خبر کا تیسرا تفصیلی پیراگراف"
  ],
  "analysis": "تجزیہ و پسِ منظر پر مشتمل اپنے الفاظ میں 1 تا 2 مکمل پیراگراف",
  "keywords": ["کلیدی لفظ 1", "کلیدی لفظ 2", "Keyword 3"]
}`;

    for (const modelName of modelsToTry) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        });
        const result = await model.generateContent(prompt);
        const text = result.response.text().trim();
        const cleanJson = text
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/, '')
          .replace(/```$/, '')
          .trim();
        const parsed = JSON.parse(cleanJson);

        const reportBody = Array.isArray(parsed.report_paragraphs)
          ? parsed.report_paragraphs.map((p: string) => cleanParagraph(p)).filter(Boolean).join('\n\n')
          : cleanParagraph(parsed.content || '');

        const analysisText = parsed.analysis ? cleanParagraph(parsed.analysis) : '';
        const finalContent = analysisText
          ? `${reportBody}\n\nتجزیہ و پسِ منظر:\n${analysisText}`
          : reportBody || sourceBody;

        const cleanSummary = buildCleanSummary(parsed.seo_title || cleanTitle, parsed.summary || finalContent);

        return {
          title: parsed.seo_title || cleanTitle,
          slug: generateLocalSlug(parsed.slug || parsed.seo_title || cleanTitle),
          meta_description: parsed.meta_description || cleanSummary.slice(0, 160),
          summary: cleanSummary,
          content: finalContent,
          keywords: Array.isArray(parsed.keywords) && parsed.keywords.length > 0
            ? parsed.keywords
            : [categoryUrdu, 'پاکستان', 'تازہ ترین'],
          usedAi: true,
        };
      } catch (err: any) {
        console.warn(`Gemini model ${modelName} failed:`, err?.message || err);
      }
    }
  }

  // فال بیک: اگر GEMINI_API_KEY دستیاب نہ ہو یا کام نہ کرے تو مکمل استخراج شدہ خبر + سیاق و سباق پر مبنی تجزیہ
  const paragraphs = sourceBody
    .split(/\n{2,}/)
    .map((p) => cleanParagraph(p))
    .filter((p) => p.length > 0);

  // اگر پیراگراف بہت زیادہ ہوں تو معقول حد (12 پیراگراف / ~4500 حروف) تک رکھیں تاکہ مکمل خبر محفوظ رہے
  const selectedParagraphs: string[] = [];
  let accLen = 0;
  for (const p of paragraphs) {
    if (selectedParagraphs.length >= 12 || (accLen > 3800 && selectedParagraphs.length >= 3)) break;
    selectedParagraphs.push(p);
    accLen += p.length;
  }

  const completeReport =
    selectedParagraphs.length > 0
      ? selectedParagraphs.join('\n\n')
      : hasUrduText(cleanTitle)
      ? cleanTitle
      : `${cleanTitle}`;

  const analysisSection = generateContextualUrduAnalysis(
    cleanTitle,
    completeReport,
    category,
    categoryUrdu,
    sourceName
  );

  const summary = buildCleanSummary(cleanTitle, completeReport);
  const content = `${completeReport}\n\n${analysisSection}`;

  return {
    title: cleanTitle,
    slug: generateLocalSlug(cleanTitle),
    meta_description: `${cleanTitle}۔ ${summary.slice(0, 130)}`,
    summary,
    content,
    keywords: [categoryUrdu, 'پاکستان', 'تازہ ترین', 'تجزیہ'],
    usedAi: false,
  };
}
