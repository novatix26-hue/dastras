import React from 'react';
import { Job } from '@/lib/types';
import { formatUrduDate } from '@/lib/utils';
import { Building2, Clock, ExternalLink, MapPin, Newspaper, Users } from 'lucide-react';

interface JobCardProps {
  job: Job;
}

export default function JobCard({ job }: JobCardProps) {
  const isExpiringSoon = job.deadline
    ? new Date(job.deadline).getTime() - Date.now() < 1000 * 60 * 60 * 24 * 7
    : false;

  const orgName = (job.organization || '').trim();
  const isUrduOrg = /[\u0600-\u06FF]/.test(orgName);
  const isAjk = job.region === 'آزاد کشمیر';

  return (
    <div
      className={`portal-card p-6 bg-white flex flex-col justify-between transition-all duration-300 border-t-4 ${
        isAjk
          ? 'border-t-emerald-700 hover:border-emerald-700 ring-1 ring-emerald-100'
          : 'border-t-portal-primary hover:border-portal-primary'
      }`}
    >
      <div>
        {/* اوپری بیجز: علاقہ، سیکٹر اور آخری تاریخ */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold border ${
                isAjk
                  ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200'
              }`}
            >
              <MapPin className="w-3 h-3" />
              <span>{job.region}</span>
            </span>
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-bold border ${
                job.sector === 'سرکاری'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              {job.sector}
            </span>
          </div>

          {job.deadline && (
            <div
              className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-md ${
                isExpiringSoon
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>آخری تاریخ: {formatUrduDate(job.deadline)}</span>
            </div>
          )}
        </div>

        {/* ادارے / محکمے کا واضح اور نمایاں نام */}
        <div className="mb-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl text-white flex items-center justify-center flex-shrink-0 shadow-sm ${
              isAjk ? 'bg-emerald-700' : 'bg-slate-800'
            }`}
          >
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-slate-500 mb-0.5">
              ادارہ / محکمہ
            </div>
            <h3
              dir="auto"
              className={`text-lg font-black text-slate-900 leading-snug break-words ${
                isUrduOrg ? 'font-urdu-sans' : 'font-sans'
              }`}
            >
              {orgName}
            </h3>
          </div>
        </div>

        {/* آسامی / اشتہار کا عنوان */}
        <p dir="auto" className="text-base font-bold text-portal-slate leading-snug mb-2.5">
          {job.title}
        </p>

        {/* اضافی معلومات: شہر، آسامیاں، اخبار */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mb-2.5">
          {job.city && (
            <span className="px-2 py-0.5 rounded bg-slate-100 font-semibold">
              شہر: {job.city}
            </span>
          )}
          {job.vacancies && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold">
              <Users className="w-3 h-3" />
              <span>{job.vacancies}</span>
            </span>
          )}
          {job.newspaper && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 font-semibold">
              <Newspaper className="w-3 h-3" />
              <span>روزنامہ {job.newspaper}</span>
            </span>
          )}
        </div>

        {job.description && (
          <p className="text-sm text-slate-600 line-clamp-3 leading-relaxed">
            {job.description}
          </p>
        )}
      </div>

      <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="text-xs text-slate-400 truncate">
          {job.posted_date ? `اشاعت: ${formatUrduDate(job.posted_date)}` : job.source_feed || 'خودکار جاب الرٹ'}
        </div>
        <a
          href={job.apply_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 transition-colors shadow-sm flex-shrink-0"
        >
          <span>تفصیل و اپلائی کریں</span>
          <ExternalLink className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}
