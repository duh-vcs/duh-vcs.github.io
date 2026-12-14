// Draws DUH's logo: a round badge of starfield; in it a glass globe holding
// a whole star system, seen through the glass like a fisheye lens; around
// the globe a D-shaped ring, a band in 3D turned 45° about each axis, its
// bar up and behind the globe (ends showing), its arc sweeping round the
// front.
//
//   node scripts/draw-logo.mjs      → src/assets/logo.svg, public/favicon.svg
//
// The numbers to play with are in the first block. Stars are placed by a
// seeded random, so every run draws the same picture.

import fs from 'node:fs';

// ---- The design ------------------------------------------------------

const C = 128; // centre of everything (the canvas is 256 × 256)
const BADGE = 127; // the badge's radius
const GLOBE = 76; // the glass globe's radius
const FOCAL = 58; // the lens: smaller bends harder towards the rim
const RIM = false; // a thin line of light round the globe's edge
// The night sky behind the globe fades out like the edge of a sphere. With
// x going from 0 at the globe's edge to 1 at the badge's, its opacity is
// the quarter circle √(1 − x²): solid against the globe, falling away ever
// faster to clear at the edge. The stars don't fade.
const fade = (x) => Math.sqrt(Math.max(0, 1 - x * x));
const FADE_STOPS = 32; // more is smoother

// The ring: a D-shaped band. In its own plane the bar runs across, and the
// arc (a half circle on the bar) comes round to the front.
const RING = {
	r: 100, // the band's middle line: half the bar's length, the arc's radius
	h: 8.5, // half the band's width
	b: 14, // how far the bar sits behind the globe's centre (r − b − h must
	// be more than the globe's radius, so the arc clears the glass)
	thick: 5, // the band's thickness
	// It starts lying flat round the globe like Saturn's ring, bar at the
	// back. Then it's turned 45° about X (across the screen), Y (into the
	// screen) and Z (up the screen), in the order given: the order changes
	// the result as much as the angles do.
	order: 'ZXY',
	turn: { X: 45, Y: 45, Z: 45 },
	// Last, the whole D spins on the screen, counter-clockwise, in degrees.
	spin: 45,
	// Its colours along the bar, left to right, for the face you see and for
	// the edge below it.
	face: ['#67e8f9', '#c4b5fd', '#f0abfc'],
	edge: ['#0e7490', '#4c1d95', '#86198f'],
};

// ---- Helpers -----------------------------------------------------------

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const n = (v) => Math.round(v * 10) / 10;

// The fisheye: a point on the flat star system's plane, at distance p from
// the middle, lands at R·(2/π)·atan(p/f) from the globe's centre. The middle
// is magnified; everything far away crowds against the glass. Returns the
// point and how much things are scaled there.
function lens(x, y) {
	const p = Math.hypot(x, y);
	const k = (GLOBE * 2) / Math.PI;
	if (p === 0) return [C, C, k / FOCAL];
	const r = k * Math.atan(p / FOCAL);
	return [C + (x * r) / p, C + (y * r) / p, (k * FOCAL) / (FOCAL * FOCAL + p * p)];
}

// The star system is tipped towards us, and turned a little.
const SYSTEM_TILT = 0.36;
const SYSTEM_TURN = (-16 * Math.PI) / 180;
function orbitPoint(radius, t) {
	const x = radius * Math.cos(t);
	const y = radius * Math.sin(t) * SYSTEM_TILT;
	return [
		x * Math.cos(SYSTEM_TURN) - y * Math.sin(SYSTEM_TURN),
		x * Math.sin(SYSTEM_TURN) + y * Math.cos(SYSTEM_TURN),
	];
}

const path = (pts, close = true) =>
	pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + (close ? 'Z' : '');

// ---- The ring in 3D ------------------------------------------------------
//
// Screen axes: X right, Z up, Y into the screen. The band starts flat (in
// X–Y, top face up), its bar at the back; then it's turned. It's
// cut into short pieces; each is drawn under the globe or over it,
// depending on whether it's in front of the glass, nearest last. The bar
// always goes under: it runs through the globe.

