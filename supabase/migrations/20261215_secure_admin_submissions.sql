-- ============================================================================
-- سیکیورٹی اپ گریڈ: بھیجے گئے (pending) مضامین صرف ایڈمن دیکھ اور منظور کر سکے
-- ============================================================================

ALTER TABLE IF EXISTS articles ENABLE ROW LEVEL SECURITY;

-- 1. عوامی قارئین صرف منظور شدہ (approved) مضامین ہی دیکھ سکیں
DROP POLICY IF EXISTS "عوامی قارئین مضامین دیکھ سکتے ہیں" ON articles;
DROP POLICY IF EXISTS "عوامی قارئین منظور شدہ مضامین دیکھ سکتے ہیں" ON articles;
CREATE POLICY "عوامی قارئین منظور شدہ مضامین دیکھ سکتے ہیں" ON articles
  FOR SELECT
  USING (status = 'approved' OR status IS NULL OR auth.role() = 'authenticated');

-- 2. کوئی بھی صارف صرف 'pending' حالت میں مضمون جمع کروا سکے (براہ راست approved نہیں)
DROP POLICY IF EXISTS "کوئی بھی شخص نیا مضمون جمع کروا سکتا ہے" ON articles;
CREATE POLICY "کوئی بھی شخص نیا مضمون جمع کروا سکتا ہے" ON articles
  FOR INSERT
  WITH CHECK (status = 'pending');

-- 3. مضامین کو اپڈیٹ، منظور (live) یا حذف کرنے کا اختیار صرف تصدیق شدہ ایڈمن (authenticated/service_role) کے پاس ہو
DROP POLICY IF EXISTS "سروس رول اور ایڈمن مضامین تبدیل کر سکتے ہیں" ON articles;
DROP POLICY IF EXISTS "ایڈمن مضامین میں ردوبدل کر سکتے ہیں" ON articles;
CREATE POLICY "ایڈمن مضامین اپڈیٹ کر سکتے ہیں" ON articles
  FOR UPDATE
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "ایڈمن مضامین حذف کر سکتے ہیں" ON articles
  FOR DELETE
  USING (auth.role() = 'authenticated');
