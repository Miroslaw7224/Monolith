import { readList } from "@/lib/nexus/yaml-store";
import { optStr, str } from "@/lib/nexus/record-helpers";
import type { YamlRecord } from "@/lib/nexus/yaml-lists";
import type { AppEntry } from "./models";

const FILE = "Apps/apps.yaml";
const KEY = "apps";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

function validUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return LOCAL_HOSTS.has(u.hostname) ? raw : null;
  } catch {
    return null;
  }
}

function toPort(value: unknown): number | null {
  const n = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 65535 ? n : null;
}

function toEntry(record: YamlRecord): AppEntry | null {
  const id = str(record.id).trim();
  const name = str(record.name).trim();
  const url = validUrl(str(record.url).trim());
  const port = toPort(record.port);
  if (id === "" || name === "" || url === null || port === null) return null;
  const icon = str(record.icon).trim() || Array.from(name)[0];
  return {
    id,
    name,
    url,
    port,
    icon,
    created: optStr(record.created),
    start: optStr(record.start),
    dir: optStr(record.dir),
  };
}

/** Lista aplikacji z vaulta (tylko odczyt); wpisy z błędem pomijane z licznikiem. */
export function readApps(): { apps: AppEntry[]; skipped: number } {
  const apps: AppEntry[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const record of readList(FILE, KEY)) {
    const entry = toEntry(record);
    if (entry === null || seen.has(entry.id)) {
      skipped += 1;
      continue;
    }
    seen.add(entry.id);
    apps.push(entry);
  }
  return { apps, skipped };
}
