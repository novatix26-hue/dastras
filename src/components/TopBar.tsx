import React from 'react';
import Link from 'next/link';
import { getLiveWeather } from '@/lib/api/weather';
import { getLiveCurrencyRates } from '@/lib/api/currency';
import { getLivePrayerTimings } from '@/lib/api/prayer';
import { getLivePetrolPrices, extractFuelSummary } from '@/lib/api/petrol';
import LiveFuelBadge from '@/components/LiveFuelBadge';
import { CloudSun, DollarSign, Calendar, Clock, ShieldCheck, PhoneCall, Fuel } from 'lucide-react';

interface TopBarProps {
  initialPetrolPrice?: number;
  initialDieselPrice?: number;
  initialLpgPrice?: number;
}

export default async function TopBar({ initialPetrolPrice, initialDieselPrice, initialLpgPrice }: TopBarProps = {}) {
  const [weather, currency, prayer, petrolData] = await Promise.all([
    getLiveWeather('Islamabad'),
    getLiveCurrencyRates(),
    getLivePrayerTimings('Islamabad'),
    initialPetrolPrice && initialDieselPrice && initialLpgPrice ? Promise.resolve(null) : getLivePetrolPrices(),
  ]);

  const usdRate = currency?.rates.find((r) => r.code === 'USD')?.rateAgainstPKR || 276.18;
  const fallbackSummary = extractFuelSummary(petrolData);
  const petrolPrice = initialPetrolPrice ?? fallbackSummary.petrol;
  const dieselPrice = initialDieselPrice ?? fallbackSummary.diesel;
  const lpgPrice = initialLpgPrice ?? fallbackSummary.lpg;

  // موجودہ عیسوی تاریخ پاکستان اسٹینڈرڈ ٹائم (PKT) میں
  const now = new Date();
  const pktParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
  }).formatToParts(now);
  const weekdayMap: Record<string, string> = {
    Sun: 'اتوار',
    Mon: 'پیر',
    Tue: 'منگل',
    Wed: 'بدھ',
    Thu: 'جمعرات',
    Fri: 'جمعہ',
    Sat: 'ہفتہ',
  };
  const urduMonths = [
    'جنوری', 'فروری', 'مارچ', 'اپریل', 'مئی', 'جون',
    'جولائی', 'اگست', 'ستمبر', 'اکتوبر', 'نومبر', 'دسمبر'
  ];
  const pktDayName = weekdayMap[pktParts.find((p) => p.type === 'weekday')?.value || ''] || 'آج';
  const pktDay = Number(pktParts.find((p) => p.type === 'day')?.value || now.getDate());
  const pktMonth = Number(pktParts.find((p) => p.type === 'month')?.value || now.getMonth() + 1) - 1;
  const pktYear = pktParts.find((p) => p.type === 'year')?.value || now.getFullYear();
  const gregorianUrdu = `${pktDayName}، ${pktDay} ${urduMonths[pktMonth]} ${pktYear}ء`;
  const hijriUrdu = prayer?.hijriDate || '۲۷ جمادی الاول ۱۴۴۸ ہجری';

  return (
    <div className="bg-slate-900 text-slate-200 border-b border-slate-800 text-xs sm:text-sm font-urdu-sans py-2 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* تاریخ اور اسلامی کیلنڈر */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <Calendar className="w-3.5 h-3.5" />
            <span>{hijriUrdu}</span>
          </div>
          <span className="text-slate-600 hidden sm:inline">|</span>
          <span className="text-slate-300 hidden md:inline">{gregorianUrdu}</span>
        </div>

        {/* لائیو ویجٹس سمری: موسم، ڈالر، نماز */}
        <div className="flex items-center gap-4 flex-wrap">
          {/* موسم */}
          {weather && (
            <Link 
              href="/weather" 
              className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
              title="پاکستان اور آزاد کشمیر کا مکمل موسم دیکھیں"
            >
              <CloudSun className="w-3.5 h-3.5 text-amber-400" />
              <span>
                {weather.urduCityName}: {weather.temperature}°C ({weather.weatherStatus})
              </span>
            </Link>
          )}

          {/* ڈالر ریٹ */}
          <Link 
            href="/currency-rates" 
            className="flex items-center gap-1.5 hover:text-emerald-400 transition-colors"
            title="کرنسی ریٹس اور کنورٹر"
          >
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
            <span>USD: روپے {usdRate}</span>
          </Link>

          {/* پٹرول، ڈیزل و ایل پی جی لائیو سرکاری ریٹ (تمام صفحات کے ساتھ ہم آہنگ) */}
          <LiveFuelBadge
            variant="topbar"
            initialPetrol={petrolPrice}
            initialDiesel={dieselPrice}
            initialLpg={lpgPrice}
          />

          {/* فوری روابط */}
          <div className="hidden sm:flex items-center gap-3 border-r border-slate-700 pr-3 mr-1">
            <Link href="/quran" className="hover:text-emerald-400 text-emerald-300 font-bold transition-colors">
              قرآن مجید
            </Link>
            <Link href="/prayer-times" className="hover:text-emerald-400 transition-colors">
              اوقات نماز
            </Link>
            <Link href="/directory" className="hover:text-emerald-400 transition-colors">
              ہیلپ لائنز
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
