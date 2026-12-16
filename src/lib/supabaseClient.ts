import { createClient } from '@supabase/supabase-js';
import { 
  Article, 
  ArticleCategory,
  DirectoryContact, 
  University, 
  Admission, 
  Newspaper,
  NewsArticle,
  MobileModel 
} from './types';
import { 
  INITIAL_ARTICLES, 
  INITIAL_CONTACTS, 
  INITIAL_UNIVERSITIES, 
  INITIAL_ADMISSIONS, 
  INITIAL_NEWSPAPERS,
  INITIAL_NEWS_ARTICLES 
} from './mockData';

const DEFAULT_SUPABASE_URL = 'https://xplbrohvzkruroghomaq.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhwbGJyb2h2emtydXJvZ2hvbWFxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI4OTUxMDcsImV4cCI6MjEwODQ3MTEwN30._d9IL31BjW9JEElrnW9PrLrgxhW2qehYVArssSiH2gs';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

// کیا سپابیس کی جائز کیز موجود ہیں؟
export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('your-project') &&
  !supabaseUrl.includes('demo-dastaras') &&
  !supabaseAnonKey.includes('your-anon-key') &&
  !supabaseAnonKey.includes('demo-anon-key')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// براؤزر کے لیے لوکل اسٹوریج کیش تاکہ آف لائن یا بغیر کیز کے بھی سبمیشن اور ایڈمن کام کرے
const STORAGE_PREFIX = 'dastaras_portal_';

function getStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(STORAGE_PREFIX + key);
    return item ? JSON.parse(item) : fallback;
  } catch {
    return fallback;
  }
}

function setStorage<T>(key: string, data: T) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data));
  } catch (err) {
    console.error('Storage error:', err);
  }
}

// -------------------------------------------------------------
// مضامین و خبریں (Articles) API سروسز
// -------------------------------------------------------------
function deduplicateByTitle<T extends { title?: string | null; source_url?: string | null }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const titleKey = (item.title || '')
      .replace(/[^\u0600-\u06FFa-zA-Z0-9]/g, '')
      .toLowerCase();
    const key = titleKey || (item.source_url || '');
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    result.push(item);
  }
  return result;
}

export async function getArticles(options?: string | {
  status?: 'approved' | 'all';
  category?: string;
  limit?: number;
  isBreaking?: boolean;
}): Promise<Article[]> {
  const opts = typeof options === 'string' ? { status: options as 'approved' | 'all' } : options;
  const status = opts?.status || 'approved';
  const category = opts?.category;
  const limit = opts?.limit || 50;
  const isBreaking = opts?.isBreaking;

  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase
        .from('articles')
        .select('*')
        .order('published_at', { ascending: false })
        .limit(limit + 15);

      if (status === 'approved') {
        query = query.or('status.eq.approved,status.is.null');
      }
      if (category && category !== 'all' && category !== 'تمام') {
        query = query.eq('category', category);
      }
      if (isBreaking !== undefined) {
        query = query.eq('is_breaking', isBreaking);
      }

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return deduplicateByTitle(data as Article[]).slice(0, limit);
      }
    } catch (e) {
      console.warn('Supabase fetch failed, falling back to local data', e);
    }
  }

  // Fallback to local storage or mock data
  const localArticles = getStorage<Article[]>('articles', INITIAL_ARTICLES);
  let res = status === 'approved' ? localArticles.filter(a => !a.status || a.status === 'approved') : localArticles;
  if (category && category !== 'all' && category !== 'تمام') {
    res = res.filter(a => a.category === category);
  }
  if (isBreaking !== undefined) {
    res = res.filter(a => a.is_breaking === isBreaking);
  }
  return res.slice(0, limit);
}

