import { describe, expect, it } from "vitest";
import type { BoardDto as Board, BoardTileDto } from "@/contexts/bc_board/schemas";
import { boardToHtml, exportFileName, orderBoard } from "@/src/features/board/boardExport";

const labels = {
  lang: "pl",
  title: "Tablica",
  exportedAt: "Wyeksportowano",
  next: "Dalej",
  outside: "Poza ramkami",
};
const at = new Date(2026, 10, 26, 9, 5);

function tile(id: string, extra: Partial<BoardTileDto> = {}): BoardTileDto {
  return { id, title: id, note: "", x: 0, y: 0, w: 280, h: 110, frame: null, ...extra };
}

const board: Board = {
  frames: [
    { id: "A", title: "Ramka A", x: 400, y: 0, w: 340, h: 300 },
    { id: "B", title: "Ramka B", x: 0, y: 0, w: 340, h: 300 },
    { id: "C", title: "Ramka C", x: 0, y: 500, w: 340, h: 200 },
  ],
  tiles: [
    tile("b2", { frame: "B", x: 30, y: 200 }),
    tile("loose", { x: 900, y: 0 }),
    tile("a1", { frame: "A", x: 430, y: 50 }),
    tile("b1", { frame: "B", x: 30, y: 50 }),
    tile("ghost", { frame: "missing", x: 900, y: 300 }),
  ],
  edges: [
    { id: "e1", source: "b1", target: "a1" },
    { id: "e2", source: "b1", target: "b2" },
  ],
};

describe("orderBoard", () => {
  it("orders frames row by row, tiles by y then x, and puts loose tiles last", () => {
    const sections = orderBoard(board, "Poza ramkami");
    expect(sections.map((section) => section.title)).toEqual([
      "Ramka B",
      "Ramka A",
      "Ramka C",
      "Poza ramkami",
    ]);
    expect(sections.map((section) => section.tiles.map((item) => `${item.n}:${item.id}`))).toEqual([
      ["1:b1", "2:b2"],
      ["3:a1"],
      [],
      ["4:loose", "5:ghost"],
    ]);
  });

  it("has no loose section when every tile is in a frame", () => {
    const framed = { ...board, tiles: board.tiles.filter((item) => item.frame === "B") };
    expect(orderBoard(framed, "Poza ramkami").map((section) => section.title)).not.toContain(
      "Poza ramkami"
    );
  });
});

describe("boardToHtml", () => {
  it("lists next tiles by number and skips the line without outgoing edges", () => {
    const html = boardToHtml(board, labels, at);
    expect(html).toContain("Dalej: 2. b2, 3. a1");
    expect(html.match(/Dalej:/g)).toHaveLength(1);
  });

  it("keeps a multi-line note verbatim", () => {
    const html = boardToHtml(
      { ...board, tiles: [tile("t", { note: "linia 1\nlinia 2" })], edges: [] },
      labels,
      at
    );
    expect(html).toContain("linia 1\nlinia 2");
  });

  it("escapes every board text", () => {
    const html = boardToHtml(
      {
        frames: [],
        tiles: [
          tile("t", {
            title: "<img src=x onerror=alert(1)>",
            note: `"a" & 'b'`,
            label: "<b>",
          }),
        ],
        edges: [],
      },
      labels,
      at
    );
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).toContain("&quot;a&quot; &amp; &#39;b&#39;");
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script");
  });

  it("writes the title and export time, and no diagram for an empty board", () => {
    const html = boardToHtml({ tiles: [], frames: [], edges: [] }, labels, at);
    expect(html).toContain("<title>Tablica</title>");
    expect(html).toContain("Wyeksportowano: 2026-11-26 09:05");
    expect(html).not.toContain("<svg");
  });

  it("draws tiles, arrows and the view box from the board geometry", () => {
    const html = boardToHtml(
      {
        frames: [],
        tiles: [
          tile("s", { x: 10, y: 20, w: 280, h: 110 }),
          tile("t", { x: 400, y: 20, w: 280, h: 110 }),
        ],
        edges: [{ id: "e", source: "s", target: "t" }],
      },
      labels,
      at
    );
    expect(html).toContain('<rect class="tile" x="10" y="20" width="280" height="110"');
    expect(html).toContain('x1="290" y1="75" x2="400" y2="75"');
    expect(html).toContain('viewBox="-30 -20 750 190"');
  });

  it("cuts a long title in the diagram only and puts the label in the descriptions", () => {
    const long = "Bardzo długi tytuł kafelka, który nie zmieści się w jednej linii";
    const html = boardToHtml(
      { frames: [], tiles: [tile("t", { title: long, label: "Switch" })], edges: [] },
      labels,
      at
    );
    const svg = html.slice(html.indexOf("<svg"), html.indexOf("</svg>"));
    expect(svg).toContain("…");
    expect(svg).not.toContain(long);
    expect(svg).not.toContain("Switch");
    expect(html).toContain(`<p class="label">Switch</p>\n<h3>1. ${long}</h3>`);
  });
});

describe("exportFileName", () => {
  const date = new Date(2026, 10, 26, 23, 30);
  it("builds the name from the board title and the local date", () => {
    expect(exportFileName("Plan n8n / v2", date, "tablica")).toBe("plan-n8n-v2-2026-11-26.html");
  });
  it("keeps Polish letters", () => {
    expect(exportFileName("Zażółć", date, "tablica")).toBe("zażółć-2026-11-26.html");
  });
  it("falls back to the prefix when the title has no letters or digits", () => {
    expect(exportFileName("///", date, "tablica")).toBe("tablica-2026-11-26.html");
  });
});
