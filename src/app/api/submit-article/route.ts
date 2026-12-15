import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/adminAuth';
import { generateSlug } from '@/lib/utils';
import { ArticleCategory } from '@/lib/types';

const ALLOWED_SUBMIT_CATEGORIES: ArticleCategory[] = [
  'خبریں',
  'سائنسی معلومات',
  'انٹرنیٹ و ٹیکنالوجی',
  'خصوصی مضامین',
  'pakistan',
  'azad-kashmir',
  'international',
  'sports',
  'health',
  'technology',
  'business',
];

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title = String(body?.title || '').trim();
    const author_name = String(body?.author_name || '').trim();
    const content = String(body?.content || '').trim();
    const summary = body?.summary ? String(body.summary).trim() : null;
    const image_url = body?.image_url ? String(body.image_url).trim() : null;
    const requestedCat = body?.category as ArticleCategory;
    const category: ArticleCategory = ALLOWED_SUBMIT_CATEGORIES.includes(requestedCat)
      ? requestedCat
      : 'خصوصی مضامین';

    if (!title || !author_name || !content) {
      return NextResponse.json(
        { success: false, message: 'عنوان، مصنف کا نام اور مواد لازمی ہیں۔' },
        { status: 400 }
      );
    }

    const slug = generateSlug(title);
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.from('articles').insert([
      {
        title,
        slug,
        author_name,
        category,
        image_url: image_url || null,
        summary,
        content,
        status: 'pending', // ہر صارف کا بھیجا ہوا مضمون لازمی طور پر ایڈمن کی منظوری کا منتظر رہے گا
        is_breaking: false,
      },
    ]);

    if (error) {
      console.error('Submit article insert error:', error.message);
      return NextResponse.json(
        { success: false, message: 'مضمون محفوظ کرنے میں دشواری پیش آئی۔ برائے مہربانی دوبارہ کوشش کریں۔' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'آپ کا مضمون موصول ہو گیا ہے، ایڈمن کی منظوری کے بعد لائیو شائع کر دیا جائے گا۔',
    });
  } catch (err: any) {
    console.error('API submit error:', err);
    return NextResponse.json(
      { success: false, message: 'مضمون وصول کرنے میں سرور پر خرابی واقع ہوئی۔' },
      { status: 500 }
    );
  }
}