export async function getArticleBySlug(slug: string): Promise<Article | null> {
  if (!slug) return null;

  let decodedSlug = slug;
  try {
    decodedSlug = decodeURIComponent(slug);
  } catch {}

  const possibleSlugs = Array.from(new Set([slug, decodedSlug].filter(Boolean)));

  if (isSupabaseConfigured && supabase) {
    try {
      // 1. سب سے پہلے articles جدول میں چیک کریں (صرف منظور شدہ مضامین عوامی طور پر کھل سکیں)
      const { data, error } = await supabase
        .from('articles')
        .select('*')
        .in('slug', possibleSlugs)
        .or('status.eq.approved,status.is.null')
        .limit(1);

      if (!error && data && data.length > 0) {
        return data[0] as Article;
      }

      // 2. اگر articles میں نہ ملے تو news_articles جدول میں تلاش کریں
      const { data: newsData, error: newsErr } = await supabase
        .from('news_articles')
        .select('*')
        .in('slug', possibleSlugs)
        .limit(1);

      if (!newsErr && newsData && newsData.length > 0) {
        const item = newsData[0];
        return {
          id: item.id,
          title: item.title,
          slug: item.slug,
          summary: item.summary,
          content: item.content,
          category: item.category as ArticleCategory,
          image_url: item.image_url,
          author_name: item.source_name || 'نمائندہ دسترس',
          created_at: item.published_at || item.created_at,
          published_at: item.published_at || item.created_at,
          views: 120,
          status: 'approved',
          source_name: item.source_name,
          source_url: item.source_url,
          meta_description: item.meta_description,
          keywords: item.keywords,
          is_breaking: true,
        } as Article;
      }
    } catch (e) {
      console.warn('Supabase single fetch failed, fallback', e);
    }
  }

  const articles = getStorage<Article[]>('articles', INITIAL_ARTICLES);
  const found = articles.find(a => possibleSlugs.includes(a.slug));
  if (found) return found;

  const allNews = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
  const foundNews = allNews.find(n => possibleSlugs.includes(n.slug));
  if (foundNews) {
    return {
      id: foundNews.id,
      title: foundNews.title,
      slug: foundNews.slug,
      summary: foundNews.summary,
      content: foundNews.content,
      category: foundNews.category as ArticleCategory,
      image_url: foundNews.image_url,
      author_name: foundNews.source_name || 'نمائندہ دسترس',
      created_at: foundNews.published_at || foundNews.created_at,
      published_at: foundNews.published_at || foundNews.created_at,
      views: 120,
      status: 'approved',
      source_name: foundNews.source_name,
      source_url: foundNews.source_url,
      meta_description: foundNews.meta_description,
      keywords: foundNews.keywords || [],
      is_breaking: true,
    } as Article;
  }

  return null;
}

export async function submitArticle(article: Omit<Article, 'id' | 'views' | 'created_at' | 'status'>): Promise<{ success: boolean; message: string; article?: Article }> {
  const newArticle: Article = {
    ...article,
    id: 'art-' + Date.now(),
    views: 0,
    status: 'pending',
    created_at: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('articles').insert([
        {
          title: newArticle.title,
          slug: newArticle.slug,
          author_name: newArticle.author_name,
          category: newArticle.category,
          image_url: newArticle.image_url,
          summary: newArticle.summary,
          content: newArticle.content,
          status: 'pending',
        }
      ]).select().single();

      if (!error && data) {
        return {
          success: true,
          message: 'آپ کا مضمون موصول ہو گیا ہے، ایڈمن کی منظوری کے بعد شائع کر دیا جائے گا۔',
          article: data as Article,
        };
      }
    } catch (e) {
      console.warn('Supabase article insert failed, using local storage fallback', e);
    }
  }

  // Local storage save
  const existing = getStorage<Article[]>('articles', INITIAL_ARTICLES);
  const updated = [newArticle, ...existing];
  setStorage('articles', updated);

  return {
    success: true,
    message: 'آپ کا مضمون موصول ہو گیا ہے، ایڈمن کی منظوری کے بعد شائع کر دیا جائے گا۔',
    article: newArticle,
  };
}

export async function updateArticleStatus(id: string, status: 'approved' | 'rejected'): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase
        .from('articles')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
      if (!error) return true;
    } catch (e) {
      console.warn('Supabase status update failed', e);
    }
  }

  const articles = getStorage<Article[]>('articles', INITIAL_ARTICLES);
  const updated = articles.map(a => a.id === id ? { ...a, status } : a);
  setStorage('articles', updated);
  return true;
}

// -------------------------------------------------------------
// رابطہ ڈائریکٹری (Directory) سروسز
// -------------------------------------------------------------
export async function getDirectoryContacts(): Promise<DirectoryContact[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('directory_contacts').select('*');
      if (!error && data && data.length > 0) {
        return data as DirectoryContact[];
      }
    } catch (e) {
      console.warn('Supabase contacts fetch failed, fallback', e);
    }
  }
  return getStorage<DirectoryContact[]>('contacts', INITIAL_CONTACTS);
}

