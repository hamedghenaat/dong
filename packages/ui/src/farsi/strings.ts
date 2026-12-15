/**
 * All user-facing strings, Farsi-first. Centralized so the UI is fully RTL and
 * translatable. Code/comments stay English; everything the user sees is here.
 */

export const fa = {
  appName: "دَنگی دُنگ",
  tagline: "دنگت چقدره؟",
  back: "بازگشت",
  popOut: "باز کردن در پنجرهٔ جدا",

  states: {
    unsupportedTitle: "این سایت پشتیبانی نمی‌شود",
    unsupportedBody:
      "دَنگی دُنگ فعلاً فقط روی snappfood.ir کار می‌کند. لطفاً صفحهٔ اسنپ‌فود را باز کنید.",
    permissionTitle: "نیاز به دسترسی",
    permissionBody:
      "برای خواندن سبد خرید شما، دَنگی دُنگ فقط به snappfood.ir دسترسی می‌خواهد. هیچ داده‌ای جایی ارسال نمی‌شود.",
    permissionCta: "اجازه دسترسی به اسنپ‌فود",
    notAuthTitle: "اتصال به اسنپ‌فود برقرار نشد",
    notAuthBody:
      "اگر وارد حساب خود شده‌اید، «تلاش دوباره» را بزنید تا صفحهٔ اسنپ‌فود تازه شود. در غیر این صورت، ابتدا وارد شوید.",
    loading: "در حال خواندن سبد خرید…",
    noOrderTitle: "سبد یا سفارش فعالی پیدا نشد",
    noOrderBody: "یک سبد خرید بسازید یا سفارش در جریان داشته باشید، سپس دوباره امتحان کنید.",
    errorTitle: "خطایی رخ داد",
    retry: "تلاش دوباره",
    showReorders: "محاسبه ی سفارش‌های قبلی",
  },

  reorder: {
    title: "سفارش‌های قبلی",
    subtitle: "یک سفارش قبلی را برای محاسبه و تقسیم انتخاب کنید",
    select: "انتخاب",
    back: "بازگشت",
    itemsCount: "تعداد آیتم",
    loadingMore: "در حال بارگذاری بیشتر…",
    noMore: "پایان فهرست",
    emptyTitle: "سفارش قبلی‌ای پیدا نشد",
    emptyBody: "هنوز سفارشی ثبت نکرده‌اید یا تاریخچه‌ای در دسترس نیست.",
  },

  pending: {
    title: "سفارش‌های جاری",
    subtitle: "برای دیدن جزئیات و تقسیم، یک سفارش را انتخاب کنید.",
  },

  summary: {
    title: "صورتحساب",
    lineTotal: "جمع ردیف",
    difference: "اختلاف",
    quantity: "تعداد",
    gross: "قیمت",
    discount: "تخفیف آیتم",
    coupon: "تخفیف کوپن",
    vat: "مالیات بر ارزش افزوده",
    delivery: "هزینه ارسال",
    service: "هزینه خدمات",
    shared: "هزینه‌های مشترک",
    finalPerItem: "مبلغ نهایی",
    payableTotal: "مبلغ قابل پرداخت",
    approximateNote:
      "مبلغ تقریبی است. ممکن است تخفیف، مالیات یا هزینه‌های ارسال و خدمات کامل نباشد.",
    reconciledOk: "جمع صورتحساب با اسنپ‌فود هم‌خوان است.",
    reconciledOff: "جمع محاسبه‌شده با مبلغ اسنپ‌فود متفاوت است.",
    serverTotal: "مبلغ اعلام‌شده",
    product: "محصول",
  },

  split: {
    title: "تقسیم بین افراد",
    addPerson: "افزودن نفر",
    personNamePlaceholder: "نام نفر",
    sharedMode: "نحوهٔ تقسیم هزینه‌های مشترک",
    sharedModeHint: "هزینه‌های مشترک را به‌طور مساوی یا به نسبت مبلغ سفارش هر نفر تقسیم کنید.",
    modeEqual: "مساوی",
    modeProportional: "به‌نسبت سهم",
    modeManual: "دستی",
    assign: "اختصاص",
    expand: "تفکیک تعداد",
    splitEqually: "تقسیم مساوی این آیتم",
    splitAllEqually: "تقسیم مساوی کل صورتحساب",
    addPeopleHint: "برای تقسیم، ابتدا افراد را اضافه کنید.",
    perPerson: "سهم هر نفر",
    items: "آیتم‌ها",
    unassigned: "تخصیص‌نیافته",
    total: "جمع",
    startSplit: "تقسیم صورتحساب",
    backToSummary: "بازگشت به صورتحساب",
    remove: "حذف",
  },

  options: {
    title: "تنظیمات دَنگی دُنگ",
    privacy: "حریم خصوصی",
    privacyBody:
      "محاسبات روی دستگاه شما انجام می‌شود. برای دریافت سفارش‌ها از اسنپ‌فود، توکن ورود موقتاً در حافظهٔ مرورگر نگه‌داری می‌شود.",
    defaultSharedMode: "نحوهٔ پیش‌فرض تقسیم هزینه‌های مشترک",
    clearData: "پاک‌کردن همهٔ داده‌های محلی",
    clearConfirm: "تمام محاسبات و تقسیم‌های محلی حذف می‌شوند. مطمئن هستید؟",
    cleared: "داده‌های محلی پاک شد.",
  },

  unit: "تومان",
} as const;

export type Strings = typeof fa;
