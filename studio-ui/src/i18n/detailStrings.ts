import type { Lang } from './strings'

const en = {
  back: '← My plans',
  refresh: 'Refresh',
  cancel: 'Cancel plan',
  resume: 'Continue',
  status: 'Status',
  images: 'Images in this plan',
  credits: 'Image credits this month',
  leftOf: 'left of',
  redos: 'Image redos this month',
  creatingNow: 'We are creating your posts now. This page updates by itself.',
  needsAttention: 'This plan stopped and needs your attention. You can continue it, or cancel it to get the reserved credits back.',
  approvalNote: 'Approval happens in Telegram. Each post is published only after you approve it there.',
  post: 'Post',
  imageSoon: 'Image coming soon',
  captionSoon: 'Your caption will appear here.',
  redo: 'Redo image',
  redoTitle: 'Redo the image for post {n}?',
  redoBody: 'This creates a new image and uses one of your image redos ({l} left this month). Each image can be redone once.',
  redoFeedback: 'What should change? (optional)',
  redoYes: 'Yes, redo (uses 1 redo)',
  redoOnce: 'Each image can be redone once. If it was redone already, we will tell you.',
  cancelTitle: 'Cancel this plan?',
  cancelBody: 'Your reserved image credits will be given back. This cannot be undone.',
  cancelYes: 'Yes, cancel',
  keep: 'Keep it',
  resumeTitle: 'Continue this plan?',
  resumeBody: 'We will keep creating the images and captions that are missing, using the credits already reserved for this plan.',
  resumeYes: 'Yes, continue',
  back2: 'Go back',
  wait: 'Please wait...',
  expired: 'The planned time has passed. Pick a new time (free).',
  expiredWait: 'You can pick a new time once everything has finished.',
  changeTime: 'Change time',
  saving: 'Saving...',
  loadFailed: 'We could not load this plan.',
  actionFailed: 'That did not work. Please try again.',
  retry: 'Try again',
  stage_queued: 'Getting started',
  stage_planning: 'Planning your topics',
  stage_prompts: 'Designing your images',
  stage_captions: 'Writing your captions',
  stage_images: 'Creating your images',
  stage_stored: 'Saving your images',
  stage_scheduled: 'All set',
}

const ar: typeof en = {
  back: 'خططي →',
  refresh: 'تحديث',
  cancel: 'إلغاء الخطة',
  resume: 'كمّل',
  status: 'الحالة',
  images: 'الصور في الخطة',
  credits: 'رصيد الصور الشهر ده',
  leftOf: 'فاضل من',
  redos: 'إعادات الصور الشهر ده',
  creatingNow: 'بنجهز بوستاتك دلوقتي. الصفحة بتتحدث لوحدها.',
  needsAttention: 'الخطة وقفت ومحتاجة انتباهك. تقدر تكمّلها أو تلغيها وترجّع الرصيد المحجوز.',
  approvalNote: 'الموافقة في تليجرام. كل بوست بيتنشر بس بعد ما توافق عليه هناك.',
  post: 'بوست',
  imageSoon: 'الصورة جاية',
  captionSoon: 'الكابشن هيظهر هنا.',
  redo: 'أعد الصورة',
  redoTitle: 'تعيد صورة البوست {n}؟',
  redoBody: 'ده هيعمل صورة جديدة ويستهلك واحدة من إعادات الصور ({l} فاضلة الشهر ده). كل صورة تتعاد مرة واحدة.',
  redoFeedback: 'إيه اللي يتغير؟ (اختياري)',
  redoYes: 'أيوه، أعدها (بتستهلك إعادة)',
  redoOnce: 'كل صورة تتعاد مرة واحدة. لو اتعادت قبل كده هنقولك.',
  cancelTitle: 'تلغي الخطة دي؟',
  cancelBody: 'رصيد الصور المحجوز هيرجع لك. مش هينفع تتراجع.',
  cancelYes: 'أيوه، الغي',
  keep: 'سيبها',
  resumeTitle: 'تكمّل الخطة دي؟',
  resumeBody: 'هنكمل نعمل الصور والكابشنز الناقصة، بالرصيد المحجوز للخطة دي.',
  resumeYes: 'أيوه، كمّل',
  back2: 'رجوع',
  wait: 'استنى شوية...',
  expired: 'ميعاد البوست عدّى. اختار ميعاد جديد (مجاني).',
  expiredWait: 'هتقدر تختار ميعاد جديد لما كل حاجة تخلص.',
  changeTime: 'غيّر الميعاد',
  saving: 'جاري الحفظ...',
  loadFailed: 'مقدرناش نحمّل الخطة دي.',
  actionFailed: 'ماتمّتش. جرّب تاني.',
  retry: 'جرّب تاني',
  stage_queued: 'بنبدأ',
  stage_planning: 'بنخطط موضوعاتك',
  stage_prompts: 'بنصمم صورك',
  stage_captions: 'بنكتب الكابشنز',
  stage_images: 'بنعمل صورك',
  stage_stored: 'بنحفظ صورك',
  stage_scheduled: 'كله جاهز',
}

export const detailStrings: Record<Lang, typeof en> = { en, ar }

type Tone = 'ok' | 'warn' | 'danger' | 'info' | ''
interface L { text: string; tone: Tone }
const table = (m: Record<string, [string, string, Tone]>, lang: Lang, v: string | null): L => {
  if (v === null) return { text: '', tone: '' }
  const r = m[v]
  return r ? { text: lang === 'ar' ? r[1] : r[0], tone: r[2] } : { text: v.replace(/_/g, ' '), tone: '' }
}

const image: Record<string, [string, string, Tone]> = {
  pending: ['Image waiting', 'الصورة مستنية', ''],
  generating: ['Creating image', 'بنعمل الصورة', 'info'],
  done: ['Image ready', 'الصورة جاهزة', 'ok'],
  failed: ['Image failed', 'الصورة فشلت', 'danger'],
}
const postS: Record<string, [string, string, Tone]> = {
  pending: ['Preparing', 'بنجهز', 'info'],
  scheduled: ['Scheduled', 'متجدول', 'ok'],
  failed: ['Not scheduled', 'مش متجدول', 'danger'],
  slot_expired: ['Time has passed', 'الميعاد عدّى', 'warn'],
}
const review: Record<string, [string, string, Tone]> = {
  pending: ['Approval request queued', 'طلب الموافقة في الطابور', 'info'],
  sending: ['Sending for approval', 'بنبعته للموافقة', 'info'],
  awaiting_approval: ['Waiting for your approval in Telegram', 'مستني موافقتك في تليجرام', 'warn'],
  approved: ['Approved', 'تمت الموافقة', 'ok'],
  rejected: ['Rejected', 'مرفوض', 'danger'],
  needs_attention: ['Approval needs attention', 'الموافقة محتاجة انتباه', 'warn'],
}

export const imageLabel = (v: string | null, l: Lang) => table(image, l, v)
export const postLabel = (v: string | null, l: Lang) => table(postS, l, v)
export const reviewLabel = (v: string | null, l: Lang): L =>
  v === null ? { text: l === 'ar' ? 'لسه ما اتبعتش للموافقة' : 'Not sent for approval yet', tone: '' } : table(review, l, v)
