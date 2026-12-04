/**
 * Province ↔ city helpers for Admin dashboard user-distribution choropleth.
 * Keep in sync with PETZI `src/features/admin/lib/geo.ts` (IRAN_GEO).
 */
export const IRAN_GEO: Record<string, string[]> = {
  تهران: ['تهران', 'ری', 'شهریار', 'اسلامشهر', 'پاکدشت'],
  البرز: ['کرج', 'فردیس', 'نظرآباد'],
  اصفهان: ['اصفهان', 'کاشان', 'نجف‌آباد', 'خمینی‌شهر'],
  فارس: ['شیراز', 'مرودشت', 'جهرم'],
  'خراسان رضوی': ['مشهد', 'نیشابور', 'سبزوار'],
  'آذربایجان شرقی': ['تبریز', 'مراغه', 'مرند'],
  'آذربایجان غربی': ['ارومیه', 'خوی', 'مهاباد'],
  گیلان: ['رشت', 'انزلی', 'لاهیجان'],
  مازندران: ['ساری', 'بابل', 'آمل', 'چالوس'],
  خوزستان: ['اهواز', 'آبادان', 'دزفول'],
  کرمانشاه: ['کرمانشاه', 'اسلام‌آباد غرب'],
  کرمان: ['کرمان', 'رفسنجان', 'سیرجان'],
  همدان: ['همدان', 'ملایر', 'نهاوند'],
  یزد: ['یزد', 'میبد'],
  قم: ['قم'],
  قزوین: ['قزوین'],
  زنجان: ['زنجان'],
  گلستان: ['گرگان', 'گنبد کاووس'],
  هرمزگان: ['بندرعباس', 'قشم', 'کیش'],
  مرکزی: ['اراک', 'ساوه'],
  لرستان: ['خرم‌آباد', 'بروجرد'],
  اردبیل: ['اردبیل', 'پارس‌آباد'],
  کردستان: ['سنندج', 'سقز'],
  بوشهر: ['بوشهر', 'برازجان'],
  سمنان: ['سمنان', 'شاهرود'],
  'سیستان و بلوچستان': ['زاهدان', 'چابهار'],
  'چهارمحال و بختیاری': ['شهرکرد'],
  'کهگیلویه و بویراحمد': ['یاسوج'],
  ایلام: ['ایلام'],
  'خراسان شمالی': ['بجنورد'],
  'خراسان جنوبی': ['بیرجند'],
};

const CITY_TO_PROVINCE: Record<string, string> = Object.fromEntries(
  Object.entries(IRAN_GEO).flatMap(([province, cities]) =>
    cities.map((city) => [city, province]),
  ),
);

/** Resolve a city name to its province; returns null when unknown. */
export function provinceForCity(city: string | null | undefined): string | null {
  if (!city) return null;
  if (IRAN_GEO[city]) return city;
  return CITY_TO_PROVINCE[city] ?? null;
}
