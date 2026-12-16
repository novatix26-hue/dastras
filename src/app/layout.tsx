import type { Metadata } from 'next';
import './globals.css';
import Navbar from '@/components/Navbar';
import Ticker from '@/components/Ticker';
import Footer from '@/components/Footer';
import { ToastProvider } from '@/components/Toast';
import { getLivePetrolPrices, extractFuelSummary } from '@/lib/api/petrol';
import { getTickerArticles } from '@/lib/supabaseClient';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://dastras-five.vercel.app';

export const metadata: Metadata = {
  title: {
    default: 'Dastras (دسترس) | پاکستان، آزاد کشمیر اور دنیا بھر کی تازہ ترین خبریں و معلومات',
    template: '%s | Dastras دسترس',
  },
  description:
    'Dastras (دسترس) پاکستان، آزاد جموں و کشمیر اور دنیا بھر کی بریکنگ نیوز، سیاست، کھیل، صحت، ٹیکنالوجی، موبائل ریٹس، لائیو پٹرول قیمتیں، موسم اور اوقاتِ نماز کا مصدقہ اردو پورٹل۔',
  keywords: [
    'Dastras',
    'dastras',
    'Dastaras',
    'دسترس',
    'دسترس نیوز',
    'دسترس ویب سائٹ',
    'Dastras News',
    'Dastras Pakistan',
    'اردو خبریں',
    'پاکستان نیوز',
    'آزاد کشمیر خبریں',
    'موبائل ریٹس',
    'پٹرول ریٹس',
    'موسم پاکستان',
    'اوقات نماز',
  ],
  authors: [{ name: 'Dastras (دسترس) ٹیم', url: SITE_URL }],
  creator: 'Dastras (دسترس)',
  publisher: 'Dastras (دسترس)',
  metadataBase: new URL(SITE_URL),
  alternates: {
    canonical: SITE_URL,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
  openGraph: {
    title: 'Dastras (دسترس) - پاکستان، آزاد کشمیر اور دنیا بھر کا معتبر اردو نیٹ ورک',
    description:
      'Dastras (دسترس) پر پاکستان، آزاد جموں و کشمیر اور دنیا بھر سے لمحہ بہ لمحہ باوثوق بریکنگ نیوز، موبائل فون ریٹس، پٹرول قیمتیں اور لائیو یوٹیلیٹیز',
    url: SITE_URL,
    siteName: 'Dastras - دسترس',
    type: 'website',
    locale: 'ur_PK',
    images: [
      {
        url: '/logo.png',
        width: 512,
        height: 512,
        alt: 'Dastras دسترس لوگو',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dastras (دسترس) | پاکستان و آزاد کشمیر کی تازہ ترین خبریں',
    description: 'Dastras (دسترس) اردو نیوز، موبائل ریٹس، پٹرول قیمتیں، موسم اور اوقاتِ نماز۔',
    images: ['/logo.png'],
  },
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
      ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(process.env.NEXT_PUBLIC_BING_VERIFICATION
      ? { other: { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_VERIFICATION } }
      : {}),
  },
};

export const dynamic = 'force-dynamic';
export const revalidate = 0; // ہمیشہ تازہ ترین لائیو پٹرول، ڈیزل و ایل پی جی نرخ

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [petrolData, tickerArticles] = await Promise.all([
    getLivePetrolPrices(),
    getTickerArticles(25),
  ]);

  const { petrol: petrolPrice, diesel: dieselPrice, lpg: lpgPrice } = extractFuelSummary(petrolData);

  const brandJsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: 'Dastras (دسترس)',
        alternateName: ['دسترس', 'Dastras', 'Dastaras', 'دسترس نیوز', 'Dastras News'],
        description:
          'پاکستان، آزاد کشمیر اور دنیا بھر کی تازہ ترین اردو خبریں، تجزیے، موبائل ریٹس اور لائیو سروسز',
        inLanguage: 'ur-PK',
        potentialAction: {
          '@type': 'SearchAction',
          target: `${SITE_URL}/articles?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'NewsMediaOrganization',
        '@id': `${SITE_URL}/#organization`,
        name: 'Dastras (دسترس)',
        alternateName: ['دسترس', 'Dastras', 'Dastaras'],
        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/logo.png`,
        },
      },
    ],
  };

  return (
    <html lang="ur" dir="rtl">
      <head>
        <link rel="icon" href="/logo.png" type="image/png" />
        <meta name="google-adsense-account" content={process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || 'ca-pub-XXXXXXXXXXXXXXXX'} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(brandJsonLd) }}
        />
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || 'ca-pub-XXXXXXXXXXXXXXXX'}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-urdu-sans bg-slate-50 text-slate-900 min-h-screen flex flex-col selection:bg-emerald-100 selection:text-emerald-900">
        <ToastProvider>
          {/* مستقل گلوبل ہیڈر اور بریکنگ نیوز ٹکر (ہر صفحے پر مستقل فعال اور 0ms فوری اسکرولنگ) */}
          <div className="sticky top-0 z-40 bg-white shadow-sm">
            <Navbar petrolPrice={petrolPrice} dieselPrice={dieselPrice} lpgPrice={lpgPrice} />
            <Ticker initialArticles={tickerArticles} />
          </div>
          <main className="flex-1 pb-16">
            {children}
          </main>
          <Footer />
        </ToastProvider>
      </body>
    </html>
  );
}
