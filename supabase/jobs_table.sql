-- پاکستان و آزاد کشمیر جابز (Jobs) ٹیبل اسکیما (اختیاری ڈیٹابیس پرسسٹنس کے لیے)
CREATE TABLE IF NOT EXISTS public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  organization TEXT NOT NULL,
  region TEXT NOT NULL DEFAULT 'پاکستان',
  city TEXT,
  sector TEXT NOT NULL DEFAULT 'سرکاری',
  vacancies TEXT,
  newspaper TEXT,
  posted_date DATE,
  deadline DATE,
  apply_url TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  source_feed TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobs_active_deadline ON public.jobs (is_active, deadline);
CREATE INDEX IF NOT EXISTS idx_jobs_region ON public.jobs (region);

ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read active jobs" ON public.jobs;
CREATE POLICY "Public read active jobs"
  ON public.jobs FOR SELECT
  USING (is_active = TRUE);
