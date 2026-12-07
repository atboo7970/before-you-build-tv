/* صور الحلقات المولّدة — scripts/gen-stills.mjs.
   الـ glob بيخلّي Vite يحسب الاسم بالهاش، فالروابط شغالة تحت أي مسار. */
const files = import.meta.glob('../assets/stills/*.svg', { eager: true, query: '?url', import: 'default' });

export function stillFor(i) {
  return files['../assets/stills/ch-' + (i + 1) + '.svg'] || null;
}
