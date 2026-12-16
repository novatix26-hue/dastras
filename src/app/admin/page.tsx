'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Article,
  DirectoryContact,
  Admission,
  Newspaper,
  DirectoryCategory,
  DirectoryRegion,
  ArticleCategory,
  MobileModel,
  MobileBrand,
} from '@/lib/types';
import {
  getMobiles,
  insertMobile,
  updateMobile,
  bulkInsertMobiles,
  deleteMobile,
  getDirectoryContacts,
  addDirectoryContact,
  deleteDirectoryContact,
  getAdmissions,
  addAdmission,
  deleteAdmission,
  getNewspapers,
  addNewspaper,
  deleteNewspaper,
} from '@/lib/supabaseClient';
import { useToast } from '@/components/Toast';
import { formatUrduDate, generateSlug } from '@/lib/utils';
import {
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  XCircle,
  FileText,
  PhoneCall,
  GraduationCap,
  Newspaper as NewspaperIcon,
  Plus,
  Eye,
  LogOut,
  Clock,
  Sparkles,
  Smartphone,
  Upload,
  RefreshCw,
  Trash2,
  Edit,
  Check,
  ExternalLink,
  User,
  Lock,
  Mail,
  Send,
} from 'lucide-react';

const ARTICLE_CATEGORIES: { label: string; value: ArticleCategory }[] = [
  { label: 'پاکستان', value: 'pakistan' },
  { label: 'آزاد کشمیر', value: 'azad-kashmir' },
  { label: 'صحت و میڈیکل', value: 'health' },
  { label: 'سائنس و ٹیکنالوجی', value: 'technology' },
  { label: 'کھیل و کرکٹ', value: 'sports' },
  { label: 'کاروبار و معیشت', value: 'business' },
  { label: 'عالمی خبریں', value: 'international' },
  { label: 'عجیب و دلچسپ', value: 'weird' },
  { label: 'خبریں (ارسال کردہ)', value: 'خبریں' },
  { label: 'سائنسی معلومات', value: 'سائنسی معلومات' },
  { label: 'انٹرنیٹ و ٹیکنالوجی', value: 'انٹرنیٹ و ٹیکنالوجی' },
  { label: 'خصوصی مضامین', value: 'خصوصی مضامین' },
];

const MOBILE_BRANDS: MobileBrand[] = [
  'Samsung',
  'Apple',
  'Xiaomi',
  'Vivo',
  'Oppo',
  'Infinix',
  'Tecno',
  'Realme',
  'Other',
];

const DIRECTORY_CATEGORIES: DirectoryCategory[] = [
  'تھانے',
  'ہسپتال و ایمرجنسی',
  'یونیورسٹیز',
  'سرکاری دفاتر',
  'تعلیمی بورڈز',
];

const DIRECTORY_REGIONS: DirectoryRegion[] = [
  'آزاد کشمیر',
  'گلگت بلتستان',
  'پنجاب',
  'سندھ',
  'خیبر پختونخوا',
  'بلوچستان',
  'اسلام آباد',
];

