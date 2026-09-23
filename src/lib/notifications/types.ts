export type NotificationCategory =
  | "appointment_created"
  | "appointment_canceled"
  | "appointment_rescheduled"
  | "appointment_reminder"
  | "ai_insight"
  | "system"
  | "plan_created"
  | "plan_payment_approved"
  | "plan_payment_due"
  | "plan_cancellation_requested";

export type RecipientType = "manager" | "client" | "all";

export interface AppNotification {
  readonly id: string;
  readonly recipientType: RecipientType;
  readonly recipientId: string;
  readonly title: string;
  readonly body: string;
  readonly category: NotificationCategory;
  readonly data: Record<string, unknown>;
  readonly read: boolean;
  readonly createdAt: string;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  recipientType: RecipientType;
  recipientId: string;
  userAgent?: string;
}

export interface NotificationPreferences {
  soundEnabled: boolean;
  pushEnabled: boolean;
  notifyAppointments: boolean;
  notifyAiInsights: boolean;
  notifyCancellations: boolean;
}

export const DEFAULT_PREFERENCES: NotificationPreferences = {
  soundEnabled: true,
  pushEnabled: false,
  notifyAppointments: true,
  notifyAiInsights: true,
  notifyCancellations: true,
};
