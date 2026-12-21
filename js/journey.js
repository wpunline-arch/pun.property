const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const stepEl = document.getElementById("step");
const titleEl = document.getElementById("title");
const descEl = document.getElementById("desc");
const frameEl = document.getElementById("frame");
const progressEl = document.getElementById("progress");

const FRAMES = 120;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const beats = [
  { until: 0.18, step: "01 / เข้าพื้นที่", title: "รถเข้า<br><em>ตำแหน่ง</em>", desc: "เลื่อนลง แล้วรถยกจะวิ่งเข้าฉากตามระยะที่เลื่อน" },
  { until: 0.36, step: "02 / ล็อกตู้", title: "ล็อก<br><em>ตู้สินค้า</em>", desc: "คานลดลงจนตัวจับล็อกตู้ ภาพเปลี่ยนตามตำแหน่งที่เลื่อน" },
  { until: 0.58, step: "03 / ยกขึ้น", title: "ยกตู้<br><em>ขึ้นจากพื้น</em>", desc: "ยิ่งเลื่อน ตู้ยิ่งสูงขึ้น เลื่อนย้อนขึ้นแล้วท่ายกย้อนกลับ" },
  { until: 0.9, step: "04 / วางซ้อน", title: "วางลง<br><em>บนกอง</em>", desc: "คานยืดออกแล้วย่อตัววางตู้ลงบนกองที่รออยู่" },
  { until: 1.01, step: "05 / ส่งมอบ", title: "ปล่อยตู้<br><em>แล้วถอย</em>", desc: "ตัวจับคลาย ตู้ค้างบนกอง ฉากจบเมื่อเลื่อนสุดช่วง" }
];

let target = reduceMotion ? 1 : 0;
let current = target;
let width = 0;
let height = 0;
let lastBeat = -1;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smooth(t) { return t * t * (3 - 2 * t); }
function span(t, a, b) { return smooth(clamp((t - a) / (b - a), 0, 1)); }

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function readScroll() {
  if (reduceMotion) {
    target = 1;
    return;
  }
  const section = document.querySelector(".journey");
  const total = section.offsetHeight - window.innerHeight;
  const top = section.getBoundingClientRect().top;
  target = total > 0 ? clamp(-top / total, 0, 1) : 0;
}

function layout() {
  const scale = Math.min(width / 1180, height / 760);
  const ground = height * 0.78;
  const boxW = 108 * scale;
  const boxH = 124 * scale;
  return {
    scale,
    ground,
    boxW,
    boxH,
    restX: width * 0.22,
    pickupX: width * 0.46,
    stackX: width * 0.68
  };
}

function pose(t) {
  const L = layout();
  const drive = span(t, 0, 0.16);
  const lock = span(t, 0.18, 0.36);
  const lift = span(t, 0.36, 0.58);
  const carry = span(t, 0.58, 0.76);
  const place = span(t, 0.76, 0.9);
  const release = span(t, 0.9, 1);

  const truckX = lerp(L.restX - 80 * L.scale, L.restX, drive);
  const pivot = { x: truckX + 118 * L.scale, y: L.ground - 108 * L.scale };
  const hang = 26 * L.scale;

  const pickupTip = { x: L.pickupX + L.boxW / 2, y: L.ground - L.boxH - hang };
  const highTip = { x: L.pickupX + L.boxW / 2, y: L.ground - L.boxH - 230 * L.scale };
  const stackHigh = { x: L.stackX + L.boxW / 2, y: L.ground - L.boxH * 3 - 90 * L.scale };
  const stackSeat = { x: L.stackX + L.boxW / 2, y: L.ground - L.boxH * 3 - hang };
  const parkTip = { x: L.stackX + L.boxW / 2, y: L.ground - L.boxH * 3 - 150 * L.scale };

  let tip = {
    x: lerp(pivot.x + 170 * L.scale, pickupTip.x, Math.max(drive, lock)),
    y: lerp(L.ground - 250 * L.scale, pickupTip.y, lock)
  };
  if (lock >= 1) tip = { x: lerp(pickupTip.x, highTip.x, lift), y: lerp(pickupTip.y, highTip.y, lift) };
  if (lift >= 1) tip = { x: lerp(highTip.x, stackHigh.x, carry), y: lerp(highTip.y, stackHigh.y, carry) };
  if (carry >= 1) tip = { x: stackSeat.x, y: lerp(stackHigh.y, stackSeat.y, place) };
  if (place >= 1) tip = { x: parkTip.x, y: lerp(stackSeat.y, parkTip.y, release) };

  const attached = lock >= 1 && release < 0.45;
  const groundBox = { x: L.pickupX, y: L.ground - L.boxH };
  let box = { ...groundBox };
  if (attached) box = { x: tip.x - L.boxW / 2, y: tip.y + hang };
  if (release >= 0.45) box = { x: L.stackX, y: L.ground - L.boxH * 3 };

  return { ...L, truckX, pivot, tip, box, attached, drive, wheel: drive * 10 };
}

