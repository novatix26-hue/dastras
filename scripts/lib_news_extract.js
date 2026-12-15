const cheerio = require('cheerio');

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'ur,en-US;q=0.9,en;q=0.8',
};

const BOILERPLATE_PATTERNS = [
  /^فوٹو\s*[:：]/,
  /^فائل فوٹو/,
  /^،?\s*تصویر کا ذریعہ/,
  /^واٹس ایپ چینل/,
  /^مزید پڑھیں\s*[:：]?$/,
  /^یہ بھی پڑھیں\s*[:：]?/,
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
];

function stripHtml(html) {
  if (!html) return '';
  const raw = typeof html === 'string' ? html : typeof html?._ === 'string' ? html._ : String(html);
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

function cleanParagraph(text) {
  return (text || '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^(فوٹو\s*[:：]\s*فائل|فائل فوٹو\s*[۔.]?\s*)/g, '')
    .trim();
}

function isBoilerplate(p) {
  if (!p || p.length < 25) return true;
  if (!/[\u0600-\u06FFa-zA-Z]/.test(p)) return true;
  return BOILERPLATE_PATTERNS.some((pat) => pat.test(p));
}

async function fetchWithTimeout(url, init = {}, timeoutMs = 9000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

async function resolveNewsUrl(rawUrl) {
  if (!rawUrl || !rawUrl.includes('news.google.com')) return rawUrl;
  try {
    const res = await fetchWithTimeout(rawUrl, { headers: HEADERS }, 8000);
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
            'User-Agent': HEADERS['User-Agent'],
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
  } catch {}
  return rawUrl;
}

async function extractFullArticle(articleUrl, fallbackSnippet = '') {
  const resolvedUrl = await resolveNewsUrl(articleUrl);
  const cleanFallback = cleanParagraph(stripHtml(fallbackSnippet)).replace(/\.{2,}$/, '').trim();
  if (resolvedUrl.includes('news.google.com')) {
    return { fullText: cleanFallback, extractedImageUrl: null, resolvedUrl };
  }

  try {
    const res = await fetchWithTimeout(resolvedUrl, { headers: HEADERS }, 9000);
    if (!res.ok) return { fullText: cleanFallback, extractedImageUrl: null, resolvedUrl };
    const html = await res.text();
    const $ = cheerio.load(html);

    const metaImg =
      $('meta[property="og:image"]').attr('content') ||
      $('meta[name="twitter:image"]').attr('content') ||
      null;
    const extractedImageUrl =
      metaImg && metaImg.startsWith('http') && !metaImg.includes('logo') && !metaImg.includes('1x1')
        ? metaImg
        : null;

    $(
      'script, style, noscript, iframe, svg, nav, header, footer, aside, form, button, figcaption, ' +
        '[role="navigation"], [role="banner"], [role="contentinfo"], ' +
        '.sidebar, .related, .related-news, .related-posts, .related-stories, .most-popular, .popular, ' +
        '.comments, .social-share, .share-buttons, .share, .ad, .ads, .advertisement, .breadcrumb, .menu, .nav, .ticker, .tags'
    ).remove();

    const selectors = [
      '.detail_view_content p',
      '.story-text p',
      '.story__content p',
      'main [data-component="text-block"] p',
      '.field--name-body p',
      '[itemprop="articleBody"] p',
      '.entry-content p',
      '.post-content p',
      '.article-content p',
      '.story-detail p',
      'article p',
      'main p',
    ];

    let paragraphs = [];
    for (const sel of selectors) {
      const candidate = $(sel)
        .map((_, el) => cleanParagraph($(el).text()))
        .get()
        .filter((t) => !isBoilerplate(t));
      if (candidate.length >= 2 || (candidate.length === 1 && candidate[0].length > 180)) {
        paragraphs = candidate;
        break;
      }
    }

    const unique = [];
    const seen = new Set();
    for (const p of paragraphs) {
      if (!seen.has(p)) {
        seen.add(p);
        unique.push(p);
      }
    }

    const fullText = unique.join('\n\n');
    return {
      fullText: fullText.length >= cleanFallback.length ? fullText : cleanFallback,
      extractedImageUrl,
      resolvedUrl: res.url || resolvedUrl,
    };
  } catch {
    return { fullText: cleanFallback, extractedImageUrl: null, resolvedUrl };
  }
}

function buildCleanSummary(title, fullText) {
  const source = cleanParagraph(fullText) || cleanParagraph(title);
  const sentences = source
    .split(/(?<=[۔.؟!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && !s.endsWith('...') && !s.endsWith('…'));

  if (sentences.length > 0) {
    let summary = sentences[0];
    if (sentences.length > 1 && summary.length < 160) {
      summary = `${summary} ${sentences[1]}`;
    }
    return /[۔.؟!]$/.test(summary) ? summary : `${summary}۔`;
  }

  const cleaned = source.replace(/\.{2,}$|…$/g, '').trim();
  if (cleaned.length <= 260) return /[۔.؟!]$/.test(cleaned) ? cleaned : `${cleaned}۔`;
  const cut = cleaned.slice(0, 260);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 120 ? cut.slice(0, lastSpace) : cut).trim()}۔`;
}

function inferAnalyticalTopic(combinedText, fallbackCategory) {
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

function buildContextualAnalysis(title, fullText, category, urduCat, sourceName) {
  const combined = `${title} ${fullText}`;
  const cleanTitle = title.replace(/\s*[-–|]\s*[^-–|]+$/, '').trim();
  const effectiveTopic = inferAnalyticalTopic(combined, category);
  const numbersMatch = combined.match(
    /\d[\d,.]*\s*(?:فیصد|ارب|کروڑ|لاکھ|ہزار|ملین|بلین|روپے|ڈالر|افراد|میچ|رنز|وکٹ|گول|سال|ماہ|دن|میگاواٹ|کلومیٹر)?/g
  );
  const nums = Array.from(new Set((numbersMatch || []).map((n) => n.trim()).filter((n) => n.length >= 2))).slice(0, 3);
  const numNote = nums.length > 0 ? ` سامنے آنے والے اعداد و شمار (${nums.join('، ')}) اس پیش رفت کی عملی اہمیت اور وسعت کو واضح کرتے ہیں۔` : '';

  const insights = {
    pakistan: `قومی سطح پر "${cleanTitle}" سے متعلق یہ پیش رفت پالیسی سازی، گورننس اور عوامی مفادات کے تناظر میں خاص اہمیت رکھتی ہے۔${numNote} مبصرین کے نزدیک اس معاملے کے آئندہ مرحلے میں متعلقہ اداروں کے عملی اقدامات کلیدی کردار ادا کریں گے۔`,
    'azad-kashmir': `آزاد جموں و کشمیر کے سماجی و انتظامی ماحول میں "${cleanTitle}" کی خبر مقامی شہریوں کے لیے براہِ راست اہمیت رکھتی ہے۔${numNote} علاقائی مبصرین کا خیال ہے کہ ایسے معاملات پر بروقت پیش رفت عوامی سہولیات اور مقامی استحکام پر مثبت اثر ڈال سکتی ہے۔`,
    international: `عالمی سفارت کاری اور بین الاقوامی صورتحال کے پس منظر میں "${cleanTitle}" کا واقعہ علاقائی توازن اور عالمی معیشت و سیاست پر دور رس اثرات مرتب کر سکتا ہے۔${numNote} ماہرین کے مطابق اس پیش رفت کے اثرات عالمی منڈیوں اور سفارتی روابط میں نمایاں طور پر دیکھے جا سکیں گے۔`,
    business: `معاشی اور کاروباری نقطۂ نظر سے "${cleanTitle}" کی پیش رفت مارکیٹ کے رجحانات، سرمایہ کاری اور مہنگائی کے دباؤ کو سمجھنے کے لیے اہم اشارہ ہے۔${numNote} معاشی تجزیہ کاروں کا ماننا ہے کہ کاروباری برادری اور صارفین دونوں کے لیے اس تبدیلی کے اثرات آئندہ مالیاتی اشاریوں میں ظاہر ہوں گے۔`,
    sports: `کھیلوں کے میدان میں "${cleanTitle}" کا نتیجہ کھلاڑیوں کی حالیہ کارکردگی اور ٹیم کی حکمتِ عملی کی عکاسی کرتا ہے۔${numNote} اسپورٹس مبصرین کے مطابق اس پیش رفت سے آئندہ مقابلوں میں ٹیم کے اعتماد اور درجہ بندی پر واضح فرق پڑ سکتا ہے۔`,
    technology: `جدید ٹیکنالوجی اور ڈیجیٹل دنیا کے تناظر میں "${cleanTitle}" اس بات کی علامت ہے کہ سائنسی جدت روزمرہ زندگی اور صنعتوں کو تیزی سے بدل رہی ہے۔${numNote} ٹیک ماہرین کے نزدیک صارفین اور اداروں کے لیے ان نئی تبدیلیوں سے ہم آہنگ ہونا اہم تقاضا بن چکا ہے۔`,
    health: `طبی و صحتِ عامہ کے حوالے سے "${cleanTitle}" کی رپورٹ قارئین میں آگاہی بڑھانے اور احتیاطی تدابیر اختیار کرنے کے لیے نہایت مفید ہے۔${numNote} ماہرینِ صحت کے مطابق مستند طبی معلومات کی روشنی میں بروقت تشخیص، کھلی مشاورت اور متوازن طرزِ زندگی کئی پیچیدگیوں سے بچاؤ میں مددگار ثابت ہوتا ہے۔`,
    weird: `سماجی و انسانی دلچسپی کے لحاظ سے "${cleanTitle}" کا یہ منفرد واقعہ عام معمولات سے ہٹ کر قارئین کی توجہ کا مرکز بنا ہوا ہے۔${numNote} ماہرین کے مطابق ایسے غیر معمولی واقعات معاشرتی رویوں اور انسانی تجسس کے نئے پہلو سامنے لاتے ہیں۔`,
  };

  const body =
    insights[effectiveTopic] ||
    `"${cleanTitle}" سے جڑی یہ پیش رفت اپنے شعبے میں غیر معمولی اہمیت کی حامل ہے۔${numNote} متعلقہ حلقوں اور ماہرین کے مطابق اس کے اثرات آنے والے دنوں میں مزید واضح ہو کر سامنے آئیں گے۔`;

  return `تجزیہ و پسِ منظر:\n${body} (${urduCat} ڈیسک — ماخذ: ${sourceName})`;
}

module.exports = {
  stripHtml,
  extractFullArticle,
  buildCleanSummary,
  buildContextualAnalysis,
};