const deg = Math.PI / 180;
const about = {
	X: ([x, y, z], c, s) => [x, y * c - z * s, y * s + z * c],
	Y: ([x, y, z], c, s) => [x * c + z * s, y, -x * s + z * c],
	Z: ([x, y, z], c, s) => [x * c - y * s, x * s + y * c, z],
};
function turn(v) {
	for (const axis of RING.order) {
		const t = RING.turn[axis] * deg;
		v = about[axis](v, Math.cos(t), Math.sin(t));
	}
	// Counter-clockwise on the screen (X right, Z up) is a negative turn
	// about Y, which points into the screen.
	const spin = -RING.spin * deg;
	return about.Y(v, Math.cos(spin), Math.sin(spin));
}
// A point in the band's plane (p across the bar, q from the bar towards the
// arc), lifted by `up` along the band's normal (its top face), turned.
function place(p, q, up = 0) {
	return turn([p, RING.b - q, up]);
}
const screen = ([x, , z]) => [C + x, C - z];

// The band's edges as pairs of points (outer, inner), going round the D:
// the right corner, the arc, the left corner, then the bar back across.
function bandPairs() {
	const { r, h } = RING;
	const pairs = [];
	const t0 = Math.asin(h / (r - h)); // where the inner arc meets the bar's inner edge
	pairs.push([[r + h, -h], [r - h, h], 1, false]);
	for (let k = 0; k <= 48; k++) {
		const to = (Math.PI * k) / 48;
		const ti = t0 + ((Math.PI - 2 * t0) * k) / 48;
		pairs.push([
			[(r + h) * Math.cos(to), (r + h) * Math.sin(to)],
			[(r - h) * Math.cos(ti), (r - h) * Math.sin(ti)],
			Math.cos(to),
			false,
		]);
	}
	pairs.push([[-(r + h), -h], [-(r - h), h], -1, true]);
	for (let k = 1; k <= 24; k++) {
		const f = -1 + (2 * k) / 24;
		pairs.push([[f * (r + h), -h], [f * (r - h), h], f, true]);
	}
	return pairs; // the last pair is the right corner again
}

// A colour along the bar, from -1 (left) to 1 (right).
function mix(stops, f) {
	const t = ((f + 1) / 2) * (stops.length - 1);
	const i = Math.min(stops.length - 2, Math.floor(t));
	const [c1, c2] = [stops[i], stops[i + 1]].map((c) => [1, 3, 5].map((j) => parseInt(c.slice(j, j + 2), 16)));
	return '#' + c1.map((v, j) => Math.round(v + (c2[j] - v) * (t - i)).toString(16).padStart(2, '0')).join('');
}

// Which way the band's face looks: towards us (negative Y) or away. We see
// the face on our side; the other one shows as the band's edge.
const normal = turn([0, 0, 1]);
const near = normal[1] < 0 ? RING.thick / 2 : -RING.thick / 2;

// Is a point in front of the glass? Off the globe, or nearer than its front.
function inFront([x, y, z]) {
	const r2 = x * x + z * z;
	return r2 >= GLOBE * GLOBE || y < -Math.sqrt(GLOBE * GLOBE - r2);
}

const pieces = [];
{
	const pairs = bandPairs();
	for (let i = 0; i + 1 < pairs.length; i++) {
		const [o1, i1, f1] = pairs[i];
		const [o2, i2, f2, bar] = pairs[i + 1];
		const quad = (up) => [o1, o2, i2, i1].map(([p, q]) => place(p, q, up));
		const top = quad(near);
		const mid = [0, 1, 2].map((j) => top.reduce((s, v) => s + v[j], 0) / 4);
		const f = (f1 + f2) / 2;
		// The walls joining the two faces, along the band's outer and inner
		// edges, each with how far away its middle is.
		const wall = (e1, e2) => {
			const q = [place(...e1, near), place(...e2, near), place(...e2, -near), place(...e1, -near)];
			return { q, depth: q.reduce((s, v) => s + v[1], 0) / 4 };
		};
		pieces.push({
			top,
			under: quad(-near),
			walls: [
				{ ...wall(o1, o2), side: 'outer' },
				{ ...wall(i1, i2), side: 'inner' },
			],
			depth: mid[1],
			front: !bar && inFront(mid),
			f,
		});
	}
	pieces.sort((u, v) => v.depth - u.depth); // farthest first
}
// The pieces as SVG: the far faces, then the walls between the faces
// (farthest first), then the near faces over them. The inner wall is a
// little lighter than the outer, as if lit from inside the ring. A hairline
// of each piece's own colour hides the seams between pieces.
function drawRing(front, fill) {
	const mine = pieces.filter((piece) => piece.front === front);
	const d = (q) => path(q.map(screen));
	const face = (q, c) => `<path d="${d(q)}" fill="${c}" stroke="${c}" stroke-width="0.6" stroke-linejoin="round"/>`;
	const walls = mine
		.flatMap(({ walls, f }) => walls.map((w) => ({ ...w, f })))
		.sort((u, v) => v.depth - u.depth)
		.map(({ q, side, f }) => {
			const edge = mix(RING.edge, f);
			return face(q, fill ?? (side === 'inner' ? mix([edge, mix(RING.face, f)], -0.4) : edge));
		})
		.join('');
	return (
		(fill ? '' : mine.map(({ under, f }) => face(under, mix(RING.edge, f))).join('')) +
		walls +
		mine.map(({ top, f }) => face(top, fill ?? mix(RING.face, f))).join('')
	);
}

