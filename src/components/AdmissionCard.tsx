import React from 'react';
import { Admission } from '@/lib/types';
import { formatUrduDate } from '@/lib/utils';
import { GraduationCap, Calendar, ExternalLink, Clock } from 'lucide-react';

interface AdmissionCardProps {
  admission: Admission;
}

export default function AdmissionCard({ admission }: AdmissionCardProps) {
  // تاریخ کی میعاد چیک کریں
  const isExpiringSoon = admission.deadline ? (
    new Date(admission.deadline).getTime() - new Date().getTime() < 1000 * 60 * 60 * 24 * 7
  ) : false;

  const uniName = (admission.university_name || '').trim();
  const isUrduUniName = /[\u0600-\u06FF]/.test(uniName);

  // اگر ٹائٹل کے شروع میں یونیورسٹی کا نام دہرایا جا رہا ہو تو اسے صاف کر کے الگ دکھائیں
  let cleanHeadline = (admission.title || '').trim();
  if (uniName && cleanHeadline.toLowerCase().startsWith(uniName.toLowerCase())) {
    cleanHeadline = cleanHeadline
      .slice(uniName.length)
      .replace(/^[\s—–\-:]+/, '')
      .trim();
  }
  if (!cleanHeadline) {
    cleanHeadline = 'نئے تعلیمی سیشن کے داخلے کھلے ہیں';
  }

  return (
    <div className="portal-card p-6 bg-white flex flex-col justify-between hover:border-portal-gold transition-all duration-300 border-t-4 border-t-portal-gold">
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="px-3 py-1 rounded-md bg-amber-50 text-portal-gold font-bold text-xs border border-amber-200">
            {admission.degree_level}
          </span>
          {admission.deadline && (
            <div className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md ${
              isExpiringSoon ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-slate-100 text-slate-600'
            }`}>
              <Clock className="w-3.5 h-3.5" />
              <span>آخری تاریخ: {formatUrduDate(admission.deadline)}</span>
            </div>
          )}
        </div>

        {/* یونیورسٹی کا واضح اور نمایاں نام */}
        <div className="mb-3 p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-200 flex items-center gap-3 shadow-xs">
          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-emerald-700 mb-0.5">
              یونیورسٹی / تعلیمی ادارہ
            </div>
            <h3
              dir="auto"
              className={`text-lg sm:text-xl font-black text-emerald-950 leading-snug break-words ${
                isUrduUniName ? 'font-urdu-sans' : 'font-sans'
              }`}
            >
              {uniName || cleanHeadline}
            </h3>
          </div>
        </div>

        <p className="text-base font-bold text-portal-slate leading-snug mb-2">
          {cleanHeadline}
        </p>

        {admission.description && (
          <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed">
            {admission.description}
          </p>
        )}
      </div>

      <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
        <span className="text-xs text-slate-400 truncate">
          {admission.source_feed || 'آن لائن پورٹل'}
        </span>
        <a
          href={admission.apply_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-portal-gold text-white text-sm font-bold hover:bg-amber-600 transition-colors shadow-sm flex-shrink-0"
        >
          <span>آن لائن اپلائی کریں</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}
