// The World Today — Friday 27 November 2026
// A Node 22 program (standard library only, no network) that draws a
// 1024x1024 PNG newspaper front page summing up the day's world news
// and writes it to $MAKEFUN_OUTPUT_DIR/entry.png (default /output).
// Run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette
const PAPER = [247, 243, 232];
const INK = [17, 17, 17];
const RED = [176, 42, 32];
const BLUE = [31, 78, 121];
const DARKBLUE = [22, 50, 79];
const GOLD = [201, 162, 39];
const GREEN = [46, 107, 52];
const GREY = [90, 88, 80];
const LIGHTGREY = [210, 205, 190];
const SKY = [158, 198, 226];
const SEA = [38, 92, 138];
const SAND = [232, 214, 170];
const CLOUD = [235, 238, 242];

// ---------------------------------------------------------------- canvas
const img = new Uint8Array(W * H * 3);
for (let i = 0; i < W * H; i++) {
  img[i * 3] = PAPER[0];
  img[i * 3 + 1] = PAPER[1];
  img[i * 3 + 2] = PAPER[2];
}

function px(x: number, y: number, c: number[]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: number[]): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const o = (yy * W + xx) * 3;
      img[o] = c[0];
      img[o + 1] = c[1];
      img[o + 2] = c[2];
    }
  }
}

