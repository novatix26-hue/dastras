import { MetadataRoute } from 'next';
import { supabase, isSupabaseConfigured } from '@/lib/supabaseClient';

export const revalidate = 3600; // ہر 1 گھنٹے بعد سائٹ میپ خودکار تازہ ہوگا

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://dastras-five.vercel.app';

  // 1. بنیادی جامد یو آر ایلز
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: new Date(), changeFrequency: 'always', priority: 1.0 },
    { url: `${baseUrl}/news`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.95 },
    { url: `${baseUrl}/articles`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.9 },
    { url: `${baseUrl}/quran`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.98 },
    { url: `${baseUrl}/mobiles`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.95 },
    { url: `${baseUrl}/petrol-prices`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.92 },
    { url: `${baseUrl}/weather`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.9 },
    { url: `${baseUrl}/prayer-times`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/currency-rates`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.9 },
    { url: `${baseUrl}/directory`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.85 },
    { url: `${baseUrl}/admissions`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.85 },
    { url: `${baseUrl}/jobs`, lastModified: new Date(), changeFrequency: 'hourly', priority: 0.92 },
    { url: `${baseUrl}/newspapers`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.8 },
    { url: `${baseUrl}/kids`, lastModified: new Date(), changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/submit`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/about`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/privacy-policy`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/terms`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/contact`, lastModified: new Date(), changeFrequency: 'monthly', priority: 0.7 },
  ];

  // 2. کیٹیگری یو آر ایلز
  const categories = [
    'pakistan',
    'azad-kashmir',
    'international',
    'sports',
    'health',
    'technology',
    'business',
    'weird',
    'kids',
  ];
  const categoryRoutes: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${baseUrl}/category/${cat}`,
    lastModified: new Date(),
    changeFrequency: 'hourly',
    priority: 0.9,
  }));

  // 3. تیز رفتار متوازی ڈیٹا بیس کوئریز (صرف slug اور تاریخ، پورا متن نہیں تاکہ گوگل بوٹ کو فوراً رسپانس ملے)
  let mobileRoutes: MetadataRoute.Sitemap = [];
  let articleRoutes: MetadataRoute.Sitemap = [];
  let newsRoutes: MetadataRoute.Sitemap = [];

  if (isSupabaseConfigured && supabase) {
    try {
      const [mobRes, artRes, newsRes] = await Promise.all([
        supabase.from('mobiles').select('slug, updated_at').limit(100),
        supabase
          .from('articles')
          .select('slug, published_at, created_at')
          .or('status.eq.approved,status.is.null')
          .order('published_at', { ascending: false })
          .limit(250),
        supabase
          .from('news_articles')
          .select('slug, published_at, created_at')
          .order('published_at', { ascending: false })
          .limit(100),
      ]);

      if (mobRes.data) {
        mobileRoutes = mobRes.data
          .filter((m) => m.slug)
          .map((mob) => ({
            url: `${baseUrl}/mobiles/${encodeURIComponent(mob.slug)}`,
            lastModified: mob.updated_at ? new Date(mob.updated_at) : new Date(),
            changeFrequency: 'weekly',
            priority: 0.85,
          }));
      }

      if (artRes.data) {
        articleRoutes = artRes.data
          .filter((a) => a.slug)
          .map((art) => ({
            url: `${baseUrl}/articles/${encodeURIComponent(art.slug)}`,
            lastModified: new Date(art.published_at || art.created_at || Date.now()),
            changeFrequency: 'daily',
            priority: 0.9,
          }));
      }

      if (newsRes.data) {
        newsRoutes = newsRes.data
          .filter((n) => n.slug)
          .map((n) => ({
            url: `${baseUrl}/news/${encodeURIComponent(n.slug)}`,
            lastModified: new Date(n.published_at || n.created_at || Date.now()),
            changeFrequency: 'daily',
            priority: 0.88,
          }));
      }
    } catch (e) {
      console.error('Error generating dynamic sitemap routes:', e);
    }
  }

  // 4. قرآن مجید کی ۱۱۴ سورتوں کے یو آر ایلز
  const quranRoutes: MetadataRoute.Sitemap = Array.from({ length: 114 }, (_, idx) => ({
    url: `${baseUrl}/quran/${idx + 1}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...staticRoutes, ...categoryRoutes, ...mobileRoutes, ...articleRoutes, ...newsRoutes, ...quranRoutes];
}
