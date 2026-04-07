import Poco from "commodetto/Poco";
import Battery from "embedded:sensor/Battery";

// ---- Renderer Setup ----
const render = new Poco(screen);
const black = render.makeColor(0, 0, 0);
const white = render.makeColor(255, 255, 255);

// ---- Resource IDs (1-indexed, matching package.json media order) ----
const RES = {
	DIGIT_BASE: 1,      // IDs 1-10: digits 0-9 (large, for hours)
	SMDIGIT_BASE: 11,   // IDs 11-20: digits 0-9 (small, for minutes)
	TILE_BASE: 21,      // IDs 21-40: tiles t0-t19
	CHARGING: 41,
	DISCONNECTED: 42
};

// ---- Layout (original 144x168 -> emery 200x228) ----
const SX = 200 / 144;
const SY = 228 / 168;

function sx(v) { return Math.round(v * SX); }
function sy(v) { return Math.round(v * SY); }

// Tile geometry
const TILE_W = 47;
const TILE_H = 47;
const TILE_PAD = 3;
const SQ_W = TILE_W + 2 * TILE_PAD;  // 53
const SQ_H = TILE_H + 2 * TILE_PAD;  // 53

const LAYOUT = {
	// Large hour digits
	hourX0: sx(22),       // 31
	hourX1: sx(46),       // 64
	hourY: sy(9),         // 12

	// Small minute digits
	minX0: sx(78),        // 108
	minX1: sx(90),        // 125
	minY: sy(44),         // 60

	// Date text (aligned with content left edge)
	dateX: sx(24) - TILE_PAD,  // 30
	dateY: sy(84),        // 114

	// Tiles
	tileX0: sx(24),       // 33
	tileX1: sx(65),       // 90
	tileX2: sx(106),      // 147
	tileY: sy(125),       // 170

	// Battery bar
	battY: sy(97),        // 132
	battH: 21,
};

// Derived background positions (from tile positions)
const sqX0 = LAYOUT.tileX0 - TILE_PAD;
const sqX1 = LAYOUT.tileX1 - TILE_PAD;
const sqX2 = LAYOUT.tileX2 - TILE_PAD;
const sqY = LAYOUT.tileY - TILE_PAD;
const contentLeft = sqX0;
const contentRight = sqX2 + SQ_W - 1;
const contentW = contentRight - contentLeft + 1;
const sep1Y = LAYOUT.battY - 3;
const sep2Y = LAYOUT.battY + LAYOUT.battH + 10;

// ---- Preload all bitmaps ----
const chargingBmp = new Poco.PebbleBitmap(RES.CHARGING);
const disconnectedBmp = new Poco.PebbleBitmap(RES.DISCONNECTED);

const digitBitmaps = [];
const smDigitBitmaps = [];
for (let i = 0; i < 10; i++) {
	digitBitmaps[i] = new Poco.PebbleBitmap(RES.DIGIT_BASE + i);
	smDigitBitmaps[i] = new Poco.PebbleBitmap(RES.SMDIGIT_BASE + i);
}

const tileBitmaps = [];
for (let i = 0; i < 20; i++) {
	tileBitmaps[i] = new Poco.PebbleBitmap(RES.TILE_BASE + i);
}

// ---- Date font ----
const dateFont = new render.Font("Gothic-Bold", 14);

// ---- State ----
let batteryPercent = 100;
let isCharging = false;
let isConnected = true;
let currentTiles = [0, 1, 2];

// ---- Tile shuffling (Fisher-Yates) ----
function shuffleTiles() {
	const indices = [];
	for (let i = 0; i < 20; i++) indices.push(i);
	for (let i = indices.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		const tmp = indices[i];
		indices[i] = indices[j];
		indices[j] = tmp;
	}
	currentTiles = [indices[0], indices[1], indices[2]];
}

shuffleTiles();