// ---- The picture -----------------------------------------------------

const out = [];
const add = (s) => out.push(s);

add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">
<title>DUH</title>
<defs>
  <radialGradient id="space" cx="0.5" cy="0.45" r="0.6">
    <stop offset="0" stop-color="#1b1048"/>
    <stop offset="0.7" stop-color="#0b0726"/>
    <stop offset="1" stop-color="#05031a"/>
  </radialGradient>
  <radialGradient id="nebulaV" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#8b5cf6" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="nebulaC" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#22d3ee" stop-opacity="0.35"/>
    <stop offset="1" stop-color="#22d3ee" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="nebulaP" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#ec4899" stop-opacity="0.35"/>
    <stop offset="1" stop-color="#ec4899" stop-opacity="0"/>
  </radialGradient>
  <!-- Inside the globe: brighter in the middle, as the lens gathers light. -->
  <radialGradient id="globeSky" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#3b1f8a"/>
    <stop offset="0.55" stop-color="#1a0f4d"/>
    <stop offset="1" stop-color="#0a0626"/>
  </radialGradient>
  <radialGradient id="sunGlow" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#fffbeb"/>
    <stop offset="0.25" stop-color="#fde68a" stop-opacity="0.9"/>
    <stop offset="0.6" stop-color="#f59e0b" stop-opacity="0.25"/>
    <stop offset="1" stop-color="#f59e0b" stop-opacity="0"/>
  </radialGradient>
  <!-- The glass: dark at the edge where it bends the most light away, a rim
       of light round the outside, and shine. -->
  <radialGradient id="edge" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0.72" stop-color="#05031a" stop-opacity="0"/>
    <stop offset="0.93" stop-color="#05031a" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#05031a" stop-opacity="0.8"/>
  </radialGradient>
  <linearGradient id="rim" x1="0.15" y1="0.1" x2="0.85" y2="0.9">
    <stop offset="0" stop-color="#e0e7ff" stop-opacity="0.9"/>
    <stop offset="0.45" stop-color="#a78bfa" stop-opacity="0.25"/>
    <stop offset="1" stop-color="#67e8f9" stop-opacity="0.9"/>
  </linearGradient>
  <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.75"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="caustic" cx="0.5" cy="0.5" r="0.5">
    <stop offset="0" stop-color="#a5f3fc" stop-opacity="0.55"/>
    <stop offset="1" stop-color="#a5f3fc" stop-opacity="0"/>
  </radialGradient>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="3"/>
  </filter>
  <filter id="blur6" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="6"/>
  </filter>
  <radialGradient id="fade" gradientUnits="userSpaceOnUse" cx="${C}" cy="${C}" r="${BADGE}">
${Array.from({ length: FADE_STOPS + 1 }, (_, i) => {
	// Stops bunch up towards the edge, where the curve drops fastest.
	const x = Math.sin(((Math.PI / 2) * i) / FADE_STOPS);
	const from = GLOBE / BADGE;
	const offset = from + (1 - from) * x;
	return `    <stop offset="${offset.toFixed(4)}" stop-color="#ffffff" stop-opacity="${fade(x).toFixed(3)}"/>`;
}).join('\n')}
  </radialGradient>
  <mask id="skyFade" maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
    <circle cx="${C}" cy="${C}" r="${BADGE}" fill="url(#fade)"/>
  </mask>
  <clipPath id="badge"><circle cx="${C}" cy="${C}" r="${BADGE}"/></clipPath>
  <clipPath id="globe"><circle cx="${C}" cy="${C}" r="${GLOBE}"/></clipPath>
