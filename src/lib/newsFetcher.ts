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
  /Hide from Homepage|Show on Homepage/i,
  /copyright:\s*show/i,
  /^(?:SEO\s+)?title:\s*/i,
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

const EXTRA_END_BOILERPLATE_REGEX =
  /\s*(?:تجزیہ و پسِ منظر:\s*)?(?:قومی سطح پر|آزاد جموں و کشمیر اور خطے کے سماجی|عالمی سفارت کاری اور بین الاقوامی|معاشی اور کاروباری نقطۂ نظر سے|کھیلوں کے میدان میں|جدید ٹیکنالوجی اور ڈیجیٹل دنیا کے تناظر میں|طبی و صحتِ عامہ کے حوالے سے|سماجی و انسانی دلچسپی کے لحاظ سے)[\s\S]*?(?:ڈیسک\s*—\s*ماخذ:[^\n)]+\))?\s*$/g;

export function stripUnnecessaryNewsSuffix(text: string): string {
  return text
    .replace(EXTRA_END_BOILERPLATE_REGEX, '')
    .replace(/\s*\([^)]*ڈیسک\s*—\s*ماخذ:[^)]*\)\s*$/g, '')
    .replace(/\n*\s*(?:SEO\s+)?title:[\s\S]*?(?:Hide from Homepage|Show on Homepage)\s*$/gi, '')
    .replace(/\s*copyright:\s*show[\s\S]*?(?:Hide from Homepage|Show on Homepage)\s*$/gi, '')
    .trim();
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
        const finalContent = stripUnnecessaryNewsSuffix(
          analysisText ? `${reportBody}\n\nتجزیہ و پسِ منظر:\n${analysisText}` : reportBody || sourceBody
        );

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

  // فال بیک: اگر GEMINI_API_KEY دستیاب نہ ہو یا کام نہ کرے تو صرف اصل اور مکمل خبر بغیر کسی غیر ضروری اضافی جملے کے محفوظ کریں
  const paragraphs = sourceBody
    .split(/\n{2,}/)
    .map((p) => cleanParagraph(p))
    .filter((p) => p.length > 0 && !isBoilerplateParagraph(p));

  const selectedParagraphs: string[] = [];
  let accLen = 0;
  for (const p of paragraphs) {
    if (selectedParagraphs.length >= 12 || (accLen > 4200 && selectedParagraphs.length >= 3)) break;
    selectedParagraphs.push(p);
    accLen += p.length;
  }

  const completeReport =
    selectedParagraphs.length > 0
      ? selectedParagraphs.join('\n\n')
      : cleanTitle;

  const cleanReport = stripUnnecessaryNewsSuffix(completeReport);
  const summary = buildCleanSummary(cleanTitle, cleanReport);

  return {
    title: cleanTitle,
    slug: generateLocalSlug(cleanTitle),
    meta_description: `${cleanTitle}۔ ${summary.slice(0, 130)}`,
    summary,
    content: cleanReport,
    keywords: [categoryUrdu, 'پاکستان', 'تازہ ترین'],
    usedAi: false,
  };
}