export async function addDirectoryContact(contact: Omit<DirectoryContact, 'id'>): Promise<DirectoryContact> {
  const newContact: DirectoryContact = {
    ...contact,
    id: 'c-' + Date.now(),
  };

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('directory_contacts').insert([contact]).select().single();
      if (!error && data) return data as DirectoryContact;
    } catch (e) {
      console.warn('Supabase contact insert failed, fallback', e);
    }
  }

  const contacts = getStorage<DirectoryContact[]>('contacts', INITIAL_CONTACTS);
  const updated = [newContact, ...contacts];
  setStorage('contacts', updated);
  return newContact;
}

// -------------------------------------------------------------
// جامعات (Universities) سروسز
// -------------------------------------------------------------
export async function getUniversities(): Promise<University[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('universities').select('*');
      if (!error && data && data.length > 0) {
        return data as University[];
      }
    } catch (e) {
      console.warn('Supabase universities fetch failed, fallback', e);
    }
  }
  return getStorage<University[]>('universities', INITIAL_UNIVERSITIES);
}

// -------------------------------------------------------------
// داخلہ اشتہارات (Admissions) سروسز
// -------------------------------------------------------------
export async function getAdmissions(): Promise<Admission[]> {
  const todayPkt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('admissions')
        .select('*')
        .eq('is_active', true)
        .or(`deadline.gte.${todayPkt},deadline.is.null`)
        .order('deadline', { ascending: true });
      if (!error && data && data.length > 0) {
        return data as Admission[];
      }
    } catch (e) {
      console.warn('Supabase admissions fetch failed, fallback', e);
    }
  }
  return getStorage<Admission[]>('admissions', INITIAL_ADMISSIONS).filter(
    (a) => !a.deadline || a.deadline >= todayPkt
  );
}

export async function addAdmission(adm: Omit<Admission, 'id'>): Promise<Admission> {
  const newAdm: Admission = {
    ...adm,
    id: 'adm-' + Date.now(),
  };

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('admissions').insert([adm]).select().single();
      if (!error && data) return data as Admission;
    } catch (e) {
      console.warn('Supabase admission insert failed, fallback', e);
    }
  }

  const admissions = getStorage<Admission[]>('admissions', INITIAL_ADMISSIONS);
  const updated = [newAdm, ...admissions];
  setStorage('admissions', updated);
  return newAdm;
}

// -------------------------------------------------------------
// اخبارات (Newspapers) سروسز
// -------------------------------------------------------------
export async function getNewspapers(): Promise<Newspaper[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('newspapers').select('*');
      if (!error && data && data.length > 0) {
        return data as Newspaper[];
      }
    } catch (e) {
      console.warn('Supabase newspapers fetch failed, fallback', e);
    }
  }
  return getStorage<Newspaper[]>('newspapers', INITIAL_NEWSPAPERS);
}

// -------------------------------------------------------------
// تازہ ترین بریکنگ نیوز (Breaking News) سروسز
// -------------------------------------------------------------
/**
 * بریکنگ نیوز ٹکر کے لیے تمام معتبر ذرائع (articles اور news_articles) سے تازہ ترین سرخیاں حاصل کریں
 * بغیر کسی تکرار کے ۲۰ سے ۲۵ منفرد، تازہ اور اہم خبریں فراہم کرتا ہے
 */
