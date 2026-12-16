import type { Metadata } from 'next';
import JobsDirectoryClient from '@/components/JobsDirectoryClient';
import { syncLiveJobs } from '@/lib/jobsSync';

export const revalidate = 600; // ہر 10 منٹ بعد خودکار ری ویلیڈیٹ

export const metadata: Metadata = {
  title: 'پاکستان اور آزاد کشمیر کی تازہ ترین جابز (ملازمتیں) | دسترس',
  description:
    'پاکستان اور آزاد جموں و کشمیر میں سرکاری و نجی ملازمتوں کے تازہ ترین اشتہارات، آخری تاریخ اور آن لائن اپلائی لنکس خودکار اپڈیٹس کے ساتھ۔',
  alternates: {
    canonical: '/jobs',
  },
};

export default async function JobsPage() {
  let initialJobs = [] as Awaited<ReturnType<typeof syncLiveJobs>>['jobs'];
  try {
    const result = await syncLiveJobs({ force: false });
    initialJobs = result.jobs;
  } catch (err) {
    console.warn('[JobsPage] Initial SSR sync failed:', err);
  }

  return <JobsDirectoryClient initialJobs={initialJobs} />;
}
