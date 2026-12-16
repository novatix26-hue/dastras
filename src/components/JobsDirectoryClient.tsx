'use client';

import React, { useEffect, useState } from 'react';
import { Job, JobRegion, JobSector } from '@/lib/types';
import JobCard from '@/components/JobCard';
import { useToast } from '@/components/Toast';
import { Briefcase, MapPin, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react';

interface JobsDirectoryClientProps {
  initialJobs: Job[];
}

const REGIONS: ('تمام علاقے' | JobRegion)[] = [
  'تمام علاقے',
  'آزاد کشمیر',
  'اسلام آباد',
  'پنجاب',
  'سندھ',
  'خیبر پختونخوا',
  'بلوچستان',
  'گلگت بلتستان',
  'پاکستان',
];

const SECTORS: ('تمام' | JobSector)[] = ['تمام', 'سرکاری', 'نجی'];

export default function JobsDirectoryClient({ initialJobs }: JobsDirectoryClientProps) {
  const [jobs, setJobs] = useState<Job[]>(initialJobs);
  const [selectedRegion, setSelectedRegion] = useState<'تمام علاقے' | JobRegion>('تمام علاقے');
  const [selectedSector, setSelectedSector] = useState<'تمام' | JobSector>('تمام');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncing, setSyncing] = useState(false);
  const { showToast } = useToast();

  // صفحہ کھلنے پر پسِ منظر میں خودکار تازہ جابز چیک کریں
  useEffect(() => {
    let active = true;
    fetch('/api/jobs/sync', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && Array.isArray(data.jobs) && data.jobs.length > 0) {
          setJobs(data.jobs);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch('/api/jobs/sync?force=1', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data?.success && Array.isArray(data.jobs)) {
        setJobs(data.jobs);
        showToast(`${data.jobs.length} تازہ ترین جاب اشتہارات اپڈیٹ کر دیے گئے ہیں!`, 'success');
      } else {
        showToast('تازہ جابز چیک کرنے میں دشواری ہوئی، دوبارہ کوشش کریں۔', 'info');
      }
    } catch {
      showToast('نیٹ ورک خرابی، دوبارہ کوشش کریں۔', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const ajkCount = jobs.filter((j) => j.region === 'آزاد کشمیر').length;
  const govtCount = jobs.filter((j) => j.sector === 'سرکاری').length;

  const filteredJobs = jobs.filter((job) => {
    const matchesRegion = selectedRegion === 'تمام علاقے' || job.region === selectedRegion;
    const matchesSector = selectedSector === 'تمام' || job.sector === selectedSector;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      job.title.toLowerCase().includes(q) ||
      job.organization.toLowerCase().includes(q) ||
      (job.city && job.city.toLowerCase().includes(q)) ||
      (job.newspaper && job.newspaper.toLowerCase().includes(q)) ||
      job.region.toLowerCase().includes(q);
    return matchesRegion && matchesSector && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* ہیڈر */}
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 text-emerald-800 font-bold text-sm border border-emerald-200">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>پاکستان و آزاد کشمیر خودکار جاب ڈیٹیکشن سسٹم</span>
        </div>
        <h1 className="text-3xl sm:text-5xl font-extrabold text-portal-slate">
          پاکستان اور آزاد کشمیر کی تازہ ترین جابز
        </h1>
        <p className="text-lg text-slate-600">
          سرکاری محکموں، فورسز، بینکوں، جامعات اور نجی اداروں کے نئے اشتہارات آتے ہی سسٹم انہیں خودکار طور پر یہاں شائع کر دیتا ہے۔
        </p>
      </div>

      {/* فوری اعدادوشمار اور آٹو سنک بٹن */}
      <div className="portal-card p-6 bg-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-sm">
            <Briefcase className="w-4 h-4 text-emerald-700" />
            <span>کل فعال اشتہارات: {jobs.length}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedRegion('آزاد کشمیر')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm transition-colors cursor-pointer"
          >
            <MapPin className="w-4 h-4" />
            <span>آزاد کشمیر جابز: {ajkCount}</span>
          </button>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 font-bold text-sm">
            <ShieldCheck className="w-4 h-4 text-amber-700" />
            <span>سرکاری ملازمتیں: {govtCount}</span>
          </div>
        </div>

        <button
          onClick={handleManualSync}
          disabled={syncing}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold transition-colors disabled:opacity-50 self-start md:self-auto shadow-sm"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'تازہ جابز تلاش کی جا رہی ہیں...' : 'تازہ ترین جابز ابھی چیک کریں'}</span>
        </button>
      </div>

      {/* سرچ، علاقائی اور سیکٹر فلٹر */}
      <div className="portal-card p-6 bg-white space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="محکمہ، عہدہ، شہر (مثلاً مظفرآباد، اسلام آباد، لاہور) یا اخبار تلاش کریں..."
              className="w-full pr-12 pl-4 py-3 rounded-xl border border-slate-200 focus:border-portal-primary outline-none text-base font-medium bg-slate-50/60"
            />
          </div>

          <div className="flex items-center gap-2">
            {SECTORS.map((sector) => (
              <button
                key={sector}
                onClick={() => setSelectedSector(sector)}
                className={`px-4 py-3 rounded-xl text-sm font-bold transition-colors ${
                  selectedSector === sector
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {sector === 'تمام' ? 'تمام سیکٹرز' : `${sector} جابز`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <MapPin className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          {REGIONS.map((reg) => {
            const count =
              reg === 'تمام علاقے'
                ? jobs.length
                : jobs.filter((j) => j.region === reg).length;
            return (
              <button
                key={reg}
                onClick={() => setSelectedRegion(reg)}
                className={`px-3.5 py-1.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors ${
                  selectedRegion === reg
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {reg} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* جاب کارڈز لسٹ */}
      {filteredJobs.length === 0 ? (
        <div className="portal-card p-12 bg-white text-center space-y-3">
          <Briefcase className="w-12 h-12 text-slate-300 mx-auto" />
          <p className="text-xl font-bold text-slate-500">
            اس فلٹر میں کوئی فعال ملازمت نہیں ملی۔
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedRegion('تمام علاقے');
              setSelectedSector('تمام');
              setSearchQuery('');
            }}
            className="px-4 py-2 rounded-lg bg-emerald-50 text-emerald-800 font-bold text-sm hover:bg-emerald-100"
          >
            تمام جابز دکھائیں
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredJobs.map((job) => (
            <JobCard key={job.id} job={job} />
          ))}
        </div>
      )}
    </div>
  );
}