export async function getTickerArticles(limit: number = 25): Promise<Article[]> {
  const combined: Article[] = [];

  if (isSupabaseConfigured && supabase) {
    try {
      const [artRes, newsRes] = await Promise.allSettled([
        supabase
          .from('articles')
          .select('*')
          .or('status.eq.approved,status.is.null')
          .order('published_at', { ascending: false })
          .limit(limit),
        supabase
          .from('news_articles')
          .select('*')
          .order('published_at', { ascending: false })
          .limit(limit),
      ]);

      if (artRes.status === 'fulfilled' && artRes.value.data) {
        for (const item of artRes.value.data) {
          if (item && item.title && item.category !== 'kids' && !item.category?.includes('کہانی')) {
            combined.push(item as Article);
          }
        }
      }

      if (newsRes.status === 'fulfilled' && newsRes.value.data) {
        for (const item of newsRes.value.data) {
          if (item && item.title && item.category !== 'kids' && !item.category?.includes('کہانی')) {
            combined.push({
              id: item.id,
              title: item.title,
              slug: item.slug,
              summary: item.summary,
              content: item.content,
              category: item.category as ArticleCategory,
              image_url: item.image_url,
              author_name: item.source_name || 'دسترس نیوز',
              created_at: item.published_at || item.created_at,
              published_at: item.published_at || item.created_at,
              views: 120,
              status: 'approved',
              is_breaking: true,
            } as Article);
          }
        }
      }
    } catch (e) {
      console.warn('getTickerArticles Supabase fetch failed', e);
    }
  }

  // اگر ڈیٹا بیس سے خبریں کم ملیں تو لوکل اور موک ڈیٹا شامل کریں
  if (combined.length < 15) {
    const localNews = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
    for (const item of localNews) {
      if (item && item.title) {
        combined.push({
          id: item.id,
          title: item.title,
          slug: item.slug,
          summary: item.summary,
          content: item.content,
          category: item.category as ArticleCategory,
          image_url: item.image_url,
          author_name: item.source_name || 'دسترس نیوز',
          created_at: item.published_at,
          published_at: item.published_at,
          views: 120,
          status: 'approved',
          is_breaking: true,
        } as Article);
      }
    }

    const localArticles = getStorage<Article[]>('articles', INITIAL_ARTICLES);
    for (const item of localArticles) {
      if (item && item.title && item.category !== 'kids' && !item.category?.includes('کہانی')) {
        combined.push(item);
      }
    }
  }

  // عنوان اور سلگ کی بنیاد پر تکرار (Duplicates) کا مکمل خاتمہ
  const seenTitles = new Set<string>();
  const seenSlugs = new Set<string>();
  const uniqueArticles: Article[] = [];

  for (const item of combined) {
    if (!item.title) continue;
    const cleanTitle = item.title.trim().replace(/\s+/g, ' ');
    const cleanSlug = item.slug ? item.slug.trim() : '';

    if (!seenTitles.has(cleanTitle) && (!cleanSlug || !seenSlugs.has(cleanSlug))) {
      seenTitles.add(cleanTitle);
      if (cleanSlug) seenSlugs.add(cleanSlug);
      uniqueArticles.push(item);
    }
    if (uniqueArticles.length >= limit) break;
  }

  return uniqueArticles;
}

export async function getNewsArticles(category?: string, limit: number = 30): Promise<NewsArticle[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase
        .from('news_articles')
        .select('*')
        .order('published_at', { ascending: false })
        .limit(limit);

      if (category && category !== 'تمام') {
        query = query.eq('category', category);
      }

      const { data, error } = await query;
      if (!error && data && data.length > 0) {
        return deduplicateByTitle(data as NewsArticle[]).slice(0, limit);
      }
    } catch (e) {
      console.warn('Supabase news_articles fetch failed, fallback', e);
    }
  }

  const allNews = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
  if (category && category !== 'تمام') {
    return allNews.filter((n) => n.category === category).slice(0, limit);
  }
  return allNews.slice(0, limit);
}

