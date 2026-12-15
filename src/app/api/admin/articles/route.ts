import { NextResponse } from 'next/server';
import { getAdminSessionFromRequest, getSupabaseAdmin } from '@/lib/adminAuth';
import { generateSlug } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/**
 * صرف لاگ ان شدہ ایڈمن (مالک) کے لیے بھیجے گئے اور شائع شدہ مضامین کا مکمل کنٹرول
 */
export async function GET(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'غیر مجاز رسائی: براہ کرم ایڈمن اکاؤنٹ سے لاگ ان کریں۔' },
      { status: 401 }
    );
  }

  try {
    const supabase = getSupabaseAdmin(session.accessToken);
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get('status') || 'all';

    // تمام پینڈنگ، مسترد اور حالیہ منظور شدہ مضامین حاصل کریں
    const [pendingRes, approvedRes, rejectedRes] = await Promise.all([
      supabase
        .from('articles')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('articles')
        .select('*')
        .or('status.eq.approved,status.is.null')
        .order('published_at', { ascending: false })
        .limit(100),
      supabase
        .from('articles')
        .select('*')
        .eq('status', 'rejected')
        .order('updated_at', { ascending: false })
        .limit(50),
    ]);

    const pending = pendingRes.data || [];
    const approved = approvedRes.data || [];
    const rejected = rejectedRes.data || [];

    let articles = [...pending, ...approved, ...rejected];
    if (statusFilter === 'pending') articles = pending;
    else if (statusFilter === 'approved') articles = approved;
    else if (statusFilter === 'rejected') articles = rejected;

    return NextResponse.json({
      success: true,
      articles,
      counts: {
        pending: pending.length,
        approved: approved.length,
        rejected: rejected.length,
        total: pending.length + approved.length + rejected.length,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'مضامین لوڈ کرنے میں خرابی' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ success: false, message: 'غیر مجاز رسائی' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const title = String(body?.title || '').trim();
    const content = String(body?.content || '').trim();

    if (!title || !content) {
      return NextResponse.json({ success: false, message: 'عنوان اور مکمل متن لازمی ہیں۔' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin(session.accessToken);
    const slug = generateSlug(title);
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('articles')
      .insert([
        {
          title,
          slug,
          author_name: String(body?.author_name || 'ادارہ دسترس').trim(),
          category: body?.category || 'pakistan',
          image_url: body?.image_url || null,
          summary: body?.summary ? String(body.summary).trim() : null,
          content,
          is_breaking: Boolean(body?.is_breaking),
          status: 'approved',
          published_at: now,
        },
      ])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, article: data });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || 'سرور کی خرابی' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ success: false, message: 'غیر مجاز رسائی' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const id = String(body?.id || '').trim();
    const action = String(body?.action || 'update');

    if (!id) {
      return NextResponse.json({ success: false, message: 'مضمون کی شناخت (ID) موجود نہیں۔' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin(session.accessToken);
    const now = new Date().toISOString();
    let updates: Record<string, any> = { updated_at: now };

    if (action === 'approve') {
      updates.status = 'approved';
      updates.published_at = now;
    } else if (action === 'reject') {
      updates.status = 'rejected';
      updates.is_breaking = false;
    } else if (action === 'pending') {
      updates.status = 'pending';
      updates.is_breaking = false;
    } else if (action === 'toggle_breaking') {
      updates.is_breaking = Boolean(body?.is_breaking);
    } else if (action === 'update') {
      if (body.title !== undefined) updates.title = String(body.title).trim();
      if (body.author_name !== undefined) updates.author_name = String(body.author_name).trim();
      if (body.category !== undefined) updates.category = body.category;
      if (body.summary !== undefined) updates.summary = body.summary ? String(body.summary).trim() : null;
      if (body.content !== undefined) updates.content = String(body.content).trim();
      if (body.image_url !== undefined) updates.image_url = body.image_url || null;
      if (body.is_breaking !== undefined) updates.is_breaking = Boolean(body.is_breaking);
      if (body.status === 'approved' || body.status === 'pending' || body.status === 'rejected') {
        updates.status = body.status;
        if (body.status === 'approved') {
          updates.published_at = now;
        }
      }
    }

    const { data, error } = await supabase
      .from('articles')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, article: data });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || 'اپڈیٹ میں خرابی' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ success: false, message: 'غیر مجاز رسائی' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ success: false, message: 'ID درکار ہے' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin(session.accessToken);
    const { error } = await supabase.from('articles').delete().eq('id', id);
    if (error) {
      return NextResponse.json({ success: false, message: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err?.message || 'حذف کرنے میں خرابی' }, { status: 500 });
  }
}
