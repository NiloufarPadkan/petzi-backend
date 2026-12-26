export enum ReportType {
  RESERVATIONS = 'reservations',
  REVENUE = 'revenue',
  VET_PERFORMANCE = 'vet_performance',
  OWNER_SATISFACTION = 'owner_satisfaction',
  VACCINATION = 'vaccination',
}

export enum ReportStatus {
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum ReportCategory {
  RESERVATIONS = 'reservations',
  FINANCE = 'finance',
  HUMAN_RESOURCES = 'human_resources',
  SUPPORT = 'support',
  HEALTH = 'health',
}

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  [ReportStatus.PROCESSING]: 'در حال پردازش',
  [ReportStatus.COMPLETED]: 'تکمیل شده',
  [ReportStatus.FAILED]: 'خطا',
};

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  [ReportCategory.RESERVATIONS]: 'مدیریت رزروها',
  [ReportCategory.FINANCE]: 'مالی',
  [ReportCategory.HUMAN_RESOURCES]: 'منابع انسانی',
  [ReportCategory.SUPPORT]: 'پشتیبانی',
  [ReportCategory.HEALTH]: 'بهداشت',
};

/** Each type has one category; the category is never stored. */
export const REPORT_TYPES: Record<
  ReportType,
  {
    label: string;
    title: string;
    description: string;
    category: ReportCategory;
  }
> = {
  [ReportType.RESERVATIONS]: {
    label: 'رزروها',
    title: 'گزارش رزروها',
    description:
      'رزروهایی که زمان آن‌ها در این بازه است، همراه با وضعیت پرداخت و جزئیات خدمت.',
    category: ReportCategory.RESERVATIONS,
  },
  [ReportType.REVENUE]: {
    label: 'درآمد',
    title: 'گزارش درآمد',
    description:
      'پرداخت‌های موفق و بازگشت‌خورده‌ای که تاریخ پرداخت آن‌ها در این بازه است.',
    category: ReportCategory.FINANCE,
  },
  [ReportType.VET_PERFORMANCE]: {
    label: 'عملکرد دامپزشکان',
    title: 'گزارش عملکرد دامپزشکان',
    description:
      'رزروها، درآمد و امتیاز هر دامپزشک برای نوبت‌ها و نظرهای این بازه.',
    category: ReportCategory.HUMAN_RESOURCES,
  },
  [ReportType.OWNER_SATISFACTION]: {
    label: 'رضایت کاربران',
    title: 'گزارش رضایت کاربران',
    description:
      'نظرها و امتیازهای تأییدشده‌ی دامپزشکان و کلینیک‌ها که در این بازه ثبت شده‌اند.',
    category: ReportCategory.SUPPORT,
  },
  [ReportType.VACCINATION]: {
    label: 'واکسیناسیون',
    title: 'گزارش واکسیناسیون',
    description: 'واکسن‌های پت‌ها که تاریخ آن‌ها در این بازه است.',
    category: ReportCategory.HEALTH,
  },
};