// ---- Battery ----
const battery = new Battery({
	onSample() {
		const s = this.sample();
		batteryPercent = s.percent;
		isCharging = s.charging;
		draw();
	}
});
const initBatt = battery.sample();
batteryPercent = initBatt.percent;
isCharging = initBatt.charging;

// ---- Connection ----
function checkConnection() {
	isConnected = watch.connected.app;
	draw();
}
watch.addEventListener("connected", checkConnection);
isConnected = watch.connected.app;

// ---- Background drawing helpers ----
function drawSquareOutline(x, y) {
	render.fillRectangle(black, x, y, SQ_W, 1);             // top
	render.fillRectangle(black, x, y + SQ_H - 1, SQ_W, 1); // bottom
	render.fillRectangle(black, x, y, 1, SQ_H);             // left
	render.fillRectangle(black, x + SQ_W - 1, y, 1, SQ_H); // right
}

function drawBackground() {
	// White fill
	render.fillRectangle(white, 0, 0, 200, 228);

	// Separator above battery bar
	render.fillRectangle(black, contentLeft, sep1Y, contentW, 1);

	// Battery barcode (1px black stripes every 3px)
	for (let x = contentLeft; x <= contentRight; x += 3) {
		render.fillRectangle(black, x, LAYOUT.battY, 1, LAYOUT.battH);
	}

	// Separator below battery bar
	render.fillRectangle(black, contentLeft, sep2Y, contentW, 1);

	// Square outlines around tile positions
	drawSquareOutline(sqX0, sqY);
	drawSquareOutline(sqX1, sqY);
	drawSquareOutline(sqX2, sqY);
}

// ---- Drawing ----
function draw(e) {
	const date = e ? e.date : new Date();
	const hours = date.getHours();
	const minutes = date.getMinutes();

	// Shuffle tiles every 30 minutes
	if (minutes % 30 === 0) {
		shuffleTiles();
	}

	// Format strings
	const day = String(date.getDate()).padStart(2, "0");
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const dateStr = day + "/" + month;

	const h1 = Math.floor(hours / 10);
	const h2 = hours % 10;
	const m1 = Math.floor(minutes / 10);
	const m2 = minutes % 10;

	// Full screen redraw
	render.begin();

	// 1. Background (drawn in code)
	drawBackground();

	// 2. Hour digits (large bitmaps)
	render.drawBitmap(digitBitmaps[h1], LAYOUT.hourX0, LAYOUT.hourY);
	render.drawBitmap(digitBitmaps[h2], LAYOUT.hourX1, LAYOUT.hourY);

	// 3. Minute digits (small bitmaps)
	render.drawBitmap(smDigitBitmaps[m1], LAYOUT.minX0, LAYOUT.minY);
	render.drawBitmap(smDigitBitmaps[m2], LAYOUT.minX1, LAYOUT.minY);

	// 4. Date text
	render.drawText(dateStr, dateFont, black, LAYOUT.dateX, LAYOUT.dateY);

	// 5. Battery bar mask (white rect covers unfilled portion)
	const battFillW = Math.round(batteryPercent / 100 * contentW);
	const battMaskX = contentLeft + battFillW;
	render.fillRectangle(white, battMaskX, LAYOUT.battY, 200 - battMaskX, LAYOUT.battH);

	// 6. Bottom tiles
	if (isCharging) {
		render.drawBitmap(chargingBmp, LAYOUT.tileX0, LAYOUT.tileY);
	} else {
		render.drawBitmap(tileBitmaps[currentTiles[0]], LAYOUT.tileX0, LAYOUT.tileY);
	}

	render.drawBitmap(tileBitmaps[currentTiles[1]], LAYOUT.tileX1, LAYOUT.tileY);

	if (!isConnected) {
		render.drawBitmap(disconnectedBmp, LAYOUT.tileX2, LAYOUT.tileY);
	} else {
		render.drawBitmap(tileBitmaps[currentTiles[2]], LAYOUT.tileX2, LAYOUT.tileY);
	}

	render.end();
}

// ---- Time events ----
watch.addEventListener("minutechange", draw);
