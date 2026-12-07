// كل قناة = حلقة. الحلقة الأولى موجودة، والباقي لسه.
export const CHANNELS = [
  {
    n: 1,
    title: 'كوداك ١٩٩٧',
    sub: 'الحلقة الأولى',
    src: 'assets/kodak-ident.mp4',
    poster: 'assets/poster.jpg'
  },
  { n: 2, title: 'نوكيا ٢٠٠٧', sub: 'قريباً' },
  { n: 3, title: 'ياهو وجوجل', sub: 'قريباً' },
  { n: 4, title: 'فوري', sub: 'قريباً' }
];

export const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n).replace(/\d/g, (d) => AR[+d]);