function hline(x: number, y: number, w: number, c: number[]): void {
  rect(x, y, w, 1, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: number[]): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    px(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function circle(cx: number, cy: number, r: number, c: number[]): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r) px(cx + x, cy + y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, c: number[]): void {
  for (let a = 0; a < 360; a += 1) {
    const t = (a * Math.PI) / 180;
    px(Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const a = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d;
      const b = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      const g = 1 - a - b;
      if (a >= 0 && b >= 0 && g >= 0) px(x, y, c);
    }
  }
}

// ---------------------------------------------------------------- 5x7 font
// Each glyph: 7 rows of 5 bits, '1' = on.
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  a: ["00000", "00000", "01110", "00001", "01111", "10001", "01111"],
  b: ["10000", "10000", "11110", "10001", "10001", "10001", "11110"],
  c: ["00000", "00000", "01110", "10000", "10000", "10001", "01110"],
  d: ["00001", "00001", "01111", "10001", "10001", "10001", "01111"],
  e: ["00000", "00000", "01110", "10001", "11111", "10000", "01110"],
  f: ["00110", "01001", "01000", "11110", "01000", "01000", "01000"],
  g: ["00000", "01111", "10001", "10001", "01111", "00001", "01110"],
  h: ["10000", "10000", "11110", "10001", "10001", "10001", "10001"],
  i: ["00100", "00000", "01100", "00100", "00100", "00100", "01110"],
  j: ["00010", "00000", "00110", "00010", "00010", "10010", "01100"],
  k: ["10000", "10000", "10010", "10100", "11000", "10100", "10010"],
  l: ["01100", "00100", "00100", "00100", "00100", "00100", "01110"],
  m: ["00000", "00000", "11010", "10101", "10101", "10101", "10101"],
  n: ["00000", "00000", "11110", "10001", "10001", "10001", "10001"],
  o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
  p: ["00000", "11110", "10001", "10001", "11110", "10000", "10000"],
  q: ["00000", "00000", "01111", "10001", "10001", "01111", "00001"],
  r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
  t: ["01000", "01000", "11100", "01000", "01000", "01000", "00110"],
  u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
  v: ["00000", "00000", "10001", "10001", "10001", "01010", "00100"],
  w: ["00000", "00000", "10001", "10101", "10101", "10101", "01010"],
  x: ["00000", "00000", "10001", "01010", "00100", "01010", "10001"],
  y: ["00000", "00000", "10001", "10001", "01111", "00001", "01110"],
  z: ["00000", "00000", "11111", "00010", "00100", "01000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "*": ["00100", "10101", "01110", "00100", "00000", "00000", "00000"],
  "#": ["01010", "01010", "11111", "01010", "11111", "01010", "01010"],
  _: ["00000", "00000", "00000", "00000", "00000", "00000", "11111"],
  ">": ["10000", "01000", "00100", "00010", "00100", "01000", "10000"],
  "<": ["00001", "00010", "00100", "01000", "00100", "00010", "00001"],
  "@": ["01110", "10001", "10111", "10101", "10110", "10000", "01110"],
};

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: number[], bold = false): void {
  let cx = x;
  for (const ch of s) {
    const g = FONT[ch] || FONT["?"];
    for (let r = 0; r < 7; r++) {
      const row = g[r];
      for (let cc = 0; cc < 5; cc++) {
        if (row[cc] === "1") {
          rect(cx + cc * scale, y + r * scale, scale, scale, c);
          if (bold) rect(cx + cc * scale + 1, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentered(s: string, cx: number, y: number, scale: number, c: number[], bold = false): void {
  drawText(s, cx - Math.floor(textWidth(s, scale) / 2), y, scale, c, bold);
}

function wrapText(s: string, maxW: number, scale: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur === "" ? w : cur + " " + w;
    if (textWidth(test, scale) <= maxW) {
      cur = test;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function drawPara(lines: string[], x: number, y: number, scale: number, c: number[], bold = false, maxLines = 99): void {
  const n = Math.min(lines.length, maxLines);
  for (let i = 0; i < n; i++) {
    drawText(lines[i], x, y + i * (7 * scale + 2), scale, c, bold);
  }
}

function lineHeight(scale: number): number {
  return 7 * scale + 2;
}

// ---------------------------------------------------------------- stories
// All stories happened or were first reported on Friday 27 November 2026.
// Sources checked: 10things.news daily briefing, oneturn.news day page,
// Morningstar/Dow Jones 01:15 ET roundup, fxfibo market roundup, micro.mu
// World Digest, livingruntime EventGraph daily brief, behindtheblack
// spaceflight notes, allsportdaily UCL recap, kbvnplus football coverage.

interface Story {
  head: string;
  body: string;
}

const GRID: Story[] = [
  { head: "US TARIFFS HIT 14 PARTNERS", body: "Washington plans new duties on 14 trading partners, citing overcapacity; rates could reach 40% on China. Partners rejected the case." },
  { head: "TRUMP TO PUTIN: END THE WAR", body: "Trump said he urged Putin to halt military aggression across Europe, calling the Ukraine war 'a total bloodbath'." },
  { head: "N. KOREA HALTS ARMS FOR RUSSIA", body: "North Korea has suspended defence aid to Russia, Ukraine's intelligence said, giving no reason for the halt." },
  { head: "UK MIGRATION LOWEST SINCE 1997", body: "Net migration fell to 77,000 in the year to June, down from a record 944,000 in 2023, official figures showed." },
  { head: "CHINA FACTORY PROFITS JUMP 20%", body: "China's industrial profits rose 20.1% in October, a five-month high, powered by strong demand for tech goods." },
  { head: "TOKYO PRICES POINT TO BOJ HIKE", body: "Tokyo core inflation rose to 2.9% in November, the highest since July 2025, strengthening the case for a rate rise." },
  { head: "SEOUL LIFTS RATES TO 3.25%", body: "South Korea's central bank raised its benchmark rate to 3.25%, the highest in two years, and upgraded growth." },
  { head: "CONGO EBOLA TOPS 12,000 CASES", body: "Confirmed Ebola cases in DR Congo passed 12,000, with 5,904 deaths, as fighting disrupts aid, officials said." },
  { head: "WORLD SHIPPING SET FOR ZERO GROWTH", body: "Global maritime trade will record zero growth in 2026, UN trade agency UNCTAD forecast, as disruptions grow." },
  { head: "HAMAS WEIGHS ISRAEL STRIKES REPLY", body: "Hamas weighed its response as Israeli strikes escalated; Israel said it hit Hamas figures in Gaza." },
  { head: "MYANMAR REJECTS GENOCIDE RULING", body: "Myanmar said it will not fully comply with the World Court's genocide ruling over the Rohingya." },
  { head: "BANGLADESH WAGE PROTESTS TURN VIOLENT", body: "Garment workers clashed with police in Dhaka after rejecting a 36% minimum-wage rise as too little." },
  { head: "LULA NAMES TRABUCO FINANCE CHIEF", body: "Brazil's Lula picked Bradesco chairman Luiz Carlos Trabuco as finance minister; the Bovespa jumped 6.07%." },
  { head: "ARGENTINA BANS MONEY PRINTING", body: "Argentina's Congress barred the central bank from printing money to fund the government in a charter overhaul." },
  { head: "NORSE AIRLINE GROUNDS ALL FLIGHTS", body: "Norse Atlantic suspended all flights and warned it may file for bankruptcy without urgent funding." },
  { head: "HOUTHIS HIT SAUDI REFINERY", body: "A Houthi strike hit the Jizan oil refinery, killing one worker; a Saudi-led coalition hit a missile site." },
  { head: "BANGKOK OIL DEPOT BLAST HURTS NINE", body: "An explosion at a Bangkok oil depot injured at least nine people and sent flames into the sky." },
  { head: "INDONESIA MINE FLOOD KILLS 13", body: "At least 13 people died after an unauthorised gold mine flooded in Indonesia, officials said." },
  { head: "ROCKET LAB LOFTS RADAR SATELLITE", body: "Rocket Lab launched its 14th mission for Japan's Synspective from New Zealand, lifting a radar satellite." },
  { head: "CHINA LAUNCHES SECRET PAYLOAD", body: "China put a classified payload into orbit on a Long March 2D rocket launched from Xichang." },
  { head: "HARVARD CHIP MAKES UV LIGHT", body: "A Harvard-led team built a chip that turns red light into 4.2 milliwatts of ultraviolet at 390 nanometres." },
  { head: "TSMC OPENS 1.4NM TO DESIGNERS", body: "TSMC told customers they can start designing chips on its forthcoming 1.4-nanometre process." },
  { head: "AMAZON BUYS DECART FOR $7.5BN", body: "Amazon agreed to spend $7.5 billion on Decart, the AI video startup, in its latest AI bet." },
  { head: "NVIDIA HALTS SERVER SHIPMENTS", body: "Nvidia told partners to stop shipping servers to Malaysia, Singapore, Thailand and Indonesia after US curbs." },
  { head: "HIV SHOT REACHES AFRICA", body: "A cheaper twice-yearly HIV prevention injection, lenacapavir, has reached Africa, health officials said." },
  { head: "EARTH PASSES 2C FOR SEVEN DAYS", body: "Global temperatures ran more than 2C above pre-industrial levels for seven days in a row, a first." },
  { head: "GUINEA-BISSAU POLL DELAYED TO 2028", body: "Guinea-Bissau's military government postponed presidential and legislative elections to November 2028." },
  { head: "NZ COALITION LOSES MAJORITY", body: "New Zealand PM Luxon's coalition fell one seat short of a majority in final results of this month's vote." },
  { head: "EU DELAYS UKRAINE LOAN AND BUDGET", body: "EU leaders ended a special summit early with no deal on a 45bn euro Ukraine loan or the long-term budget." },
  { head: "ZELENSKY WARNS OF BIG AIR ATTACK", body: "Zelensky warned Russia is preparing a major air attack within days, citing intelligence, and urged air defences." },
];

// ---------------------------------------------------------------- masthead
drawTextCentered("THE WORLD TODAY", 512, 14, 5, INK, true);
rect(24, 58, 976, 2, INK);
drawText("ONE DAY - ONE WORLD", 24, 68, 1, GREY);
drawTextCentered("FRIDAY 27 NOVEMBER 2026", 512, 66, 2, RED, true);
drawText("35 STORIES", 1024 - 24 - textWidth("35 STORIES", 1), 68, 1, GREY);
rect(24, 92, 976, 2, INK);

// ---------------------------------------------------------------- lead: Gulf
const LX = 24;
const LY = 100;
const LW = 976;
const LH = 180;
// illustration panel: sea, tanker, drone, mine
rect(LX, LY, 380, LH, SKY);
circle(330, LY + 34, 22, [245, 190, 80]); // sun
circle(330, LY + 34, 18, [250, 205, 110]);
for (let i = 0; i < 3; i++) {
  circle(60 + i * 26, LY + 26 + (i % 2) * 8, 14, CLOUD);
  circle(78 + i * 26, LY + 30 + (i % 2) * 8, 16, CLOUD);
}
rect(LX, LY + 118, 380, LH - 118, SEA);
for (let wx = 0; wx < 380; wx += 26) {
  line(LX + wx, LY + 132, LX + wx + 14, LY + 132, [120, 180, 215]);
  line(LX + wx + 8, LY + 168, LX + wx + 22, LY + 168, [120, 180, 215]);
}
// tanker
rect(LX + 40, LY + 138, 250, 26, [30, 30, 34]);
rect(LX + 40, LY + 158, 250, 8, [150, 40, 30]);
rect(LX + 56, LY + 112, 40, 26, RED);
rect(LX + 104, LY + 112, 40, 26, GOLD);
rect(LX + 152, LY + 112, 40, 26, GREEN);
rect(LX + 200, LY + 112, 40, 26, BLUE);
rect(LX + 252, LY + 104, 22, 34, [240, 240, 235]);
rect(LX + 256, LY + 96, 14, 8, INK);
// smoke from tanker
circle(LX + 258, LY + 84, 8, [120, 120, 118]);
circle(LX + 250, LY + 70, 10, [140, 140, 138]);
circle(LX + 240, LY + 54, 12, [160, 160, 158]);
// drone above
rect(LX + 150, LY + 40, 26, 8, INK);
rect(LX + 146, LY + 36, 34, 3, INK);
rect(LX + 146, LY + 47, 34, 3, INK);
line(LX + 163, LY + 48, LX + 163, LY + 62, INK);
// naval mine in the water
circle(LX + 330, LY + 164, 9, INK);
for (let a = 0; a < 8; a++) {
  const t = (a * Math.PI) / 4;
  line(LX + 330 + Math.round(8 * Math.cos(t)), LY + 164 + Math.round(8 * Math.sin(t)),
    LX + 330 + Math.round(14 * Math.cos(t)), LY + 164 + Math.round(14 * Math.sin(t)), INK);
}
// lead text
const TX = LX + 396;
drawText("THE GULF - LEAD STORY", TX, LY + 2, 1, RED, true);
const leadHead = wrapText("MINES HIT TANKERS OFF HORMUZ", 560, 3);
drawPara(leadHead, TX, LY + 16, 3, INK, true, 2);
drawText("Gulf shipping fears spread as two ships burn", TX, LY + 16 + leadHead.length * lineHeight(3) + 6, 1, GREY, true);
const leadBody = wrapText(
  "Two oil tankers struck naval mines in the Strait of Hormuz and caught fire near Oman's Khasab port, Iran's Revolutionary Guard said, as fears for Gulf shipping spread.",
  560, 1);
drawPara(leadBody, TX, LY + 16 + leadHead.length * lineHeight(3) + 22, 1, INK, false, 3);
const subY = LY + 16 + leadHead.length * lineHeight(3) + 22 + 3 * lineHeight(1) + 10;
drawText("ALSO IN THE GULF:", TX, subY, 1, RED, true);
const subHead = wrapText("DRONE STRIKE IN KUWAIT KILLS TWO ITALIANS", 560, 2);
drawPara(subHead, TX, subY + 11, 2, INK, true, 2);
const subBody = wrapText(
  "Kuwait and Italy blamed Iran for the attack on a military site; Tehran denied it.",
  560, 1);
drawPara(subBody, TX, subY + 11 + subHead.length * lineHeight(2) + 4, 1, INK, false, 2);
rect(LX, LY + LH + 8, LW, 1, LIGHTGREY);

// ---------------------------------------------------------------- hero row
interface Hero {
  kicker: string;
  head: string;
  body: string;
  draw: (x: number, y: number, w: number, h: number) => void;
}

function drawEcb(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [214, 228, 240]);
  // bank building
  rect(x + 40, y + 34, w - 80, h - 34, [240, 238, 230]);
  tri(x + 30, y + 36, x + w / 2, y + 6, x + w - 30, y + 36, DARKBLUE);
  for (let i = 0; i < 5; i++) {
    rect(x + 52 + i * 44, y + 48, 14, h - 62, DARKBLUE);
  }
  rect(x + 40, y + h - 16, w - 80, 6, DARKBLUE);
  // euro coin
  circle(x + w - 52, y + 30, 24, GOLD);
  ring(x + w - 52, y + 30, 24, [140, 110, 20]);
  ring(x + w - 52, y + 30, 19, [140, 110, 20]);
  drawText("E", x + w - 60, y + 18, 2, [120, 90, 10], true);
  line(x + w - 66, y + 26, x + w - 38, y + 26, [120, 90, 10]);
  line(x + w - 66, y + 34, x + w - 38, y + 34, [120, 90, 10]);
}

function drawStorm(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [58, 66, 84]);
  // clouds
  circle(x + 70, y + 26, 26, [40, 44, 58]);
  circle(x + 110, y + 18, 30, [40, 44, 58]);
  circle(x + 150, y + 28, 24, [40, 44, 58]);
  circle(x + 230, y + 22, 28, [40, 44, 58]);
  circle(x + 270, y + 30, 22, [40, 44, 58]);
  // lightning
  tri(x + 150, y + 40, x + 132, y + 78, x + 152, y + 78, [255, 220, 60]);
  tri(x + 148, y + 72, x + 164, y + 72, x + 138, y + h - 8, [255, 220, 60]);
  // rain
  for (let i = 0; i < 14; i++) {
    const rx = x + 12 + i * 22;
    line(rx, y + 52 + (i % 3) * 6, rx - 6, y + 72 + (i % 3) * 6, [150, 180, 210]);
  }
  // house, lit windows against the dark storm
  rect(x + 210, y + h - 42, 64, 42, [208, 202, 186]);
  tri(x + 204, y + h - 40, x + 242, y + h - 66, x + 280, y + h - 40, [58, 62, 78]);
  rect(x + 232, y + h - 22, 18, 22, [40, 42, 54]);
  rect(x + 218, y + h - 36, 12, 10, [255, 210, 90]);
  rect(x + 256, y + h - 36, 12, 10, [255, 210, 90]);
  // leaning power pole
  line(x + 40, y + h - 4, x + 52, y + h - 62, [20, 22, 28]);
  line(x + 30, y + h - 50, x + 72, y + h - 58, [20, 22, 28]);
}

function drawMarkets(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, h, [232, 240, 228]);
  // rising bars
  const bars = [18, 26, 22, 38, 34, 50, 46, 62, 58, 74];
  for (let i = 0; i < bars.length; i++) {
    const bh = bars[i];
    rect(x + 22 + i * 26, y + h - 14 - bh, 16, bh, i >= 7 ? GREEN : BLUE);
  }
  // arrow
  line(x + 22, y + h - 20 - 18, x + 260, y + 18, RED);
  tri(x + 260, y + 18, x + 238, y + 16, x + 256, y + 36, RED);
  // gold coin
  circle(x + 52, y + 30, 20, GOLD);
  ring(x + 52, y + 30, 20, [140, 110, 20]);
  ring(x + 52, y + 30, 15, [140, 110, 20]);
  drawText("$", x + 46, y + 21, 2, [120, 90, 10], true);
}

const HEROES: Hero[] = [
  {
    kicker: "EUROPE - NEW ECB CHIEF",
    head: "EU PICKS DE COS TO LEAD THE ECB",
    body: "European leaders chose Spain's Pablo Hernandez de Cos to succeed Christine Lagarde on 7 February.",
    draw: drawEcb,
  },
  {
    kicker: "AMERICA - THANKSGIVING STORMS",
    head: "STORMS DARKEN THANKSGIVING",
    body: "Storms on both US coasts cut power to over 800,000 customers and cancelled Thanksgiving flights.",
    draw: drawStorm,
  },
  {
    kicker: "MARKETS - GOLD AND TECH RALLY",
    head: "GOLD TOPS $3,600; NASDAQ REBOUNDS",
    body: "Gold jumped above $3,600 an ounce and Nasdaq 100 futures rose 2.5% as AI sentiment steadied.",
    draw: drawMarkets,
  },
];

const HY = 292;
const HH = 158;
const HW = 318;
const HX = [24, 353, 682];
for (let i = 0; i < 3; i++) {
  const hx = HX[i];
  const hero = HEROES[i];
  hero.draw(hx, HY, HW, 84);
  drawText(hero.kicker, hx, HY + 92, 1, RED, true);
  const hh = wrapText(hero.head, HW, 2);
  drawPara(hh, hx, HY + 104, 2, INK, true, 2);
  const hb = wrapText(hero.body, HW, 1);
  drawPara(hb, hx, HY + 104 + hh.length * lineHeight(2) + 3, 1, INK, false, 2);
  rect(hx, HY + HH - 6, HW, 1, LIGHTGREY);
}

// ---------------------------------------------------------------- story grid
const GX = [24, 353, 682];
const GW = 318;
const GY = 458;
const BLOCK = 53;
for (let col = 0; col < 3; col++) {
  for (let row = 0; row < 10; row++) {
    const s = GRID[col * 10 + row];
    const by = GY + row * BLOCK;
    const hl = wrapText(s.head, GW, 2);
    drawPara(hl, GX[col], by, 2, INK, true, 2);
    const bl = wrapText(s.body, GW, 1);
    drawPara(bl, GX[col], by + hl.length * lineHeight(2) + 2, 1, [40, 40, 38], false, 2);
  }
}

// ---------------------------------------------------------------- footer
rect(24, 994, 976, 1, INK);
drawTextCentered("THE WORLD TODAY - FRIDAY 27 NOVEMBER 2026 - 35 STORIES FROM EVERY REGION", 512, 1002, 1, GREY);

// ---------------------------------------------------------------- PNG encode
function crc32(buf: Buffer): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t?: Int32Array }).t = table;
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 3)] = 0;
  raw.set(img.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
}
const idat = zlib.deflateSync(raw, { level: 9 });

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type RGB
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", idat),
  chunk("IEND", Buffer.alloc(0)),
]);

const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log("wrote " + path.join(outDir, "entry.png") + " (" + png.length + " bytes)");
