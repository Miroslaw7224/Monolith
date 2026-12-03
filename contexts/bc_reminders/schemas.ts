import { z } from "zod";

export type ReminderDTO = {
  id: string;
  name: string;
  hint?: string;
  next: string;
  daysOverdue: number;
};
export type RemindersResponseDTO = { reminders: ReminderDTO[] };

export const reminderIdSchema = z.string().trim().min(1);

export const toReminderDTO = (r: ReminderDTO): ReminderDTO => ({
  id: r.id,
  name: r.name,
  ...(r.hint === undefined ? {} : { hint: r.hint }),
  next: r.next,
  daysOverdue: r.daysOverdue,
});

export const toRemindersResponseDTO = (list: ReminderDTO[]): RemindersResponseDTO => ({
  reminders: list.map(toReminderDTO),
});