</defs>`);

// -- The badge: space and nebulae, fading out to the edge; stars over them. --
add(`<g clip-path="url(#badge)">`);
add(`<g mask="url(#skyFade)">`);
add(`<circle cx="${C}" cy="${C}" r="${BADGE}" fill="url(#space)"/>`);
add(`<ellipse cx="62" cy="70" rx="80" ry="55" fill="url(#nebulaV)"/>`);
add(`<ellipse cx="205" cy="188" rx="70" ry="50" fill="url(#nebulaC)"/>`);
add(`<ellipse cx="200" cy="52" rx="55" ry="40" fill="url(#nebulaP)"/>`);
add(`</g>`);

const stars = [];
for (let i = 0; i < 150; i++) {
	const t = rand() * Math.PI * 2;
	const r = Math.sqrt(rand()) * BADGE;
	const x = C + r * Math.cos(t);
	const y = C + r * Math.sin(t);
	if (Math.hypot(x - C, y - C) < GLOBE - 2) continue; // hidden by the globe anyway
	const size = 0.35 + rand() ** 3 * 1.4;
	const tint = ['#ffffff', '#ffffff', '#ffffff', '#c4b5fd', '#a5f3fc', '#fde68a'][Math.floor(rand() * 6)];
	stars.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(size)}" fill="${tint}" opacity="${n(0.45 + rand() * 0.55)}"/>`);
}
add(stars.join(''));

// A few bright ones, with spikes.
for (const [x, y, s] of [
	[42, 92, 5],
	[214, 98, 4],
	[70, 214, 3.5],
	[188, 30, 3],
	[230, 160, 3],
]) {
	add(
		`<path d="M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z" fill="#ffffff"/>` +
			`<circle cx="${x}" cy="${y}" r="${s * 0.9}" fill="#c4b5fd" opacity="0.25"/>`,
	);
}

// A distant galaxy: a tilted smudge with a bright core.
add(`<g transform="translate(52 176) rotate(-30)" opacity="0.8">
  <ellipse rx="13" ry="4" fill="#c4b5fd" opacity="0.25" filter="url(#soft)"/>
  <ellipse rx="7" ry="2" fill="#e9d5ff" opacity="0.5"/>
  <circle r="1.3" fill="#ffffff"/>
</g>`);

// -- The ring, behind: what's inside or behind the glass. --
add(drawRing(false));

// -- The globe. --
// A shadow on the space behind it, and a glow.
add(`<circle cx="${C}" cy="${C + 4}" r="${GLOBE + 2}" fill="#000000" opacity="0.45" filter="url(#blur6)"/>`);
add(`<g clip-path="url(#globe)">`);
add(`<circle cx="${C}" cy="${C}" r="${GLOBE}" fill="url(#globeSky)"/>`);

// Nebula inside, magnified by the lens.
add(`<ellipse cx="${C - 22}" cy="${C - 18}" rx="40" ry="26" fill="url(#nebulaP)" transform="rotate(-20 ${C} ${C})"/>`);
add(`<ellipse cx="${C + 26}" cy="${C + 20}" rx="38" ry="24" fill="url(#nebulaC)"/>`);

// Stars, scattered over a wide flat field and pulled through the lens: they
// thicken and shrink towards the glass.
const inner = [];
for (let i = 0; i < 260; i++) {
	const t = rand() * Math.PI * 2;
	const p = 1400 * rand() ** 1.15;
	const [x, y, m] = lens(p * Math.cos(t), p * Math.sin(t));
	const size = (0.5 + rand() ** 3 * 1.3) * Math.min(1.1, Math.max(0.28, m * 1.6));
	inner.push(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(size)}" fill="#ffffff" opacity="${n(0.35 + rand() * 0.6)}"/>`);
}
add(inner.join(''));

// Orbits, bent by the lens.
const orbits = [26, 48, 82, 140];
for (const [i, radius] of orbits.entries()) {
	const pts = [];
	for (let k = 0; k <= 160; k++) {
		const [x, y] = orbitPoint(radius, (Math.PI * 2 * k) / 160);
		const [lx, ly] = lens(x, y);
		pts.push([lx, ly]);
	}
	add(`<path d="${path(pts)}" fill="none" stroke="#c4b5fd" stroke-opacity="${0.32 - i * 0.04}" stroke-width="0.7"/>`);
}

// The sun, in the middle, where the lens magnifies most.
add(`<circle cx="${C}" cy="${C}" r="24" fill="url(#sunGlow)"/>`);
add(`<circle cx="${C}" cy="${C}" r="5.5" fill="#fffbeb"/>`);

