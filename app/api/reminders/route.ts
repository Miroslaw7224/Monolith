export { getReminders as GET } from "@/contexts/bc_reminders/router";

// Termin liczymy przy każdym żądaniu (dzisiejsza data); bez tego Next mógłby wyrenderować trasę statycznie.
export const dynamic = "force-dynamic";