export default function AdminPage() {
  // ۱. سرور سائیڈ سیشن کی تصدیق
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loggedInEmail, setLoggedInEmail] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [resetSending, setResetSending] = useState(false);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [recoveryTokenHash, setRecoveryTokenHash] = useState<string | null>(null);
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [showPasteRecovery, setShowPasteRecovery] = useState(false);
  const [pastedRecoveryUrl, setPastedRecoveryUrl] = useState('');

  // ۲. ڈیش بورڈ ٹیبز اور ڈیٹا
  const [activeTab, setActiveTab] = useState<
    'articles' | 'mobiles' | 'directory' | 'admissions' | 'newspapers' | 'cron' | 'security'
  >('articles');
  const [articleStatusFilter, setArticleStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [allArticles, setAllArticles] = useState<Article[]>([]);
  const [articleCounts, setArticleCounts] = useState({ pending: 0, approved: 0, rejected: 0, total: 0 });
  const [mobilesList, setMobilesList] = useState<MobileModel[]>([]);
  const [contacts, setContacts] = useState<DirectoryContact[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [newspapers, setNewspapers] = useState<Newspaper[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // ۳. پریویو اور ایڈٹ موڈلز
  const [previewArticle, setPreviewArticle] = useState<Article | null>(null);
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [editingMobile, setEditingMobile] = useState<MobileModel | null>(null);

  // ۴. نیا دستی مضمون فارم
  const [showArticleModal, setShowArticleModal] = useState(false);
  const [newArticle, setNewArticle] = useState({
    title: '',
    author_name: 'ادارہ دسترس',
    category: 'pakistan' as ArticleCategory,
    summary: '',
    content: '',
    image_url: '',
    is_breaking: false,
  });

  // ۵. نیا موبائل، رابطہ، داخلہ، اخبار فارمز
  const [showMobileModal, setShowMobileModal] = useState(false);
  const [newMobile, setNewMobile] = useState({
    brand: 'Samsung' as MobileBrand,
    model_name: '',
    price_pkr: 0,
    ram: '',
    storage: '',
    camera: '',
    battery: '',
    display: '',
    processor: '',
    image_url: '',
    is_featured: false,
  });

  const [showContactModal, setShowContactModal] = useState(false);
  const [newContact, setNewContact] = useState({
    title: '',
    category: 'تھانے' as DirectoryCategory,
    region: 'آزاد کشمیر' as DirectoryRegion,
    city: '',
    phone: '',
    alternate_phone: '',
    address: '',
    emergency: false,
  });

  const [showAdmissionModal, setShowAdmissionModal] = useState(false);
  const [newAdmission, setNewAdmission] = useState({
    title: '',
    university_name: '',
    degree_level: 'بی ایس / ایم ایس',
    deadline: '',
    apply_url: '',
    description: '',
    is_active: true,
  });

  const [showNewspaperModal, setShowNewspaperModal] = useState(false);
  const [newNewspaper, setNewNewspaper] = useState({
    name: '',
    language: 'اردو' as 'اردو' | 'انگریزی',
    category: 'قومی',
    website_url: '',
    epaper_url: '',
    logo_url: '',
    featured: true,
  });

  const [passwordChange, setPasswordChange] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    loading: false,
  });

  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvUploading, setCsvUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cronRunning, setCronRunning] = useState(false);
  const [cronOutput, setCronOutput] = useState<any>(null);

  const { showToast } = useToast();

  // سیشن چیک کریں (سرور سائیڈ HttpOnly کوکی سے) اور ریکوری لنک ہیش/کوئری سنبھالیں
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const searchParams = new URLSearchParams(window.location.search);
      const type = hashParams.get('type') || searchParams.get('type');
      const token = hashParams.get('access_token');
      const tokenHash = searchParams.get('token_hash');

      if (type === 'recovery' && token) {
        setRecoveryToken(token);
        window.history.replaceState({}, '', '/admin');
      } else if (type === 'recovery' && tokenHash) {
        setRecoveryTokenHash(tokenHash);
        window.history.replaceState({}, '', '/admin');
      }
    }

    async function checkSession() {
      try {
        const res = await fetch('/api/admin/auth', { cache: 'no-store' });
        const data = await res.json();
        if (data?.authenticated) {
          setIsAuthenticated(true);
          setLoggedInEmail(data.email || '');
          setAdminEmail(data.email || '');
        }
      } catch {
        // ignore
      } finally {
        setAuthChecking(false);
      }
    }
    checkSession();
  }, []);

  // ڈیٹا لوڈنگ (مضامین سرور API سے تاکہ پینڈنگ مضامین صرف مجاز ایڈمن دیکھ سکے)
  const loadDashboardData = async (autoSelectTab = false) => {
    setLoading(true);
    try {
      const [artRes, mobs, conts, adms, nps] = await Promise.all([
        fetch('/api/admin/articles?status=all', { cache: 'no-store' }),
        getMobiles(),
        getDirectoryContacts(),
        getAdmissions(),
        getNewspapers(),
      ]);

      if (artRes.status === 401) {
        setIsAuthenticated(false);
        showToast('سیشن کی میعاد ختم ہو گئی ہے، براہ کرم دوبارہ لاگ ان کریں۔', 'error');
        return;
      }

      const artData = await artRes.json();
      if (artData?.success) {
        setAllArticles(artData.articles || []);
        const counts = artData.counts || { pending: 0, approved: 0, rejected: 0, total: 0 };
        setArticleCounts(counts);
        if (autoSelectTab && counts.pending === 0) {
          setArticleStatusFilter('all');
        }
      }

      setMobilesList(mobs);
      setContacts(conts);
      setAdmissions(adms);
      setNewspapers(nps);
    } catch (err) {
      console.error(err);
      showToast('ڈیٹا لوڈ کرنے میں دشواری ہوئی', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadDashboardData(true);
    }
  }, [isAuthenticated]);

  // محفوظ سرور سائیڈ لاگ ان
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);

    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'login',
          email: adminEmail.trim(),
          password: adminPassword,
        }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setIsAuthenticated(true);
        setLoggedInEmail(data.email || adminEmail.trim());
        setAdminPassword('');
        showToast(data.message || 'خوش آمدید!', 'success');
      } else {
        showToast(data.message || 'ای میل یا پاس ورڈ درست نہیں ہے۔', 'error');
      }
    } catch {
      showToast('سرور سے رابطہ نہ ہو سکا۔ دوبارہ کوشش کریں۔', 'error');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleParsePastedRecoveryUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const raw = pastedRecoveryUrl.trim();
      const url = new URL(raw);
      const hashParams = new URLSearchParams(url.hash.replace(/^#/, ''));
      const searchParams = new URLSearchParams(url.search);
      const token = hashParams.get('access_token');
      const tokenHash = searchParams.get('token_hash');

      if (token) {
        setRecoveryToken(token);
        setShowPasteRecovery(false);
        setPastedRecoveryUrl('');
        return;
      }
      if (tokenHash) {
        setRecoveryTokenHash(tokenHash);
        setShowPasteRecovery(false);
        setPastedRecoveryUrl('');
        return;
      }

      // اگر ای میل کا براہِ راست supabase.co/auth/v1/verify لنک پیسٹ کیا گیا ہو
      if (url.pathname.startsWith('/auth/v1/verify')) {
        setLoginLoading(true);
        try {
          const res = await fetch('/api/admin/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'resolve_verify_url', verifyUrl: raw }),
          });
          const data = await res.json();
          if (res.ok && data.success && (data.accessToken || data.tokenHash)) {
            if (data.accessToken) setRecoveryToken(data.accessToken);
            if (data.tokenHash) setRecoveryTokenHash(data.tokenHash);
            setShowPasteRecovery(false);
            setPastedRecoveryUrl('');
            showToast('ای میل لنک کی تصدیق ہو گئی! اب نیا پاس ورڈ سیٹ کریں۔', 'success');
            return;
          }
          showToast(data.message || 'لنک تصدیق نہیں ہو سکا۔ نیا ری سیٹ لنک منگوائیں۔', 'error');
        } finally {
          setLoginLoading(false);
        }
        return;
      }

      showToast('اس لنک میں ریکوری ٹوکن نہیں ملا۔ ای میل سے Reset Password لنک کاپی کر کے پیسٹ کریں۔', 'error');
    } catch {
      showToast('درست لنک (URL) پیسٹ کریں۔', 'error');
    }
  };

  const handleCompleteRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!recoveryToken && !recoveryTokenHash) || recoveryNewPassword.length < 6) {
      showToast('کم از کم ۶ حروف کا نیا پاس ورڈ درج کریں۔', 'error');
      return;
    }
    setLoginLoading(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete_recovery',
          accessToken: recoveryToken,
          tokenHash: recoveryTokenHash,
          newPassword: recoveryNewPassword,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRecoveryToken(null);
        setRecoveryTokenHash(null);
        setRecoveryNewPassword('');
        setIsAuthenticated(true);
        setLoggedInEmail(data.email || '');
        showToast(data.message, 'success');
      } else {
        showToast(data.message || 'پاس ورڈ ری سیٹ نہیں ہو سکا', 'error');
      }
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRequestPasswordReset = async () => {
    if (!adminEmail.trim()) {
      showToast('پاس ورڈ ری سیٹ لنک کے لیے پہلے اپنا ایڈمن ای میل درج کریں۔', 'error');
      return;
    }
    setResetSending(true);
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', email: adminEmail.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message || 'ری سیٹ لنک ای میل کر دیا گیا ہے۔', 'success');
      } else {
        showToast(data.message || 'ای میل بھیجنے میں خرابی پیش آئی۔', 'error');
      }
    } catch {
      showToast('ای میل بھیجنے میں خرابی پیش آئی۔', 'error');
    } finally {
      setResetSending(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/admin/auth', { method: 'DELETE' }).catch(() => {});
    setIsAuthenticated(false);
    setAllArticles([]);
    showToast('آپ محفوظ طریقے سے لاگ آؤٹ ہو چکے ہیں۔', 'success');
  };

  // پاس ورڈ تبدیل کرنے کا عمل
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordChange.newPassword !== passwordChange.confirmPassword) {
      showToast('نیا پاس ورڈ اور تصدیقی پاس ورڈ آپس میں مماثل نہیں ہیں!', 'error');
      return;
    }

    if (passwordChange.newPassword.length < 6) {
      showToast('نیا پاس ورڈ کم از کم ۶ حروف کا ہونا لازمی ہے!', 'error');
      return;
    }

    setPasswordChange((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch('/api/admin/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loggedInEmail,
          currentPassword: passwordChange.currentPassword,
          newPassword: passwordChange.newPassword,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        showToast(data.message, 'success');
        setPasswordChange({
          currentPassword: '',
          newPassword: '',
          confirmPassword: '',
          loading: false,
        });
      } else {
        showToast(data.message || 'پاس ورڈ تبدیل نہیں ہو سکا', 'error');
      }
    } catch {
      showToast('سرور سے رابطہ نہیں ہو سکا', 'error');
    } finally {
      setPasswordChange((prev) => ({ ...prev, loading: false }));
    }
  };

  // ۱. مضمون منظور / لائیو / مسترد / ایڈٹ / حذف ایکشنز (صرف سرور API کے ذریعے)
  const handleArticleStatusAction = async (
    id: string,
    action: 'approve' | 'reject' | 'pending'
  ) => {
    setActionLoadingId(id);
    try {
      const res = await fetch('/api/admin/articles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg =
          action === 'approve'
            ? 'مضمون منظور ہو کر ویب سائٹ پر لائیو ہو گیا ہے!'
            : action === 'reject'
            ? 'مضمون مسترد کر دیا گیا ہے (عوامی صفحات پر نظر نہیں آئے گا)۔'
            : 'مضمون کو زیرِ التواء فہرست میں منتقل کر دیا گیا ہے۔';
        showToast(msg, 'success');
        if (previewArticle?.id === id) setPreviewArticle(null);
        await loadDashboardData(false);
      } else {
        showToast(data.message || 'کارروائی مکمل نہ ہو سکی', 'error');
      }
    } catch {
      showToast('سرور سے رابطہ نہ ہو سکا', 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleToggleBreaking = async (id: string, current: boolean) => {
    setActionLoadingId(id);
    try {
      const res = await fetch('/api/admin/articles', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'toggle_breaking', is_breaking: !current }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast(!current ? 'بریکنگ نیوز میں شامل کر دیا گیا' : 'بریکنگ نیوز سے ہٹا دیا گیا', 'success');
        setAllArticles((prev) => prev.map((a) => (a.id === id ? { ...a, is_breaking: !current } : a)));
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteArticle = async (id: string) => {
    if (!confirm('کیا آپ واقعی یہ تحریر مکمل طور پر حذف کرنا چاہتے ہیں؟')) return;
    setActionLoadingId(id);
    try {
      const res = await fetch(`/api/admin/articles?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        showToast('تحریر حذف کر دی گئی', 'success');
        if (previewArticle?.id === id) setPreviewArticle(null);
        await loadDashboardData(false);
      } else {
        showToast(data.message || 'حذف کرنے میں خرابی ہوئی', 'error');
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newArticle.title || !newArticle.content) {
      showToast('عنوان اور متن لازمی ہیں!', 'error');
      return;
    }

    const res = await fetch('/api/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newArticle),
    });
    const data = await res.json();

    if (res.ok && data.success && data.article) {
      showToast('نیا مضمون کامیابی سے لائیو شائع ہو گیا!', 'success');
      setShowArticleModal(false);
      setNewArticle({
        title: '',
        author_name: 'ادارہ دسترس',
        category: 'pakistan',
        summary: '',
        content: '',
        image_url: '',
        is_breaking: false,
      });
      await loadDashboardData(false);
    } else {
      showToast(data.message || 'محفوظ کرنے میں خرابی ہوئی', 'error');
    }
  };

  const handleUpdateArticle = async (e: React.FormEvent, publishNow = false) => {
    e.preventDefault();
    if (!editingArticle) return;

    const res = await fetch('/api/admin/articles', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: editingArticle.id,
        action: 'update',
        title: editingArticle.title,
        author_name: editingArticle.author_name,
        category: editingArticle.category,
        summary: editingArticle.summary,
        content: editingArticle.content,
        image_url: editingArticle.image_url,
        is_breaking: editingArticle.is_breaking,
        ...(publishNow ? { status: 'approved' } : {}),
      }),
    });
    const data = await res.json();

    if (res.ok && data.success) {
      showToast(
        publishNow ? 'مضمون محفوظ ہو کر لائیو شائع ہو گیا!' : 'مضمون کی تبدیلیاں محفوظ ہو گئیں!',
        'success'
      );
      setEditingArticle(null);
      await loadDashboardData(false);
    } else {
      showToast(data.message || 'تبدیلیاں محفوظ نہیں ہو سکیں', 'error');
    }
  };

  // ۲. موبائل، ڈائریکٹری، داخلے اور اخبارات ایکشنز
  const handleDeleteMobile = async (id: string) => {
    if (!confirm('کیا آپ واقعی یہ ماڈل حذف کرنا چاہتے ہیں؟')) return;
    const success = await deleteMobile(id);
    if (success) {
      showToast('موبائل ماڈل حذف کر دیا گیا', 'success');
      setMobilesList((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const handleSaveMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMobile.model_name || !newMobile.price_pkr) {
      showToast('ماڈل کا نام اور قیمت درج کریں!', 'error');
      return;
    }

    const slug = generateSlug(`${newMobile.brand}-${newMobile.model_name}`);
    const res = await insertMobile({
      ...newMobile,
      slug,
    });

    if (res.success && res.data) {
      showToast('نیا موبائل ماڈل کامیابی سے شامل ہو گیا!', 'success');
      setMobilesList([res.data, ...mobilesList]);
      setShowMobileModal(false);
      setNewMobile({
        brand: 'Samsung',
        model_name: '',
        price_pkr: 0,
        ram: '',
        storage: '',
        camera: '',
        battery: '',
        display: '',
        processor: '',
        image_url: '',
        is_featured: false,
      });
    } else {
      showToast(res.error || 'محفوظ کرنے میں خرابی ہوئی', 'error');
    }
  };

  const handleUpdateMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMobile) return;

    const success = await updateMobile(editingMobile.id, {
      brand: editingMobile.brand,
      model_name: editingMobile.model_name,
      price_pkr: editingMobile.price_pkr,
      ram: editingMobile.ram,
      storage: editingMobile.storage,
      camera: editingMobile.camera,
      battery: editingMobile.battery,
      display: editingMobile.display,
      processor: editingMobile.processor,
      image_url: editingMobile.image_url,
      is_featured: editingMobile.is_featured,
    });

    if (success) {
      showToast('موبائل کی تفصیلات و ریٹس اپڈیٹ ہو گئے!', 'success');
      setMobilesList((prev) => prev.map((m) => (m.id === editingMobile.id ? editingMobile : m)));
      setEditingMobile(null);
    } else {
      showToast('اپڈیٹ نہیں ہو سکا', 'error');
    }
  };

  const handleCsvUpload = async () => {
    if (!csvFile) return;
    setCsvUploading(true);
    try {
      const text = await csvFile.text();
      const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
      if (lines.length <= 1) {
        showToast('CSV فائل میں مطلوبہ ریکارڈز موجود نہیں ہیں', 'error');
        setCsvUploading(false);
        return;
      }

      const headers = lines[0].toLowerCase().split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
      const parsed: Omit<MobileModel, 'id' | 'created_at' | 'updated_at'>[] = [];

      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        if (cols.length < 3) continue;

        const row: Record<string, string> = {};
        headers.forEach((h, idx) => {
          row[h] = cols[idx] || '';
        });

        const brand = (row['brand'] || cols[0] || 'Other') as MobileBrand;
        const model_name = row['model_name'] || cols[1] || '';
        const price_pkr = parseInt(row['price_pkr'] || cols[2] || '0', 10);
        if (!model_name || isNaN(price_pkr) || price_pkr <= 0) continue;

        parsed.push({
          brand,
          model_name,
          slug: generateSlug(`${brand}-${model_name}`),
          price_pkr,
          ram: row['ram'] || cols[3] || null,
          storage: row['storage'] || cols[4] || null,
          camera: row['camera'] || cols[5] || null,
          battery: row['battery'] || cols[6] || null,
          display: row['display'] || cols[7] || null,
          processor: row['processor'] || cols[8] || null,
          image_url: row['image_url'] || cols[9] || null,
          is_featured: row['is_featured'] === 'true' || row['is_featured'] === '1' || false,
        });
      }

      const res = await bulkInsertMobiles(parsed);
      if (res.success) {
        showToast(`کامیابی! ${res.insertedCount} موبائل ماڈلز ڈیٹا بیس میں محفوظ ہو گئے۔`, 'success');
        setCsvFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        loadDashboardData(false);
      } else {
        showToast(res.error || 'CSV امپورٹ میں خرابی', 'error');
      }
    } catch (e: any) {
      showToast(e.message || 'فائل پڑھنے میں ناکامی', 'error');
    } finally {
      setCsvUploading(false);
    }
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContact.title || !newContact.city || !newContact.phone) {
      showToast('نام، شہر اور فون نمبر درج کریں!', 'error');
      return;
    }
    const added = await addDirectoryContact(newContact);
    setContacts([added, ...contacts]);
    setShowContactModal(false);
    showToast('نیا رابطہ شامل کر دیا گیا!', 'success');
  };

  const handleDeleteContact = async (id: string) => {
    if (!confirm('حذف کریں؟')) return;
    await deleteDirectoryContact(id);
    setContacts(contacts.filter((c) => c.id !== id));
    showToast('رابطہ حذف کر دیا گیا', 'success');
  };

  const handleSaveAdmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdmission.title || !newAdmission.university_name) return;
    const added = await addAdmission(newAdmission);
    setAdmissions([added, ...admissions]);
    setShowAdmissionModal(false);
    showToast('داخلہ اشتہار شامل کر دیا گیا!', 'success');
  };

  const handleDeleteAdmission = async (id: string) => {
    if (!confirm('حذف کریں؟')) return;
    await deleteAdmission(id);
    setAdmissions(admissions.filter((a) => a.id !== id));
    showToast('اشتہار حذف کر دیا گیا', 'success');
  };

  const handleSaveNewspaper = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNewspaper.name || !newNewspaper.website_url) return;
    const added = await addNewspaper(newNewspaper);
    if (added) {
      setNewspapers([added, ...newspapers]);
      setShowNewspaperModal(false);
      showToast('نیا اخبار شامل کر دیا گیا!', 'success');
    }
  };

  const handleDeleteNewspaper = async (id: string) => {
    if (!confirm('حذف کریں؟')) return;
    await deleteNewspaper(id);
    setNewspapers(newspapers.filter((n) => n.id !== id));
    showToast('اخبار حذف کر دیا گیا', 'success');
  };

  const handleTriggerNewsSync = async () => {
    setCronRunning(true);
    setCronOutput(null);
    try {
      const res = await fetch('/api/cron/fetch-news', { method: 'POST' });
      const data = await res.json();
      setCronOutput(data);
      if (data.success) {
        showToast(data.message, 'success');
        loadDashboardData(false);
      } else {
        showToast(data.message || 'نیوز فیچ میں خرابی', 'error');
      }
    } catch {
      showToast('سرور تک رسائی نہیں ہو سکی', 'error');
    } finally {
      setCronRunning(false);
    }
  };

  // فلٹر شدہ مضامین
  const visibleArticles = allArticles.filter((art) => {
    const st = art.status || 'approved';
    if (articleStatusFilter === 'all') return true;
    return st === articleStatusFilter;
  });

  if (authChecking) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center font-urdu-sans">
        <div className="text-center space-y-3 text-slate-500">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-700" />
          <p className="text-sm font-bold">ایڈمن سیشن کی تصدیق ہو رہی ہے...</p>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // لاگ ان اسکرین (سرور پر سخت توثیق، کوئی ہارڈ کوڈڈ پاس ورڈ یا بائی پاس نہیں)
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    if (recoveryToken || recoveryTokenHash) {
      return (
        <div className="min-h-[75vh] flex items-center justify-center px-4 font-urdu-sans py-12">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-xl space-y-6">
            <div className="text-center space-y-2">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-800 rounded-2xl flex items-center justify-center mx-auto">
                <KeyRound className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-black text-slate-900 font-nastaleeq">نیا ایڈمن پاس ورڈ سیٹ کریں</h1>
              <p className="text-xs text-slate-500">ای میل لنک کی تصدیق ہو گئی ہے۔ اب اپنا نیا پاس ورڈ درج کریں۔</p>
            </div>
            <form onSubmit={handleCompleteRecovery} className="space-y-4">
              <input
                type="password"
                required
                minLength={6}
                value={recoveryNewPassword}
                onChange={(e) => setRecoveryNewPassword(e.target.value)}
                placeholder="کم از کم ۶ حروف کا نیا پاس ورڈ..."
                dir="ltr"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm"
              >
                {loginLoading ? 'محفوظ ہو رہا ہے...' : 'پاس ورڈ محفوظ کر کے لاگ ان کریں'}
              </button>
            </form>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 font-urdu-sans py-12">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 sm:p-10 border border-slate-200 shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-800 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 font-nastaleeq">
              دسترس ایڈمن کنٹرول پینل
            </h1>
            <p className="text-xs text-slate-500">
              بھیجے گئے مضامین کا جائزہ لینے اور لائیو شائع کرنے کے لیے صرف مجاز ایڈمن ای میل اور پاس ورڈ سے لاگ ان کریں۔
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ایڈمن ای میل ایڈریس:
              </label>
              <input
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@example.com"
                dir="ltr"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                پاس ورڈ:
              </label>
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="••••••••"
                dir="ltr"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              {loginLoading ? 'توثیق ہو رہی ہے...' : 'محفوظ لاگ ان کریں'}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleRequestPasswordReset}
                disabled={resetSending}
                className="text-emerald-700 hover:underline font-bold flex items-center gap-1"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>{resetSending ? 'لنک بھیجا جا رہا ہے...' : 'پاس ورڈ بھول گئے؟ ری سیٹ لنک بھیجیں'}</span>
              </button>
              <Link href="/" className="text-slate-400 hover:text-slate-600">
                واپس ہوم
              </Link>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowPasteRecovery(!showPasteRecovery)}
                className="text-[11px] text-emerald-800 hover:text-emerald-950 font-bold underline"
              >
                اگر ای میل لنک پر کلک کرنے سے سائٹ نہ کھلے تو یہاں کلک کریں
              </button>
              {showPasteRecovery && (
                <form onSubmit={handleParsePastedRecoveryUrl} className="mt-2 space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    اپنے ای میل میں <strong>Reset Password</strong> بٹن پر رائٹ کلک (یا موبائل پر دبا کر) <strong>Copy link address</strong> منتخب کریں اور کلک کیے بغیر وہ لنک یہاں پیسٹ کریں:
                  </p>
                  <input
                    type="text"
                    required
                    value={pastedRecoveryUrl}
                    onChange={(e) => setPastedRecoveryUrl(e.target.value)}
                    placeholder="https://xplbrohvzkruroghomaq.supabase.co/auth/v1/verify?..."
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="w-full py-2 rounded-lg bg-slate-800 text-white font-bold text-xs disabled:opacity-50"
                  >
                    {loginLoading ? 'تصدیق ہو رہی ہے...' : 'ای میل لنک کی تصدیق کر کے نیا پاس ورڈ سیٹ کریں'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // مکمل ایڈمن پورٹل ڈیش بورڈ
  // -------------------------------------------------------------
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 font-urdu-sans">
      {/* ہیڈر بار */}
      <div className="bg-slate-900 text-white p-6 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black font-nastaleeq">مکمل ایڈمن کنٹرول ڈیش بورڈ</h1>
            <p className="text-xs text-slate-300">
              لاگ ان اکاؤنٹ: <span className="font-mono text-emerald-300" dir="ltr">{loggedInEmail}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => loadDashboardData(false)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>ریفریش</span>
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-bold transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>لاگ آؤٹ</span>
          </button>
        </div>
      </div>

      {/* اگر کوئی بھیجا ہوا مضمون منظوری کا منتظر ہو تو فوری الرٹ */}
      {articleCounts.pending > 0 && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-amber-950 font-nastaleeq">
                {articleCounts.pending} نئے بھیجے گئے مضامین آپ کی منظوری کے منتظر ہیں
              </h2>
              <p className="text-xs text-amber-800">
                یہ مضامین عوامی ویب سائٹ پر چھپے ہوئے ہیں اور صرف آپ کے دیکھنے کے بعد لائیو ہوں گے۔
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setActiveTab('articles');
              setArticleStatusFilter('pending');
            }}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-sm whitespace-nowrap self-start sm:self-auto"
          >
            ابھی جائزہ لیں اور لائیو کریں
          </button>
        </div>
      )}

      {/* تمام سیکشنز کے ٹیبز */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200">
        <button
          onClick={() => setActiveTab('articles')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'articles'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>مضامین و خبریں ({articleCounts.total})</span>
          {articleCounts.pending > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold">
              {articleCounts.pending} نئے
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('mobiles')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'mobiles'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>موبائل ریٹس ({mobilesList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('directory')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'directory'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <PhoneCall className="w-4 h-4" />
          <span>رابطہ ڈائریکٹری ({contacts.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('admissions')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'admissions'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>داخلے و جامعات ({admissions.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('newspapers')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'newspapers'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <NewspaperIcon className="w-4 h-4" />
          <span>قومی اخبارات ({newspapers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('cron')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'cron'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>خودکار نیوز سنک</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-1.5 px-4 py-2.5 rounded-t-xl font-bold text-xs sm:text-sm border-b-2 transition-all whitespace-nowrap ${
            activeTab === 'security'
              ? 'bg-white text-emerald-800 border-emerald-700 shadow-sm'
              : 'text-slate-600 border-transparent hover:text-slate-900'
          }`}
        >
          <KeyRound className="w-4 h-4 text-emerald-600" />
          <span>پاس ورڈ و سیکیورٹی</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* ٹیب ۱: مضامین، بھیجے گئے آرٹیکلز اور منظوری */}
      {/* ========================================================= */}
      {activeTab === 'articles' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">
                بھیجے گئے مضامین کی جانچ اور اشاعت
              </h2>
              <p className="text-xs text-slate-500">
                یہاں سے آپ صارفین کے بھیجے گئے مضامین پڑھ کر منظور (لائیو) یا مسترد کر سکتے ہیں۔
              </p>
            </div>
            <button
              onClick={() => setShowArticleModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>نیا مضمون تحریر کریں</span>
            </button>
          </div>

          {/* اسٹیٹس فلٹر بٹنز */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setArticleStatusFilter('pending')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                articleStatusFilter === 'pending'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>منظوری کے منتظر ({articleCounts.pending})</span>
            </button>

            <button
              onClick={() => setArticleStatusFilter('approved')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                articleStatusFilter === 'approved'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>لائیو / منظور شدہ ({articleCounts.approved})</span>
            </button>

            <button
              onClick={() => setArticleStatusFilter('rejected')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                articleStatusFilter === 'rejected'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100'
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>مسترد شدہ ({articleCounts.rejected})</span>
            </button>

            <button
              onClick={() => setArticleStatusFilter('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                articleStatusFilter === 'all'
                  ? 'bg-slate-800 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              تمام ({articleCounts.total})
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {visibleArticles.length === 0 ? (
              <div className="p-12 text-center space-y-2 text-slate-500">
                <FileText className="w-10 h-10 mx-auto text-slate-300" />
                <p className="font-bold text-sm">
                  {articleStatusFilter === 'pending'
                    ? 'اس وقت کوئی نیا مضمون منظوری کا منتظر نہیں ہے۔'
                    : 'اس فہرست میں کوئی مضمون موجود نہیں ہے۔'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">عنوان</th>
                      <th className="p-3.5">مصنف</th>
                      <th className="p-3.5">زمرہ</th>
                      <th className="p-3.5">اسٹیٹس</th>
                      <th className="p-3.5">بریکنگ</th>
                      <th className="p-3.5">تاریخ</th>
                      <th className="p-3.5">ایکشنز</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleArticles.map((art) => {
                      const st = art.status || 'approved';
                      const isBusy = actionLoadingId === art.id;
                      return (
                        <tr key={art.id} className="hover:bg-slate-50">
                          <td className="p-3.5 font-bold text-slate-900 max-w-xs">
                            <button
                              type="button"
                              onClick={() => setPreviewArticle(art)}
                              className="text-right hover:underline text-emerald-900 line-clamp-2"
                            >
                              {art.title}
                            </button>
                          </td>
                          <td className="p-3.5 text-slate-600 whitespace-nowrap">
                            {art.author_name || art.source_name || 'نامعلوم'}
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold whitespace-nowrap">
                              {art.category}
                            </span>
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            {st === 'pending' ? (
                              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                                منظوری کا منتظر
                              </span>
                            ) : st === 'rejected' ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 font-bold text-[11px]">
                                مسترد شدہ
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                لائیو ہے
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <button
                              disabled={isBusy || st !== 'approved'}
                              onClick={() => handleToggleBreaking(art.id, Boolean(art.is_breaking))}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold disabled:opacity-40 ${
                                art.is_breaking
                                  ? 'bg-red-600 text-white'
                                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                              }`}
                            >
                              {art.is_breaking ? 'بریکنگ فعال' : 'عام'}
                            </button>
                          </td>
                          <td className="p-3.5 text-slate-400 whitespace-nowrap">
                            {formatUrduDate(art.created_at || art.published_at)}
                          </td>
                          <td className="p-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                onClick={() => setPreviewArticle(art)}
                                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
                                title="پورا مضمون پڑھیں"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>پڑھیں</span>
                              </button>

                              {st !== 'approved' && (
                                <button
                                  disabled={isBusy}
                                  onClick={() => handleArticleStatusAction(art.id, 'approve')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1 disabled:opacity-50"
                                  title="منظور کر کے لائیو کریں"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>لائیو کریں</span>
                                </button>
                              )}

                              {st === 'pending' && (
                                <button
                                  disabled={isBusy}
                                  onClick={() => handleArticleStatusAction(art.id, 'reject')}
                                  className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold disabled:opacity-50"
                                >
                                  مسترد
                                </button>
                              )}

                              {st === 'approved' && (
                                <a
                                  href={`/articles/${art.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                                  title="لائیو صفحہ دیکھیں"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </a>
                              )}

                              <button
                                onClick={() => setEditingArticle(art)}
                                className="p-1.5 rounded-lg text-blue-700 hover:bg-blue-50"
                                title="ایڈٹ کریں"
                              >
                                <Edit className="w-4 h-4" />
                              </button>

                              <button
                                disabled={isBusy}
                                onClick={() => handleDeleteArticle(art.id)}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                title="حذف کریں"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۲: موبائل فونز اور قیمتیں */}
      {/* ========================================================= */}
      {activeTab === 'mobiles' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">موبائل فونز ماڈلز اور قیمتوں کا انتظام</h2>
              <p className="text-xs text-slate-500">ریٹس تبدیل کریں، ماڈل ایڈٹ کریں، یا CSV فائل سے پوری مارکیٹ اپلوڈ کریں۔</p>
            </div>
            <button
              onClick={() => setShowMobileModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>نیا موبائل ماڈل شامل کریں</span>
            </button>
          </div>

          <div className="bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 rounded-3xl p-6 sm:p-8 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm sm:text-base">
              <Upload className="w-5 h-5 text-emerald-700" />
              <span>ایکسل / CSV بلک امپورٹ</span>
            </div>
            <p className="text-xs text-slate-600">
              CSV کالمز: <code className="bg-white px-2 py-0.5 rounded border text-emerald-800 font-mono text-[11px]">brand,model_name,price_pkr,ram,storage,camera,battery,display,processor</code>
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                className="file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-800 text-xs text-slate-600"
              />
              <button
                onClick={handleCsvUpload}
                disabled={csvUploading || !csvFile}
                className="px-5 py-2.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white font-bold text-xs shadow-md disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>{csvUploading ? 'اپلوڈ جاری ہے...' : 'CSV امپورٹ چلائیں'}</span>
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">برانڈ</th>
                    <th className="p-3.5">ماڈل</th>
                    <th className="p-3.5">قیمت (روپے)</th>
                    <th className="p-3.5">ریم / میموری</th>
                    <th className="p-3.5">کیمرہ</th>
                    <th className="p-3.5">بیٹری</th>
                    <th className="p-3.5">ایکشنز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mobilesList.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-bold text-slate-800">{m.brand}</td>
                      <td className="p-3.5 font-bold text-emerald-800">
                        <a href={`/mobiles/${m.slug}`} target="_blank" className="hover:underline">
                          {m.model_name}
                        </a>
                      </td>
                      <td className="p-3.5 font-extrabold text-emerald-600">
                        روپے {new Intl.NumberFormat('ur-PK').format(m.price_pkr)}
                      </td>
                      <td className="p-3.5 text-slate-600">{m.ram || '—'} / {m.storage || '—'}</td>
                      <td className="p-3.5 text-slate-600 max-w-[150px] truncate">{m.camera || '—'}</td>
                      <td className="p-3.5 text-slate-600">{m.battery || '—'}</td>
                      <td className="p-3.5 flex items-center gap-1.5">
                        <button
                          onClick={() => setEditingMobile(m)}
                          className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50"
                          title="ایڈٹ کریں"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteMobile(m.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف کریں"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۳: رابطہ ڈائریکٹری */}
      {/* ========================================================= */}
      {activeTab === 'directory' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">رابطہ ڈائریکٹری کا انتظام</h2>
              <p className="text-xs text-slate-500">تھانے، ہسپتال، اور سرکاری دفاتر کے فون نمبرز کنٹرول کریں۔</p>
            </div>
            <button
              onClick={() => setShowContactModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>نیا ادارہ شامل کریں</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">ادارے کا نام</th>
                    <th className="p-3.5">شعبہ</th>
                    <th className="p-3.5">شہر و خطہ</th>
                    <th className="p-3.5">فون نمبر</th>
                    <th className="p-3.5">ایکشنز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contacts.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-bold text-slate-900">{c.title}</td>
                      <td className="p-3.5 text-slate-600">{c.category}</td>
                      <td className="p-3.5 text-slate-600">{c.city} ({c.region})</td>
                      <td className="p-3.5 font-bold text-emerald-800 font-mono" dir="ltr">{c.phone}</td>
                      <td className="p-3.5">
                        <button
                          onClick={() => handleDeleteContact(c.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف کریں"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۴: داخلے و جامعات */}
      {/* ========================================================= */}
      {activeTab === 'admissions' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">جامعات کے داخلہ اشتہارات کا انتظام</h2>
              <p className="text-xs text-slate-500">پاکستانی جامعات میں نئے داخلوں کی آخری تاریخ اور اپلائی لنکس درج کریں۔</p>
            </div>
            <button
              onClick={() => setShowAdmissionModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>نیا داخلہ اشتہار شامل کریں</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">عنوان</th>
                    <th className="p-3.5">جامعہ کا نام</th>
                    <th className="p-3.5">ڈگری لیول</th>
                    <th className="p-3.5">آخری تاریخ</th>
                    <th className="p-3.5">ایکشنز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {admissions.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-bold text-slate-900">{a.title}</td>
                      <td className="p-3.5 font-semibold text-emerald-800">{a.university_name}</td>
                      <td className="p-3.5 text-slate-600">{a.degree_level}</td>
                      <td className="p-3.5 text-slate-500">{a.deadline || 'جلد متوقع'}</td>
                      <td className="p-3.5">
                        <button
                          onClick={() => handleDeleteAdmission(a.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف کریں"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۵: قومی اخبارات */}
      {/* ========================================================= */}
      {activeTab === 'newspapers' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">قومی اخبارات و ای پیپرز کا انتظام</h2>
              <p className="text-xs text-slate-500">اخبارات، ای پیپرز اور ویب سائٹس کے لنکس کنٹرول کریں۔</p>
            </div>
            <button
              onClick={() => setShowNewspaperModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>نیا اخبار شامل کریں</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3.5">اخبار کا نام</th>
                    <th className="p-3.5">زبان</th>
                    <th className="p-3.5">کیٹیگری</th>
                    <th className="p-3.5">ویب سائٹ</th>
                    <th className="p-3.5">ایکشنز</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {newspapers.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50">
                      <td className="p-3.5 font-bold text-slate-900">{n.name}</td>
                      <td className="p-3.5 text-slate-600">{n.language}</td>
                      <td className="p-3.5 text-slate-600">{n.category}</td>
                      <td className="p-3.5 text-emerald-800 font-mono text-[11px]" dir="ltr">{n.website_url}</td>
                      <td className="p-3.5">
                        <button
                          onClick={() => handleDeleteNewspaper(n.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف کریں"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۶: خودکار نیوز سنک */}
      {/* ========================================================= */}
      {activeTab === 'cron' && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-10 space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-slate-900 font-nastaleeq">
              خودکار مکمل نیوز فیچ اور تجزیاتی انجن
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              اس بٹن پر کلک کرنے سے تمام مصدقہ اردو آر ایس ایس فیڈز سے مکمل خبریں حاصل ہو کر تجزیے کے ساتھ پورٹل پر شائع ہو جائیں گی۔
            </p>
          </div>

          <div className="pt-2">
            <button
              onClick={handleTriggerNewsSync}
              disabled={cronRunning}
              className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-700 hover:to-rose-800 text-white font-bold text-sm shadow-md transition-all active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${cronRunning ? 'animate-spin' : ''}`} />
              <span>{cronRunning ? 'مکمل خبریں فیچ ہو رہی ہیں...' : 'تازہ ترین خبریں خودکار فیچ کریں (Fetch Now)'}</span>
            </button>
          </div>

          {cronOutput && (
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3 font-mono text-xs">
              <div className="font-bold text-slate-800 font-urdu-sans text-sm">فیچنگ کا نتیجہ:</div>
              <pre className="text-slate-700 overflow-x-auto whitespace-pre-wrap" dir="ltr">
                {JSON.stringify(cronOutput, null, 2)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* ٹیب ۷: پاس ورڈ و سیکیورٹی کنٹرول */}
      {/* ========================================================= */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 font-nastaleeq">ایڈمن پاس ورڈ تبدیل کریں</h2>
              <p className="text-xs text-slate-500">اپنا موجودہ اور نیا پاس ورڈ درج کر کے محفوظ کریں۔</p>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">موجودہ پاس ورڈ:</label>
                <input
                  type="password"
                  required
                  value={passwordChange.currentPassword}
                  onChange={(e) => setPasswordChange({ ...passwordChange, currentPassword: e.target.value })}
                  placeholder="موجودہ پاس ورڈ..."
                  dir="ltr"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">نیا پاس ورڈ:</label>
                <input
                  type="password"
                  required
                  value={passwordChange.newPassword}
                  onChange={(e) => setPasswordChange({ ...passwordChange, newPassword: e.target.value })}
                  placeholder="کم از کم ۶ حروف کا نیا پاس ورڈ..."
                  dir="ltr"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">نئے پاس ورڈ کی تصدیق:</label>
                <input
                  type="password"
                  required
                  value={passwordChange.confirmPassword}
                  onChange={(e) => setPasswordChange({ ...passwordChange, confirmPassword: e.target.value })}
                  placeholder="نیا پاس ورڈ دوبارہ درج کریں..."
                  dir="ltr"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={passwordChange.loading}
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow-md transition-all disabled:opacity-50"
              >
                {passwordChange.loading ? 'محفوظ ہو رہا ہے...' : 'پاس ورڈ تبدیل کریں'}
              </button>
            </form>
          </div>

          <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-5 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-base">
                <ShieldCheck className="w-5 h-5" />
                <span>سرور سائیڈ سیکیورٹی و سیشن تحفظ</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                بھیجے گئے مضامین عوامی صفحات پر مکمل طور پر پوشیدہ رہتے ہیں اور صرف آپ کے لاگ ان شدہ سرور سیشن (`HttpOnly Signed Cookie`) کے ذریعے ہی دیکھے، ایڈٹ کیے یا لائیو کیے جا سکتے ہیں۔
              </p>
              <div className="p-4 bg-emerald-950/80 border border-emerald-500/30 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>اسٹیٹس: سرور پر تصدیق شدہ ایڈمن سیشن فعال ہے</span>
                </div>
                <div className="text-[11px] text-slate-300 font-mono" dir="ltr">
                  Admin: {loggedInEmail}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* موڈل: بھیجے گئے مضمون کا مکمل جائزہ (Preview & Approve) */}
      {/* ========================================================= */}
      {previewArticle && (
        <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                  {previewArticle.category}
                </span>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    (previewArticle.status || 'approved') === 'pending'
                      ? 'bg-amber-100 text-amber-800'
                      : previewArticle.status === 'rejected'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {(previewArticle.status || 'approved') === 'pending'
                    ? 'منظوری کا منتظر'
                    : previewArticle.status === 'rejected'
                    ? 'مسترد شدہ'
                    : 'لائیو شائع شدہ'}
                </span>
              </div>
              <button
                onClick={() => setPreviewArticle(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900 font-nastaleeq leading-snug">
                {previewArticle.title}
              </h3>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <User className="w-3.5 h-3.5 text-emerald-600" />
                  مصنف: {previewArticle.author_name || previewArticle.source_name || 'نامعلوم'}
                </span>
                <span>•</span>
                <span>تاریخ: {formatUrduDate(previewArticle.created_at || previewArticle.published_at)}</span>
              </div>
            </div>

            {previewArticle.image_url && (
              <img
                src={previewArticle.image_url}
                alt={previewArticle.title}
                className="w-full h-56 sm:h-72 object-cover rounded-2xl border border-slate-200"
              />
            )}

            {previewArticle.summary && (
              <div className="p-4 rounded-2xl bg-amber-50/70 border-r-4 border-amber-500 text-slate-800 font-nastaleeq text-lg leading-relaxed">
                <div className="text-xs font-bold text-amber-800 mb-1">خلاصہ:</div>
                {previewArticle.summary}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 font-nastaleeq text-xl text-slate-900 leading-[2.2] whitespace-pre-line">
              {previewArticle.content}
            </div>

            <div className="pt-4 border-t flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {(previewArticle.status || 'approved') !== 'approved' && (
                  <button
                    disabled={actionLoadingId === previewArticle.id}
                    onClick={() => handleArticleStatusAction(previewArticle.id, 'approve')}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>منظور کر کے لائیو کریں</span>
                  </button>
                )}

                {(previewArticle.status || 'approved') === 'approved' && (
                  <button
                    disabled={actionLoadingId === previewArticle.id}
                    onClick={() => handleArticleStatusAction(previewArticle.id, 'pending')}
                    className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs"
                  >
                    واپس پینڈنگ میں کریں (Unpublish)
                  </button>
                )}

                {previewArticle.status !== 'rejected' && (
                  <button
                    disabled={actionLoadingId === previewArticle.id}
                    onClick={() => handleArticleStatusAction(previewArticle.id, 'reject')}
                    className="px-4 py-2.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold text-xs"
                  >
                    مسترد کریں
                  </button>
                )}

                <button
                  onClick={() => {
                    const art = previewArticle;
                    setPreviewArticle(null);
                    setEditingArticle(art);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-100 hover:bg-blue-200 text-blue-800 font-bold text-xs flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5" />
                  <span>ترمیم کریں</span>
                </button>
              </div>

              <button
                onClick={() => setPreviewArticle(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                بند کریں
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ۱. نیا مضمون ماڈل */}
      {showArticleModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">نیا مضمون یا خبر تحریر کریں</h3>
              <button onClick={() => setShowArticleModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveArticle} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">عنوان:</label>
                <input
                  type="text"
                  required
                  value={newArticle.title}
                  onChange={(e) => setNewArticle({ ...newArticle, title: e.target.value })}
                  placeholder="عنوان لکھیں..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مصنف:</label>
                  <input
                    type="text"
                    value={newArticle.author_name}
                    onChange={(e) => setNewArticle({ ...newArticle, author_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">زمرہ:</label>
                  <select
                    value={newArticle.category}
                    onChange={(e) => setNewArticle({ ...newArticle, category: e.target.value as ArticleCategory })}
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {ARTICLE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">خلاصہ:</label>
                <textarea
                  rows={2}
                  value={newArticle.summary}
                  onChange={(e) => setNewArticle({ ...newArticle, summary: e.target.value })}
                  placeholder="خلاصہ..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">مکمل متن:</label>
                <textarea
                  rows={6}
                  required
                  value={newArticle.content}
                  onChange={(e) => setNewArticle({ ...newArticle, content: e.target.value })}
                  placeholder="اردو متن..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">تصویر URL:</label>
                <input
                  type="url"
                  value={newArticle.image_url}
                  onChange={(e) => setNewArticle({ ...newArticle, image_url: e.target.value })}
                  placeholder="https://images.unsplash.com/..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="new_is_breaking"
                  checked={newArticle.is_breaking}
                  onChange={(e) => setNewArticle({ ...newArticle, is_breaking: e.target.checked })}
                />
                <label htmlFor="new_is_breaking" className="font-bold text-slate-700">
                  بریکنگ نیوز مارکی میں شامل کریں
                </label>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowArticleModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  لائیو شائع کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۲. ایڈٹ مضمون ماڈل */}
      {editingArticle && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">مضمون ایڈٹ کریں</h3>
              <button onClick={() => setEditingArticle(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={(e) => handleUpdateArticle(e, false)} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">عنوان:</label>
                <input
                  type="text"
                  required
                  value={editingArticle.title}
                  onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">مصنف:</label>
                  <input
                    type="text"
                    value={editingArticle.author_name || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, author_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">زمرہ:</label>
                  <select
                    value={editingArticle.category}
                    onChange={(e) =>
                      setEditingArticle({ ...editingArticle, category: e.target.value as ArticleCategory })
                    }
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {ARTICLE_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">خلاصہ:</label>
                <textarea
                  rows={2}
                  value={editingArticle.summary || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, summary: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">مکمل متن:</label>
                <textarea
                  rows={6}
                  required
                  value={editingArticle.content}
                  onChange={(e) => setEditingArticle({ ...editingArticle, content: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">تصویر URL:</label>
                <input
                  type="url"
                  value={editingArticle.image_url || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, image_url: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="edit_is_breaking"
                  checked={Boolean(editingArticle.is_breaking)}
                  onChange={(e) => setEditingArticle({ ...editingArticle, is_breaking: e.target.checked })}
                />
                <label htmlFor="edit_is_breaking" className="font-bold text-slate-700">
                  بریکنگ نیوز مارکی میں شامل کریں
                </label>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t flex-wrap">
                <button
                  type="button"
                  onClick={() => setEditingArticle(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold">
                  تبدیلیاں محفوظ کریں
                </button>
                {(editingArticle.status || 'approved') !== 'approved' && (
                  <button
                    type="button"
                    onClick={(e) => handleUpdateArticle(e as any, true)}
                    className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                  >
                    محفوظ کریں اور لائیو کر دیں
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۳. نیا موبائل ماڈل */}
      {showMobileModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">نیا موبائل ماڈل شامل کریں</h3>
              <button onClick={() => setShowMobileModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMobile} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">برانڈ:</label>
                  <select
                    value={newMobile.brand}
                    onChange={(e) => setNewMobile({ ...newMobile, brand: e.target.value as MobileBrand })}
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {MOBILE_BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ماڈل کا نام:</label>
                  <input
                    type="text"
                    required
                    value={newMobile.model_name}
                    onChange={(e) => setNewMobile({ ...newMobile, model_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">قیمت (روپے):</label>
                <input
                  type="number"
                  required
                  min="1000"
                  value={newMobile.price_pkr || ''}
                  onChange={(e) => setNewMobile({ ...newMobile, price_pkr: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ریم:</label>
                  <input
                    type="text"
                    value={newMobile.ram}
                    onChange={(e) => setNewMobile({ ...newMobile, ram: e.target.value })}
                    placeholder="8 GB"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">میموری:</label>
                  <input
                    type="text"
                    value={newMobile.storage}
                    onChange={(e) => setNewMobile({ ...newMobile, storage: e.target.value })}
                    placeholder="128 GB"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">کیمرہ:</label>
                  <input
                    type="text"
                    value={newMobile.camera}
                    onChange={(e) => setNewMobile({ ...newMobile, camera: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">بیٹری:</label>
                  <input
                    type="text"
                    value={newMobile.battery}
                    onChange={(e) => setNewMobile({ ...newMobile, battery: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">تصویر کا URL:</label>
                <input
                  type="url"
                  value={newMobile.image_url}
                  onChange={(e) => setNewMobile({ ...newMobile, image_url: e.target.value })}
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowMobileModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  محفوظ کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۴. ایڈٹ موبائل ماڈل */}
      {editingMobile && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">موبائل کی تفصیلات ایڈٹ کریں</h3>
              <button onClick={() => setEditingMobile(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdateMobile} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">برانڈ:</label>
                  <select
                    value={editingMobile.brand}
                    onChange={(e) => setEditingMobile({ ...editingMobile, brand: e.target.value as MobileBrand })}
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {MOBILE_BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ماڈل:</label>
                  <input
                    type="text"
                    required
                    value={editingMobile.model_name}
                    onChange={(e) => setEditingMobile({ ...editingMobile, model_name: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">قیمت (پاکستانی روپے):</label>
                <input
                  type="number"
                  required
                  min="1000"
                  value={editingMobile.price_pkr}
                  onChange={(e) => setEditingMobile({ ...editingMobile, price_pkr: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border rounded-xl font-bold text-emerald-700"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ریم:</label>
                  <input
                    type="text"
                    value={editingMobile.ram || ''}
                    onChange={(e) => setEditingMobile({ ...editingMobile, ram: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسٹوریج:</label>
                  <input
                    type="text"
                    value={editingMobile.storage || ''}
                    onChange={(e) => setEditingMobile({ ...editingMobile, storage: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">کیمرہ:</label>
                  <input
                    type="text"
                    value={editingMobile.camera || ''}
                    onChange={(e) => setEditingMobile({ ...editingMobile, camera: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">بیٹری:</label>
                  <input
                    type="text"
                    value={editingMobile.battery || ''}
                    onChange={(e) => setEditingMobile({ ...editingMobile, battery: e.target.value })}
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingMobile(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  اپڈیٹ محفوظ کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۵. نیا رابطہ ماڈل */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">نیا رابطہ یا ادارہ شامل کریں</h3>
              <button onClick={() => setShowContactModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveContact} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">ادارے کا نام:</label>
                <input
                  type="text"
                  required
                  value={newContact.title}
                  onChange={(e) => setNewContact({ ...newContact, title: e.target.value })}
                  placeholder="تھانہ سٹی مظفرآباد..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">شعبہ:</label>
                  <select
                    value={newContact.category}
                    onChange={(e) => setNewContact({ ...newContact, category: e.target.value as DirectoryCategory })}
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {DIRECTORY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">خطہ:</label>
                  <select
                    value={newContact.region}
                    onChange={(e) => setNewContact({ ...newContact, region: e.target.value as DirectoryRegion })}
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    {DIRECTORY_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">شہر:</label>
                  <input
                    type="text"
                    required
                    value={newContact.city}
                    onChange={(e) => setNewContact({ ...newContact, city: e.target.value })}
                    placeholder="مظفرآباد"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">فون نمبر:</label>
                  <input
                    type="text"
                    required
                    value={newContact.phone}
                    onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
                    placeholder="05822-920000"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowContactModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  محفوظ کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۶. نیا داخلہ اشتہار ماڈل */}
      {showAdmissionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">نیا داخلہ اشتہار شامل کریں</h3>
              <button onClick={() => setShowAdmissionModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdmission} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اشتہار کا عنوان:</label>
                <input
                  type="text"
                  required
                  value={newAdmission.title}
                  onChange={(e) => setNewAdmission({ ...newAdmission, title: e.target.value })}
                  placeholder="بہار 2026 داخلے شروع ہیں..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">جامعہ کا نام:</label>
                <input
                  type="text"
                  required
                  value={newAdmission.university_name}
                  onChange={(e) => setNewAdmission({ ...newAdmission, university_name: e.target.value })}
                  placeholder="آزاد جموں و کشمیر یونیورسٹی"
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">ڈگری لیول:</label>
                  <input
                    type="text"
                    value={newAdmission.degree_level}
                    onChange={(e) => setNewAdmission({ ...newAdmission, degree_level: e.target.value })}
                    placeholder="بی ایس / ایم ایس / پی ایچ ڈی"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">آخری تاریخ:</label>
                  <input
                    type="text"
                    value={newAdmission.deadline}
                    onChange={(e) => setNewAdmission({ ...newAdmission, deadline: e.target.value })}
                    placeholder="30 دسمبر 2026"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">آن لائن اپلائی کا لنک (URL):</label>
                <input
                  type="url"
                  value={newAdmission.apply_url}
                  onChange={(e) => setNewAdmission({ ...newAdmission, apply_url: e.target.value })}
                  placeholder="https://ajku.edu.pk/admissions"
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAdmissionModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  محفوظ کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ۷. نیا اخبار ماڈل */}
      {showNewspaperModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg font-nastaleeq">نیا اخبار یا ای پیپر شامل کریں</h3>
              <button onClick={() => setShowNewspaperModal(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveNewspaper} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اخبار کا نام:</label>
                <input
                  type="text"
                  required
                  value={newNewspaper.name}
                  onChange={(e) => setNewNewspaper({ ...newNewspaper, name: e.target.value })}
                  placeholder="روزنامہ نوائے وقت..."
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">زبان:</label>
                  <select
                    value={newNewspaper.language}
                    onChange={(e) =>
                      setNewNewspaper({ ...newNewspaper, language: e.target.value as 'اردو' | 'انگریزی' })
                    }
                    className="w-full px-3 py-2 border rounded-xl"
                  >
                    <option value="اردو">اردو</option>
                    <option value="انگریزی">انگریزی</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">کیٹیگری:</label>
                  <input
                    type="text"
                    value={newNewspaper.category}
                    onChange={(e) => setNewNewspaper({ ...newNewspaper, category: e.target.value })}
                    placeholder="قومی / علاقائی"
                    className="w-full px-3 py-2 border rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">ویب سائٹ یا ای پیپر لنک (URL):</label>
                <input
                  type="url"
                  required
                  value={newNewspaper.website_url}
                  onChange={(e) => setNewNewspaper({ ...newNewspaper, website_url: e.target.value })}
                  placeholder="https://epaper.nawaiwaqt.com.pk"
                  className="w-full px-3 py-2 border rounded-xl"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowNewspaperModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
                >
                  منسوخ
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold">
                  محفوظ کریں
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
