export { getApps as GET } from "@/contexts/bc_apps/router";

// Status portów liczymy przy każdym żądaniu; bez tego Next mógłby wyrenderować trasę statycznie przy buildzie.
export const dynamic = "force-dynamic";
