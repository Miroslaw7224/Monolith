export type ReminderEvery = { n: number; unit: "d" | "w" | "m" };

/** Przypomnienie cykliczne z `Reminders/reminders.yaml`; `next` to data lokalna RRRR-MM-DD. */
export type Reminder = {
  id: string;
  name: string;
  every: ReminderEvery;
  next: string;
  hint?: string;
};

export type DueReminder = Reminder & { daysOverdue: number };