function roundRect(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function container(x, y, w, h, fill, label) {
  ctx.fillStyle = fill;
  roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = "rgba(17,17,17,0.4)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  for (let i = 1; i < 6; i++) {
    const lx = x + (w / 6) * i;
    ctx.beginPath();
    ctx.moveTo(lx, y + 8);
    ctx.lineTo(lx, y + h - 8);
    ctx.stroke();
  }
  ctx.fillStyle = fill === "#f3f1ea" ? "rgba(17,17,17,0.62)" : "rgba(255,255,255,0.86)";
  ctx.font = `${Math.max(9, w * 0.12)}px "IBM Plex Mono", monospace`;
  ctx.fillText(label, x + 8, y + 18);
}

function wheel(x, y, r, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = "#171717";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3d3d3d";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d0d0d0";
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.rotate((Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 0.46, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawScene(t) {
  const p = pose(t);
  const s = p.scale;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "#141414";
  ctx.fillRect(0, p.ground, width, height - p.ground);

  container(p.stackX, p.ground - p.boxH, p.boxW, p.boxH, "#e4572e", "PUN 01");
  container(p.stackX, p.ground - p.boxH * 2, p.boxW, p.boxH, "#16324f", "PUN 02");
  container(p.box.x, p.box.y, p.boxW, p.boxH, "#f3f1ea", "PUN 03");

  const wheelR = 28 * s;
  const wheelY = p.ground - wheelR;
  const bodyY = wheelY - wheelR - 8 * s;
  ctx.fillStyle = "#1d4e6b";
  roundRect(p.truckX, bodyY, 210 * s, 48 * s, 8);
  ctx.fill();
  ctx.fillStyle = "#143646";
  roundRect(p.truckX - 22 * s, bodyY + 8 * s, 30 * s, 32 * s, 4);
  ctx.fill();
  ctx.fillStyle = "#102c3a";
  roundRect(p.truckX + 108 * s, bodyY - 34 * s, 54 * s, 38 * s, 4);
  ctx.fill();
  ctx.fillStyle = "#d5e4ec";
  ctx.fillRect(p.truckX + 116 * s, bodyY - 26 * s, 34 * s, 18 * s);

  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = Math.max(8, 11 * s);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(p.pivot.x, p.pivot.y);
  ctx.lineTo(p.tip.x, p.tip.y);
  ctx.stroke();

  ctx.strokeStyle = "#8d8d8d";
  ctx.lineWidth = Math.max(3, 4 * s);
  ctx.beginPath();
  ctx.moveTo(p.truckX + 70 * s, bodyY + 8 * s);
  ctx.lineTo(lerp(p.pivot.x, p.tip.x, 0.42), lerp(p.pivot.y, p.tip.y, 0.42) + 8 * s);
  ctx.stroke();

  ctx.fillStyle = "#1d4e6b";
  ctx.beginPath();
  ctx.arc(p.pivot.x, p.pivot.y, 9 * s, 0, Math.PI * 2);
  ctx.fill();

  const spreaderW = p.boxW + 16 * s;
  const spreaderY = p.tip.y;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 ? "#111111" : "#f0c14a";
    ctx.fillRect(p.tip.x - spreaderW / 2 + (spreaderW / 8) * i, spreaderY, spreaderW / 8 + 0.5, 9 * s);
  }
  if (p.attached) {
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.tip.x - p.boxW * 0.28, spreaderY + 9 * s);
    ctx.lineTo(p.tip.x - p.boxW * 0.28, p.box.y);
    ctx.moveTo(p.tip.x + p.boxW * 0.28, spreaderY + 9 * s);
    ctx.lineTo(p.tip.x + p.boxW * 0.28, p.box.y);
    ctx.stroke();
    container(p.box.x, p.box.y, p.boxW, p.boxH, "#f3f1ea", "PUN 03");
  }

  wheel(p.truckX + 36 * s, wheelY, wheelR, p.wheel);
  wheel(p.truckX + 168 * s, wheelY, wheelR, p.wheel);

  ctx.fillStyle = "#f4f1ea";
  ctx.font = `${Math.max(10, 12 * s)}px "IBM Plex Mono", monospace`;
  ctx.fillText("PUN LIFT", p.truckX + 16 * s, bodyY + 30 * s);
}

function applyCopy(t) {
  const index = beats.findIndex((b) => t <= b.until);
  if (index === lastBeat) return;
  lastBeat = index;
  const beat = beats[Math.max(0, index)];
  stepEl.textContent = beat.step;
  titleEl.innerHTML = beat.title;
  descEl.textContent = beat.desc;
}

function frame() {
  current += (target - current) * (reduceMotion ? 1 : 0.16);
  if (Math.abs(target - current) < 0.0004) current = target;
  const quantized = Math.round(current * (FRAMES - 1)) / (FRAMES - 1);
  drawScene(quantized);
  applyCopy(current);
  frameEl.textContent = String(Math.round(quantized * (FRAMES - 1))).padStart(3, "0");
  progressEl.textContent = String(Math.round(current * 100)).padStart(2, "0") + "%";
  requestAnimationFrame(frame);
}

window.addEventListener("resize", () => { resize(); readScroll(); });
window.addEventListener("scroll", readScroll, { passive: true });
resize();
readScroll();
requestAnimationFrame(frame);
