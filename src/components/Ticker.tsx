'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Flame, ChevronLeft } from 'lucide-react';
import { Article } from '@/lib/types';

interface TickerProps {
  initialArticles?: Article[];
}

export default function Ticker({ initialArticles = [] }: TickerProps) {
  const [articles, setArticles] = useState<Article[]>(initialArticles);

  // فاسٹ ہائیڈریشن اور کیش مینجمنٹ (0ms فوری لوڈنگ)
  useEffect(() => {
    if (initialArticles && initialArticles.length > 0) {
      setArticles(initialArticles);
      try {
        localStorage.setItem('dastaras_ticker_cache', JSON.stringify(initialArticles.slice(0, 25)));
      } catch {}
    } else {
      try {
        const cached = localStorage.getItem('dastaras_ticker_cache');
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setArticles(parsed);
          }
        }
      } catch {}
    }
  }, [initialArticles]);

  // صرف قومی، بین الاقوامی اور بریکنگ خبریں (کہانیوں کے عنوانات ٹکر میں شامل نہ ہوں)
  const filteredArticles = articles.filter(
    (item) => item.category !== 'kids' && !item.category?.includes('کہانی')
  );

  // عنوان کی تکرار کا مکمل خاتمہ
  const seen = new Set<string>();
  const uniqueArticles = filteredArticles.filter((item) => {
    const t = item.title?.trim().replace(/\s+/g, ' ');
    if (!t || seen.has(t)) return false;
    seen.add(t);
    return true;
  });

  if (uniqueArticles.length === 0) return null;

  // ہموار لامتناہی اسکرولنگ (Seamless Infinite Marquee) کے لیے دوہری لسٹ
  const displayArticles = [...uniqueArticles, ...uniqueArticles];

  return (
    <div className="bg-gradient-to-r from-red-700 via-red-600 to-rose-700 text-white font-urdu-sans shadow-md border-b border-red-800/80 overflow-hidden select-none">
      <div className="max-w-7xl mx-auto flex items-stretch justify-between h-11 overflow-hidden">
        {/* بریکنگ نیوز بیج (پوری اونچائی کے ساتھ متوازن اور نمایاں) */}
        <div className="bg-red-950 h-full px-3 sm:px-4 flex items-center justify-center gap-2 whitespace-nowrap z-20 shadow-md border-l border-red-800/80 shrink-0">
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-yellow-300"></span>
          </span>
          <Flame className="w-4 h-4 text-yellow-400 fill-yellow-400 animate-pulse shrink-0" />
          <span className="hidden sm:inline font-nastaleeq text-xl sm:text-2xl font-bold leading-none pt-1">
            بریکنگ نیوز:
          </span>
          <span className="sm:hidden font-nastaleeq text-lg font-bold leading-none pt-1">
            تازہ ترین:
          </span>
        </div>

        {/* بغیر وقفے رواں مارکی (بڑا بولڈ نستعلیق ٹیکسٹ، صاف کناروں اور متوازن الائنمنٹ کے ساتھ) */}
        <div
          className="flex-1 min-w-0 h-full overflow-hidden flex items-center relative mx-1 sm:mx-2 [mask-image:linear-gradient(to_right,transparent,black_18px,black_calc(100%-18px),transparent)]"
          dir="rtl"
        >
          <div
            className="animate-marquee flex items-center gap-8 sm:gap-10 h-full w-max shrink-0"
            style={{ animationDuration: '185s' }}
          >
            {displayArticles.map((item, idx) => (
              <Link
                key={`${item.id || 'tick'}-${idx}`}
                href={`/articles/${item.slug}`}
                className="inline-flex items-center gap-2 sm:gap-2.5 h-full hover:text-yellow-200 transition-colors cursor-pointer shrink-0 group whitespace-nowrap"
              >
                <span className="text-yellow-300 font-black text-base sm:text-lg leading-none">◆</span>
                <span className="group-hover:underline font-nastaleeq text-[21px] sm:text-[24px] font-bold leading-[1.35] pt-0.5">
                  {item.title}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* تمام دیکھیں بٹن (پوری اونچائی کے ساتھ بائیں جانب متوازن) */}
        <Link
          href="/category/pakistan"
          className="hidden md:flex items-center justify-center gap-1.5 bg-red-900 hover:bg-red-950 h-full px-4 font-nastaleeq text-base sm:text-lg font-bold whitespace-nowrap z-20 transition-colors border-r border-red-800/80 shadow-sm shrink-0"
        >
          <span className="leading-none pt-1">تمام خبریں</span>
          <ChevronLeft className="w-4 h-4 shrink-0" />
        </Link>
      </div>
    </div>
  );
}
