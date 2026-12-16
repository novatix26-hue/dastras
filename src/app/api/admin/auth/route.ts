import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  ADMIN_SESSION_COOKIE,
  createSignedAdminToken,
  getAdminSessionFromRequest,
  getSupabaseAnonKey,
  getSupabaseUrl,
  isAllowedAdminEmail,
} from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = getAdminSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }
  return NextResponse.json({
    authenticated: true,
    email: session.email,
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body?.action || 'login';
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // پاس ورڈ ری سیٹ ای میل (صرف مجاز ایڈمن ای میلز کے لیے)
    if (action === 'reset') {
      if (email && isAllowedAdminEmail(email)) {
        const origin = new URL(request.url).origin;
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/admin`,
        });
        if (resetErr) {
          const msg = resetErr.message?.toLowerCase() || '';
          if (msg.includes('rate') || resetErr.status === 429) {
            return NextResponse.json(
              {
                success: false,
                message:
                  'Supabase کی فی گھنٹہ ای میل بھیجنے کی حد (2 ای میلز فی گھنٹہ) پوری ہو چکی ہے۔ براہ کرم ۱ گھنٹے بعد کوشش کریں یا پہلے موصول ہونے والی ای میل کا لنک کاپی کر کے استعمال کریں۔',
              },
              { status: 429 }
            );
          }
          return NextResponse.json(
            { success: false, message: `ای میل بھیجنے میں خرابی: ${resetErr.message}` },
            { status: 400 }
          );
        }
      }
      return NextResponse.json({
        success: true,
        message: 'اگر درج کردہ ای میل ایڈمن کے طور پر رجسٹرڈ ہے تو پاس ورڈ ری سیٹ لنک بھیج دیا گیا ہے۔',
      });
    }

    // ای میل میں موجود Supabase verify لنک سے براہِ راست ٹوکن نکالنا (بغیر localhost کھولے)
    if (action === 'resolve_verify_url') {
      const verifyUrlRaw = String(body?.verifyUrl || '').trim();
      try {
        const parsedVerify = new URL(verifyUrlRaw);
        const expectedHost = new URL(getSupabaseUrl()).host;
        if (
          parsedVerify.protocol !== 'https:' ||
          parsedVerify.host !== expectedHost ||
          !parsedVerify.pathname.startsWith('/auth/v1/verify')
        ) {
          return NextResponse.json(
            { success: false, message: 'صرف درست Supabase تصدیقی لنک قبول کیا جاتا ہے۔' },
            { status: 400 }
          );
        }

        const verifyRes = await fetch(parsedVerify.toString(), { redirect: 'manual' });
        const location = verifyRes.headers.get('location') || '';
        if (location) {
          const locUrl = new URL(location);
          const hashParams = new URLSearchParams(locUrl.hash.replace(/^#/, ''));
          const queryParams = new URLSearchParams(locUrl.search);
          const accessToken = hashParams.get('access_token');
          const tokenHash = queryParams.get('token_hash');
          const errDesc = hashParams.get('error_description') || queryParams.get('error_description');

          if (accessToken) {
            return NextResponse.json({ success: true, accessToken });
          }
          if (tokenHash) {
            return NextResponse.json({ success: true, tokenHash });
          }
          if (errDesc) {
            return NextResponse.json(
              { success: false, message: 'یہ ای میل لنک پہلے استعمال ہو چکا ہے یا زائد المیعاد ہو گیا ہے؛ نیا ری سیٹ لنک منگوائیں۔' },
              { status: 400 }
            );
          }
        }
        return NextResponse.json(
          { success: false, message: 'لنک کی میعاد ختم ہو چکی ہے یا یہ پہلے کھولا جا چکا ہے۔ نیا ری سیٹ لنک منگوا کر صرف لنک کاپی کریں (کلک کیے بغیر)۔' },
          { status: 400 }
        );
      } catch {
        return NextResponse.json({ success: false, message: 'درست لنک پیسٹ کریں۔' }, { status: 400 });
      }
    }

    // ای میل ریکوری لنک کے ذریعے نیا پاس ورڈ سیٹ کرنا
    if (action === 'complete_recovery') {
      let accessToken = String(body?.accessToken || '').trim();
      const tokenHash = String(body?.tokenHash || '').trim();
      const newPassword = String(body?.newPassword || '');
      if ((!accessToken && !tokenHash) || newPassword.length < 6) {
        return NextResponse.json(
          { success: false, message: 'کم از کم ۶ حروف کا نیا پاس ورڈ درج کریں۔' },
          { status: 400 }
        );
      }

      if (!accessToken && tokenHash) {
        const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: 'recovery',
        });
        if (otpErr || !otpData?.session?.access_token) {
          return NextResponse.json(
            { success: false, message: 'ری سیٹ لنک غیر معتبر یا زائد المیعاد ہے۔' },
            { status: 401 }
          );
        }
        accessToken = otpData.session.access_token;
      }

      const recoveryClient = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${accessToken}` } },
      });

      const { data: userData, error: userErr } = await recoveryClient.auth.getUser(accessToken);
      const userEmail = userData?.user?.email?.toLowerCase() || '';
      if (userErr || !userEmail || !isAllowedAdminEmail(userEmail)) {
        return NextResponse.json(
          { success: false, message: 'ری سیٹ لنک غیر معتبر یا زائد المیعاد ہے۔' },
          { status: 401 }
        );
      }

      const { error: updErr } = await recoveryClient.auth.updateUser({ password: newPassword });
      if (updErr) {
        return NextResponse.json(
          { success: false, message: updErr.message },
          { status: 500 }
        );
      }

      const token = createSignedAdminToken({
        email: userEmail,
        sub: userData.user.id,
        accessToken,
      });

      const response = NextResponse.json({
        success: true,
        email: userEmail,
        message: 'پاس ورڈ کامیابی سے سیٹ ہو گیا اور آپ لاگ ان ہو چکے ہیں۔',
      });
      response.cookies.set(ADMIN_SESSION_COOKIE, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 7 * 24 * 60 * 60,
      });
      return response;
    }

    if (!email || !password) {
      return NextResponse.json(
        { success: false, message: 'ای میل اور پاس ورڈ دونوں درج کرنا لازمی ہیں۔' },
        { status: 400 }
      );
    }

    if (!isAllowedAdminEmail(email)) {
      return NextResponse.json(
        { success: false, message: 'ای میل یا پاس ورڈ درست نہیں ہے، یا آپ کو ایڈمن رسائی حاصل نہیں ہے۔' },
        { status: 401 }
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.user || !data?.session) {
      return NextResponse.json(
        { success: false, message: 'ای میل یا پاس ورڈ درست نہیں ہے۔' },
        { status: 401 }
      );
    }

    const token = createSignedAdminToken({
      email: data.user.email || email,
      sub: data.user.id,
      accessToken: data.session.access_token,
    });

    const response = NextResponse.json({
      success: true,
      email: data.user.email || email,
      message: 'خوش آمدید! آپ کامیابی سے ایڈمن پینل میں لاگ ان ہو چکے ہیں۔',
    });

    response.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'سرور پر لاگ ان توثیق میں خرابی ہوئی۔' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ success: true, message: 'لاگ آؤٹ مکمل ہو گیا۔' });
  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
