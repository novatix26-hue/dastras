import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  getAdminSessionFromRequest,
  getSupabaseAnonKey,
  getSupabaseUrl,
  isAllowedAdminEmail,
} from '@/lib/adminAuth';

export async function POST(request: Request) {
  try {
    const session = getAdminSessionFromRequest(request);
    if (!session) {
      return NextResponse.json(
        { success: false, message: 'غیر مجاز رسائی: براہ کرم پہلے ایڈمن اکاؤنٹ سے لاگ ان کریں۔' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const email = String(body?.email || session.email).trim().toLowerCase();
    const currentPassword = String(body?.currentPassword || '');
    const newPassword = String(body?.newPassword || '');

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { success: false, message: 'موجودہ پاس ورڈ اور نیا پاس ورڈ دونوں لازمی ہیں۔' },
        { status: 400 }
      );
    }

    if (!isAllowedAdminEmail(email) || email !== session.email.toLowerCase()) {
      return NextResponse.json(
        { success: false, message: 'صرف لاگ ان شدہ ایڈمن اپنا پاس ورڈ تبدیل کر سکتا ہے۔' },
        { status: 403 }
      );
    }

    if (newPassword.length < 6) {
      return NextResponse.json(
        { success: false, message: 'نیا پاس ورڈ کم از کم ۶ حروف پر مشتمل ہونا چاہیے' },
        { status: 400 }
      );
    }

    const supabaseUrl = getSupabaseUrl();
    const anonKey = getSupabaseAnonKey();
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // موجودہ پاس ورڈ کی سخت توثیق
    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });

    if (authError || !authData?.user || !authData?.session) {
      return NextResponse.json(
        { success: false, message: 'موجودہ پاس ورڈ درست نہیں ہے' },
        { status: 401 }
      );
    }

    // پاس ورڈ اپڈیٹ: اگر سروس رول کی دستیاب ہو تو admin API ورنہ صارف کے اپنے سیشن سے updateUser
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (serviceRoleKey) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: updateError } = await adminClient.auth.admin.updateUserById(authData.user.id, {
        password: newPassword,
      });
      if (updateError) {
        return NextResponse.json(
          { success: false, message: `پاس ورڈ تبدیل کرنے میں خرابی: ${updateError.message}` },
          { status: 500 }
        );
      }
    } else {
      const userClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: {
          headers: { Authorization: `Bearer ${authData.session.access_token}` },
        },
      });
      const { error: updateError } = await userClient.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        return NextResponse.json(
          { success: false, message: `پاس ورڈ تبدیل کرنے میں خرابی: ${updateError.message}` },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({
      success: true,
      message: 'آپ کا ایڈمن پاس ورڈ کامیابی کے ساتھ تبدیل کر دیا گیا ہے!',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'سرور کی خرابی' },
      { status: 500 }
    );
  }
}
