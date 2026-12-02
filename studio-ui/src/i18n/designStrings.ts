import type { Lang } from './strings'

const en = {
  approved: 'Approved',
  waiting: 'Waiting for approval',
  count: '{n} designs',
  more: 'Show more',
  loading: 'Loading...',
  emptyTitle: 'No designs yet',
  emptyText: 'Designs appear here after you plan your posts.',
  plan: 'Plan new posts',
  loadFailed: 'We could not load your designs.',
  oldBackend: 'The server does not have the designs list yet. Apply the step 6 server patch and restart the backend.',
  retry: 'Try again',
  close: 'Close',
  idea: 'Idea',
  caption: 'Caption',
}

const ar: typeof en = {
  approved: 'تمت الموافقة',
  waiting: 'مستني الموافقة',
  count: '{n} ديزاين',
  more: 'اعرض أكتر',
  loading: 'جاري التحميل...',
  emptyTitle: 'مفيش ديزاينات لسه',
  emptyText: 'الديزاينات بتظهر هنا بعد ما تخطط بوستاتك.',
  plan: 'خطط بوستات جديدة',
  loadFailed: 'مقدرناش نحمّل ديزايناتك.',
  oldBackend: 'السيرفر لسه معندوش قائمة الديزاينات. طبّق تعديل السيرفر بتاع الخطوة 6 وأعد تشغيل الباك اند.',
  retry: 'جرّب تاني',
  close: 'إغلاق',
  idea: 'الفكرة',
  caption: 'الكابشن',
}

export const designStrings: Record<Lang, typeof en> = { en, ar }