// Planets: [orbit, angle, size, light colour, dark colour, rings?, moon?]
const planets = [
	[26, 2.3, 3.2, '#fdba74', '#9a3412'],
	[48, 0.35, 5.2, '#7dd3fc', '#1e3a8a', false, true],
	[82, 3.75, 6.5, '#f5d0fe', '#86198f', true],
	[140, 5.6, 4.2, '#a7f3d0', '#065f46'],
	[140, 2.0, 3, '#e2e8f0', '#475569'],
];
const planetGradients = [];
for (const [i, [orbit, angle, size, light, dark, rings, moon]] of planets.entries()) {
	const [fx, fy] = orbitPoint(orbit, angle);
	const [x, y, m] = lens(fx, fy);
	const r = size * Math.max(0.55, Math.min(1.25, m * 1.35));
	// Lit from the sun: the bright side faces the middle.
	const dx = (C - x) / Math.hypot(C - x, C - y);
	const dy = (C - y) / Math.hypot(C - x, C - y);
	planetGradients.push(
		`<radialGradient id="p${i}" cx="${n(0.5 + dx * 0.28)}" cy="${n(0.5 + dy * 0.28)}" r="0.75">` +
			`<stop offset="0" stop-color="#ffffff"/><stop offset="0.25" stop-color="${light}"/>` +
			`<stop offset="1" stop-color="${dark}"/></radialGradient>`,
	);
	if (rings) {
		add(
			`<g transform="rotate(-22 ${n(x)} ${n(y)})">` +
				`<path d="M${n(x - r * 2.1)} ${n(y)}A${n(r * 2.1)} ${n(r * 0.6)} 0 0 1 ${n(x + r * 2.1)} ${n(y)}" fill="none" stroke="${light}" stroke-opacity="0.8" stroke-width="${n(r * 0.35)}"/>` +
				`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="url(#p${i})"/>` +
				`<path d="M${n(x - r * 2.1)} ${n(y)}A${n(r * 2.1)} ${n(r * 0.6)} 0 0 0 ${n(x + r * 2.1)} ${n(y)}" fill="none" stroke="${light}" stroke-width="${n(r * 0.35)}"/>` +
				`</g>`,
		);
	} else {
		add(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="url(#p${i})"/>`);
	}
	if (moon) add(`<circle cx="${n(x + r * 1.9)}" cy="${n(y - r * 1.1)}" r="${n(r * 0.32)}" fill="#e2e8f0"/>`);
}
// The gradients go into <defs>; SVG finds them wherever they are.
add(`<defs>${planetGradients.join('')}</defs>`);

// Glass, over what's inside it.
add(`<circle cx="${C}" cy="${C}" r="${GLOBE}" fill="url(#edge)"/>`);
add(`<ellipse cx="${C + 30}" cy="${C + 50}" rx="26" ry="10" fill="url(#caustic)" transform="rotate(-35 ${C + 30} ${C + 50})"/>`);
add(`</g>`);

// Rim light, and the shine across the top left: on the glass, so under
// whatever of the ring passes in front.
if (RIM) add(`<circle cx="${C}" cy="${C}" r="${GLOBE - 0.75}" fill="none" stroke="url(#rim)" stroke-width="1.6"/>`);
add(
	`<path d="M${C - 58} ${C - 24}A62 62 0 0 1 ${C - 16} ${C - 60}" fill="none" stroke="url(#shine)" stroke-width="9" stroke-linecap="round" opacity="0.8"/>`,
);
add(`<ellipse cx="${C - 34}" cy="${C - 46}" rx="6" ry="3.5" fill="#ffffff" opacity="0.85" transform="rotate(-40 ${C - 34} ${C - 46})"/>`);
add(`<circle cx="${C + 46}" cy="${C - 50}" r="1.8" fill="#ffffff" opacity="0.7"/>`);

// -- The ring, in front of the glass: its soft shadow on the globe, then it. --
add(
	`<g clip-path="url(#globe)"><g transform="translate(0 6)" opacity="0.6" filter="url(#soft)">${drawRing(true, '#05031a')}</g></g>`,
);
add(drawRing(true));

add(`</g>`);
add(`</svg>`);

const svg = out.join('\n') + '\n';
fs.writeFileSync('src/assets/logo.svg', svg);
fs.writeFileSync('public/favicon.svg', svg);
console.log(`draw-logo: ${(svg.length / 1024).toFixed(1)} KB`);
