import type { BoardDto as Board, BoardTileDto } from "@/contexts/bc_board/schemas";

/** Teksty pliku; `boardToHtml` nie woła i18n, więc testy podają je wprost. */
export type BoardExportLabels = {
  lang: string;
  title: string;
  exportedAt: string;
  next: string;
  outside: string;
};

export type ExportTile = BoardTileDto & { n: number };
export type ExportSection = { id: string; title: string; tiles: ExportTile[] };

const MARGIN = 40;
const CHAR_WIDTH = 7;

function byPosition(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return a.y - b.y || a.x - b.x;
}

/** Kolejność czytania: ramki rząd po rzędzie, kafelki w ramce po y, potem x; luźne na końcu. Numeracja 1..N. */
export function orderBoard(board: Board, outside: string): ExportSection[] {
  const frames = [...board.frames].sort(byPosition);
  const frameIds = new Set(frames.map((frame) => frame.id));
  const groups = [
    ...frames.map((frame) => ({
      id: frame.id,
      title: frame.title,
      tiles: board.tiles.filter((tile) => tile.frame === frame.id),
    })),
    {
      id: "",
      title: outside,
      tiles: board.tiles.filter((tile) => !tile.frame || !frameIds.has(tile.frame)),
    },
  ].filter((group) => group.id !== "" || group.tiles.length > 0);

  let n = 0;
  return groups.map((group) => ({
    ...group,
    tiles: [...group.tiles].sort(byPosition).map((tile) => ({ ...tile, n: ++n })),
  }));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function fit(text: string, width: number): string {
  const max = Math.max(4, Math.floor((width - 16) / CHAR_WIDTH));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function diagram(board: Board, numbers: Map<string, number>): string {
  const boxes = [...board.frames, ...board.tiles];
  if (boxes.length === 0) return "";
  const minX = Math.min(...boxes.map((box) => box.x)) - MARGIN;
  const minY = Math.min(...boxes.map((box) => box.y)) - MARGIN;
  const maxX = Math.max(...boxes.map((box) => box.x + box.w)) + MARGIN;
  const maxY = Math.max(...boxes.map((box) => box.y + box.h)) + MARGIN;
  const tiles = new Map(board.tiles.map((tile) => [tile.id, tile]));

  const frames = board.frames.map(
    (frame) =>
      `<rect class="frame" x="${frame.x}" y="${frame.y}" width="${frame.w}" height="${frame.h}" rx="8"/>` +
      `<text class="frame-title" x="${frame.x + 12}" y="${frame.y + 22}">${escapeHtml(fit(frame.title, frame.w))}</text>`
  );
  const tileShapes = board.tiles.map(
    (tile) =>
      `<rect class="tile" x="${tile.x}" y="${tile.y}" width="${tile.w}" height="${tile.h}" rx="6"/>` +
      `<text class="tile-title" x="${tile.x + 8}" y="${tile.y + tile.h / 2 + 4}">${escapeHtml(
        fit(`${numbers.get(tile.id)}. ${tile.title}`, tile.w)
      )}</text>`
  );
  const arrows = board.edges.flatMap((edge) => {
    const source = tiles.get(edge.source);
    const target = tiles.get(edge.target);
    if (!source || !target) return [];
    return [
      `<line class="edge" x1="${source.x + source.w}" y1="${source.y + source.h / 2}" x2="${target.x}" y2="${target.y + target.h / 2}" marker-end="url(#arrow)"/>`,
    ];
  });

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}">`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>`,
    ...frames,
    ...arrows,
    ...tileShapes,
    `</svg>`,
  ].join("\n");
}

const STYLE = `
body { font-family: system-ui, sans-serif; color: #1d2330; background: #fff; margin: 32px; line-height: 1.5; }
h1 { margin: 0 0 4px; }
.meta { color: #6b7280; margin: 0 0 24px; }
.diagram { border: 1px solid #e5e7eb; border-radius: 8px; padding: 8px; margin-bottom: 32px; }
.diagram svg { width: 100%; height: auto; display: block; }
.frame { fill: #f5f7fb; stroke: #c7cede; }
.frame-title { font: 700 14px system-ui, sans-serif; fill: #4b5563; }
.tile { fill: #fff; stroke: #8b95a7; }
.tile-title { font: 600 12px system-ui, sans-serif; fill: #1d2330; }
.edge { stroke: #6b7280; stroke-width: 1.5; }
marker path { fill: #6b7280; }
h2 { border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; margin-top: 32px; }
.tile-item { margin: 0 0 20px; break-inside: avoid; }
.label { font: 10px ui-monospace, monospace; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; margin: 0; }
h3 { margin: 0 0 4px; font-size: 16px; break-after: avoid; }
.note { white-space: pre-wrap; margin: 0 0 4px; }
.next { color: #4b5563; font-size: 14px; margin: 0; }
@media print { body { margin: 0; } .diagram { break-after: page; border: none; } }
`;

/** Samodzielny dokument HTML: schemat tablicy i pełne opisy kafelków. Bez skryptów i zasobów zewnętrznych. */
export function boardToHtml(board: Board, labels: BoardExportLabels, exportedAt: Date): string {
  const sections = orderBoard(board, labels.outside);
  const ordered = new Map(sections.flatMap((section) => section.tiles.map((t) => [t.id, t])));
  const numbers = new Map([...ordered].map(([id, tile]) => [id, tile.n]));
  const svg = diagram(board, numbers);

  const body = sections.map((section) => {
    const items = section.tiles.map((tile) => {
      const next = board.edges
        .filter((edge) => edge.source === tile.id)
        .flatMap((edge) => ordered.get(edge.target) ?? [])
        .sort((a, b) => a.n - b.n);
      const lines = [
        tile.label ? `<p class="label">${escapeHtml(tile.label)}</p>` : "",
        `<h3>${tile.n}. ${escapeHtml(tile.title)}</h3>`,
        tile.note ? `<p class="note">${escapeHtml(tile.note)}</p>` : "",
        next.length
          ? `<p class="next">${escapeHtml(labels.next)}: ${next
              .map((target) => `${target.n}. ${escapeHtml(target.title)}`)
              .join(", ")}</p>`
          : "",
      ].filter(Boolean);
      return `<div class="tile-item">\n${lines.join("\n")}\n</div>`;
    });
    return [`<h2>${escapeHtml(section.title)}</h2>`, ...items].join("\n");
  });

  const time = `${localDate(exportedAt)} ${pad(exportedAt.getHours())}:${pad(exportedAt.getMinutes())}`;
  return [
    "<!doctype html>",
    `<html lang="${escapeHtml(labels.lang)}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(labels.title)}</title>`,
    `<style>${STYLE}</style>`,
    "</head>",
    "<body>",
    `<h1>${escapeHtml(labels.title)}</h1>`,
    `<p class="meta">${escapeHtml(labels.exportedAt)}: ${time}</p>`,
    svg ? `<div class="diagram">\n${svg}\n</div>` : "",
    ...body,
    "</body>",
    "</html>",
    "",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/** Nazwa pliku z tytułu tablicy (litery i cyfry, reszta to `-`); tytuł bez liter i cyfr daje `fallback`. */
export function exportFileName(title: string, date: Date, fallback: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return `${slug || fallback}-${localDate(date)}.html`;
}

/** Pobranie pliku w przeglądarce: Blob + tymczasowy link `download`. */
export function downloadBoardHtml(html: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
