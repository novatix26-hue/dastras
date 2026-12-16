import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Dastras - دسترس | اردو نیوز و معلوماتی پورٹل',
    short_name: 'Dastras دسترس',
    description:
      'پاکستان، آزاد کشمیر اور دنیا بھر کی تازہ ترین اردو خبریں، تجزیے، قرآن مجید، موبائل ریٹس، پٹرول قیمتیں اور اوقاتِ نماز',
    start_url: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#065f46',
    lang: 'ur',
    dir: 'rtl',
    icons: [
      {
        src: '/logo.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
