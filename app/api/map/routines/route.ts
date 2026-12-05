export { getMapRoutines as GET } from "@/contexts/bc_map/router";

// Dane zależą od logów sesji i vaulta; trasa nigdy nie jest statyczna.
export const dynamic = "force-dynamic";