export async function getNewsArticleBySlug(slug: string): Promise<NewsArticle | null> {
  if (!slug) return null;

  let decodedSlug = slug;
  try {
    decodedSlug = decodeURIComponent(slug);
  } catch {}

  const possibleSlugs = Array.from(new Set([slug, decodedSlug].filter(Boolean)));

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('news_articles')
        .select('*')
        .in('slug', possibleSlugs)
        .limit(1);

      if (!error && data && data.length > 0) {
        return data[0] as NewsArticle;
      }

      // articles جدول میں بھی دیکھ لیں اگر news_articles میں نہ ملے (صرف منظور شدہ)
      const { data: artData } = await supabase
        .from('articles')
        .select('*')
        .in('slug', possibleSlugs)
        .or('status.eq.approved,status.is.null')
        .limit(1);

      if (artData && artData.length > 0) {
        const item = artData[0];
        return {
          id: item.id,
          title: item.title,
          slug: item.slug,
          summary: item.summary,
          content: item.content,
          category: item.category,
          image_url: item.image_url,
          source_name: item.author_name || item.source_name || 'دسترس نیوز',
          source_url: item.source_url,
          meta_description: item.meta_description,
          keywords: item.keywords,
          published_at: item.published_at || item.created_at,
          created_at: item.created_at,
        } as NewsArticle;
      }
    } catch (e) {
      console.warn('Supabase news single fetch failed, fallback', e);
    }
  }

  const allNews = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
  const foundNews = allNews.find((n) => possibleSlugs.includes(n.slug));
  if (foundNews) return foundNews;

  const articles = getStorage<Article[]>('articles', INITIAL_ARTICLES);
  const foundArt = articles.find(a => possibleSlugs.includes(a.slug));
  if (foundArt) {
    return {
      id: foundArt.id,
      title: foundArt.title,
      slug: foundArt.slug,
      summary: foundArt.summary,
      content: foundArt.content,
      category: foundArt.category,
      image_url: foundArt.image_url,
      source_name: foundArt.author_name || 'دسترس نیوز',
      source_url: foundArt.source_url,
      meta_description: foundArt.meta_description,
      keywords: foundArt.keywords,
      published_at: foundArt.published_at || foundArt.created_at,
      created_at: foundArt.created_at,
    } as NewsArticle;
  }

  return null;
}

export async function checkNewsArticleExists(sourceUrl: string, title?: string): Promise<boolean> {
  const cleanTitle = title?.replace(/\s*[-–|]\s*[^-–|]+$/, '').trim();
  if (isSupabaseConfigured && supabase) {
    try {
      const checks: PromiseLike<any>[] = [
        supabase.from('articles').select('id').eq('source_url', sourceUrl).limit(1),
        supabase.from('news_articles').select('id').eq('source_url', sourceUrl).limit(1),
      ];
      if (cleanTitle && cleanTitle.length >= 10) {
        checks.push(supabase.from('articles').select('id').eq('title', cleanTitle).limit(1));
        checks.push(supabase.from('news_articles').select('id').eq('title', cleanTitle).limit(1));
      }
      if (title && title !== cleanTitle && title.length >= 10) {
        checks.push(supabase.from('articles').select('id').eq('title', title).limit(1));
      }

      const results = await Promise.all(checks);
      if (results.some((r) => r?.data && r.data.length > 0)) {
        return true;
      }
    } catch (e) {
      console.warn('Supabase checkNewsArticleExists failed', e);
    }
  }

  const allNews = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
  return allNews.some((n) => n.source_url === sourceUrl || (cleanTitle && n.title === cleanTitle));
}

export async function insertArticleDirect(
  article: {
    title: string;
    slug: string;
    summary?: string | null;
    content: string;
    category: ArticleCategory | string;
    image_url?: string | null;
    source_name?: string | null;
    source_url?: string | null;
    meta_description?: string | null;
    keywords?: string[] | null;
    published_at?: string;
    is_breaking?: boolean;
    status?: string;
  }
): Promise<{ success: boolean; data?: Article; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const payload = {
        title: article.title,
        slug: article.slug,
        author_name: (article as any).author_name || article.source_name || 'دسترس ایڈیٹوریل',
        summary: article.summary || null,
        content: article.content,
        category: article.category,
        image_url: article.image_url || null,
        source_name: article.source_name || null,
        source_url: article.source_url || null,
        meta_description: article.meta_description || null,
        keywords: article.keywords || null,
        published_at: article.published_at || new Date().toISOString(),
        is_breaking: article.is_breaking || false,
        status: article.status || 'approved',
      };

      const { data, error } = await supabase
        .from('articles')
        .upsert(payload, { onConflict: 'slug' })
        .select()
        .single();

      if (!error && data) {
        return { success: true, data: data as Article };
      }
      return { success: false, error: error?.message };
    } catch (e: any) {
      return { success: false, error: e?.message };
    }
  }

  return { success: false, error: 'Database not configured' };
}

