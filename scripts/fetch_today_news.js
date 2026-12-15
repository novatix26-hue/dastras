const { createClient } = require('@supabase/supabase-js');
const xml2js = require('xml2js');
const {
  stripHtml,
  extractFullArticle,
  buildCleanSummary,
  buildContextualAnalysis,
} = require('./lib_news_extract');

const url = 'https://xplbrohvzkruroghomaq.supabase.co';
const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwbGJyb2h2emtydXJvZ2hvbWFxIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5Mjg5NTEwNywiZXhwIjoyMTA4NDcxMTA3fQ.Nl07HN_5knS_GJ3Uc51svp2nbcP29uB0JsqQ6rf9-WM';
const supabase = createClient(url, key);

function slugify(text) {
  return text.toString().toLowerCase().trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\u0600-\u06FF\-]+/g, '')
    .replace(/\-\-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '').slice(0, 75) + '-' + Math.floor(1000 + Math.random() * 9000);
}

const FEEDS = [
  {
    category: 'pakistan',
    urduCat: 'پاکستان',
    name: 'ایکسپریس پاکستان',
    url: 'https://www.express.pk/feed/',
    img: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true
  },
  {
    category: 'pakistan',
    urduCat: 'پاکستان',
    name: 'روزنامہ جنگ پاکستان',
    url: 'https://jang.com.pk/rss/1/1',
    img: 'https://images.unsplash.com/photo-1585829365295-ab7cd400c167?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true
  },
  {
    category: 'azad-kashmir',
    urduCat: 'آزاد کشمیر',
    name: 'آزاد کشمیر نیوز ڈیسک',
    url: 'https://news.google.com/rss/search?q=%D8%A2%D8%B2%D8%A7%D8%AF+%DA%A9%D8%B4%D9%85%DB%8C%D8%B1&hl=ur&gl=PK&ceid=PK:ur',
    img: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true
  },
  {
    category: 'international',
    urduCat: 'عالمی',
    name: 'ایکسپریس عالمی خبریں',
    url: 'https://www.express.pk/world/feed/',
    img: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1200&q=80',
    isBreaking: true
  },
  {
    category: 'business',
    urduCat: 'کاروبار',
    name: 'ایکسپریس بزنس و معیشت',
    url: 'https://www.express.pk/business/feed/',
    img: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=1200&q=80'
  },
  {
    category: 'sports',
    urduCat: 'کھیل',
    name: 'ایکسپریس اسپورٹس',
    url: 'https://www.express.pk/sports/feed/',
    img: 'https://images.unsplash.com/photo-1531415074868-036b107e775a?auto=format&fit=crop&w=1200&q=80'
  }
];

async function run() {
  console.log('Fetching live full-text news from verified Urdu RSS feeds...');
  let savedCount = 0;

  for (const feed of FEEDS) {
    try {
      const res = await fetch(feed.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
        redirect: 'follow'
      });
      if (!res.ok) continue;

      const xml = await res.text();
      const parsed = await xml2js.parseStringPromise(xml, { explicitArray: false });
      const items = parsed?.rss?.channel?.item;
      if (!items) continue;

      const list = Array.isArray(items) ? items : [items];

      for (const item of list.slice(0, 4)) {
        const title = stripHtml(item.title || '');
        const link = item.link?._ || item.link?.$?.href || item.link || item.guid?._ || item.guid;
        if (!title || !link || typeof link !== 'string') continue;

        const snippet = stripHtml(item['content:encoded'] || item.description || title);
        const extracted = await extractFullArticle(link, snippet);
        const finalUrl = extracted.resolvedUrl || link;

        const { data: exists } = await supabase
          .from('articles')
          .select('id')
          .or(`source_url.eq.${finalUrl},source_url.eq.${link}`)
          .limit(1);

        if (exists && exists.length > 0) continue;

        const slug = slugify(title);
        const pubDate = item.pubDate ? new Date(item.pubDate).toISOString() : new Date().toISOString();
        const summary = buildCleanSummary(title, extracted.fullText);
        const analysis = buildContextualAnalysis(title, extracted.fullText, feed.category, feed.urduCat, feed.name);
        const fullContent = `${extracted.fullText}\n\n${analysis}`;

        const { error } = await supabase.from('articles').insert({
          title,
          slug,
          summary,
          content: fullContent,
          category: feed.category,
          image_url: extracted.extractedImageUrl || feed.img,
          source_name: feed.name,
          source_url: finalUrl,
          meta_description: `${title}۔ ${summary.slice(0, 120)}`,
          keywords: [feed.urduCat, 'پاکستان', 'بریکنگ نیوز', 'تجزیہ'],
          published_at: pubDate,
          created_at: pubDate,
          is_breaking: feed.isBreaking ?? false,
          author_name: feed.name || 'دسترس نیوز ڈیسک',
          status: 'approved'
        });

        if (!error) {
          savedCount++;
          console.log(`[${feed.urduCat}] محفوظ (${fullContent.length} حروف): ${title.slice(0, 50)}...`);
        }
      }
    } catch (e) {
      console.error(`Feed error (${feed.name}):`, e.message);
    }
  }

  console.log(`\nمجموعی طور پر ${savedCount} مکمل اور تجزیاتی خبریں Supabase میں محفوظ ہو گئیں۔`);
}

run().catch(console.error);