export async function insertNewsArticle(
  article: Omit<NewsArticle, 'id' | 'created_at'>
): Promise<{ success: boolean; data?: NewsArticle; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('news_articles')
        .insert([article])
        .select()
        .single();

      if (!error && data) {
        return { success: true, data: data as NewsArticle };
      }
      return { success: false, error: error?.message };
    } catch (e: any) {
      return { success: false, error: e?.message };
    }
  }

  const newArt: NewsArticle = {
    ...article,
    id: 'news-' + Date.now(),
    created_at: new Date().toISOString(),
  };

  const existing = getStorage<NewsArticle[]>('news_articles', INITIAL_NEWS_ARTICLES);
  setStorage('news_articles', [newArt, ...existing]);
  return { success: true, data: newArt };
}

// -------------------------------------------------------------
// موبائل فونز (Mobiles) API سروسز
// -------------------------------------------------------------
export async function getMobiles(filters?: {
  brand?: string;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  featured?: boolean;
}): Promise<MobileModel[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      let query = supabase.from('mobiles').select('*').order('price_pkr', { ascending: false });

      if (filters?.brand && filters.brand !== 'All' && filters.brand !== 'تمام برانڈز') {
        query = query.eq('brand', filters.brand);
      }
      if (filters?.minPrice !== undefined) {
        query = query.gte('price_pkr', filters.minPrice);
      }
      if (filters?.maxPrice !== undefined) {
        query = query.lte('price_pkr', filters.maxPrice);
      }
      if (filters?.featured !== undefined) {
        query = query.eq('is_featured', filters.featured);
      }
      if (filters?.search) {
        query = query.ilike('model_name', `%${filters.search}%`);
      }

      const { data, error } = await query;
      if (!error && data) {
        return data as MobileModel[];
      }
    } catch (e) {
      console.warn('Supabase mobiles fetch failed', e);
    }
  }

  return [];
}

export async function getMobileBySlug(slug: string): Promise<MobileModel | null> {
  if (!slug) return null;
  let decodedSlug = slug;
  try {
    decodedSlug = decodeURIComponent(slug);
  } catch {}
  const possibleSlugs = Array.from(new Set([slug, decodedSlug].filter(Boolean)));

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('mobiles')
        .select('*')
        .in('slug', possibleSlugs)
        .limit(1);

      if (!error && data && data.length > 0) {
        return data[0] as MobileModel;
      }
    } catch (e) {
      console.warn('Supabase mobile by slug failed', e);
    }
  }
  return null;
}

export async function insertMobile(
  mobile: Omit<MobileModel, 'id' | 'created_at' | 'updated_at'>
): Promise<{ success: boolean; data?: MobileModel; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('mobiles').insert([mobile]).select().single();
      if (!error && data) {
        return { success: true, data: data as MobileModel };
      }
      return { success: false, error: error?.message };
    } catch (e: any) {
      return { success: false, error: e?.message };
    }
  }
  return { success: false, error: 'Database not configured' };
}

export async function bulkInsertMobiles(
  mobilesList: Omit<MobileModel, 'id' | 'created_at' | 'updated_at'>[]
): Promise<{ success: boolean; insertedCount: number; error?: string }> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('mobiles').upsert(mobilesList, { onConflict: 'slug' }).select();
      if (!error) {
        return { success: true, insertedCount: data ? data.length : mobilesList.length };
      }
      return { success: false, insertedCount: 0, error: error?.message };
    } catch (e: any) {
      return { success: false, insertedCount: 0, error: e?.message };
    }
  }
  return { success: false, insertedCount: 0, error: 'Database not configured' };
}

export async function deleteMobile(id: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('mobiles').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function deleteArticle(id: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('articles').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function toggleBreakingNews(id: string, isBreaking: boolean): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('articles').update({ is_breaking: isBreaking }).eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function updateArticle(id: string, updates: Partial<Article>): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('articles').update(updates).eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function updateMobile(id: string, updates: Partial<MobileModel>): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('mobiles').update(updates).eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function deleteDirectoryContact(id: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('directory_contacts').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function deleteAdmission(id: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('admissions').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function deleteNewspaper(id: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { error } = await supabase.from('newspapers').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }
  return false;
}

export async function addNewspaper(newspaper: Omit<Newspaper, 'id'>): Promise<Newspaper | null> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.from('newspapers').insert([newspaper]).select().single();
      if (!error && data) return data as Newspaper;
    } catch (e) {
      console.warn('Supabase newspaper insert failed', e);
    }
  }
  return null;
}



