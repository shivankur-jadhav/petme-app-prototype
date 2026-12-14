// The customer's tank, illustrated, for when no video or photo has been added yet: scenery that
// matches the tank type (reef, freshwater or planted) with plants and corals swaying in the water,
// and the customer's own livestock drawn with the species art, swimming and resting where each
// species lives. The water itself (surface ripple, light, bubbles, specks) is TankView's WaterLife.
// Underwater art, so it stays the same in light and dark themes (colours are artwork, not UI tokens).
// Motion budget: one looping value per swimming fish (it also drives its turn, tail beat and tilt), a
// handful of swaying plant clumps, and one shared clock for every bottom dweller.
// Play: `feedAt` (a timestamp; each new value drops food) scatters flakes that sink while the fish swim
// up to eat and the bottom dwellers gather where it lands; tapping the water startles nearby fish; `night`
// dims the tank to moonlight. All of it rides on a few shared values (`Play`), so nothing re-renders.
import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgGrad, Path, Rect, Stop } from "react-native-svg";
import { CritterArt } from "./Icon";
import { Critter, SizeId, STOCK, TankType, chemOf } from "../data";

type Transform = NonNullable<ViewStyle["transform"]>;
type SV = { value: number };
/** Shared values for feeding and startling: `feed` 0..1 how hungry-and-close the fish are, `drop` 0..1 how far
 *  the food has sunk, food position in points, `startle` 0..1 and where the glass was tapped. */
type Play = { feed: SV; drop: SV; fx: SV; fy0: SV; fy1: SV; startle: SV; tx: SV; ty: SV };

// Scenery is designed on a 400 x 210 canvas, anchored to the bottom of the tank.
const VW = 400, VH = 210;
// Bigger tanks hold more water, so the same fish look smaller in them.
const SIZE_K: Record<SizeId, number> = { s: 1.15, m: 1, l: 0.86, xl: 0.74 };

type Swim = { mode: "swim"; x0: number; x1: number; y: number; size: number; dur: number; delay?: number; bob?: number; meander?: number };
type Rest = { mode: "rest"; x: number; y: number; size: number; flip?: boolean; rot?: number };
type Place = Swim | Rest;

/** Where each species lives in the tank, in canvas units. One entry per animal shown. */
const PLACES: Record<string, Place[]> = {
  // Reef
  clown: [
    { mode: "swim", x0: 246, x1: 352, y: 116, size: 44, dur: 3600 },
    { mode: "swim", x0: 256, x1: 346, y: 134, size: 38, dur: 4300, delay: 700, bob: 3 },
  ],
  cardinal: [{ mode: "swim", x0: 96, x1: 240, y: 82, size: 40, dur: 6600, delay: 400, bob: 2, meander: -12 }],
  // left side: the shrimp on the rock and the goby on the sand in front of it; the snails spread over the sand to the right
  goby: [{ mode: "rest", x: 100, y: 197, size: 42 }],
  cleaner: [{ mode: "rest", x: 66, y: 170, size: 40, flip: true }, { mode: "rest", x: 126, y: 168, size: 38 }],
  turbo: [196, 236, 276, 316, 216, 256, 296, 336].map((x, i) => ({ mode: "rest", x, y: i < 4 ? 199 : 202, size: i < 4 ? 26 : 24, flip: i % 2 === 1 } as Rest)),
  // Freshwater and planted
  neon: [
    { mode: "swim", x0: 14, x1: 386, y: 72, size: 28, dur: 8200, meander: 26 },
    { mode: "swim", x0: 26, x1: 394, y: 84, size: 27, dur: 8200, delay: 160, meander: 26 },
    { mode: "swim", x0: 6, x1: 378, y: 92, size: 26, dur: 8200, delay: 320, meander: 26 },
  ],
  panda: [{ mode: "swim", x0: 110, x1: 356, y: 180, size: 34, dur: 10400, delay: 900, bob: 1.5 }],
  // snails along the left of the gravel, shrimp along the right, the pleco patrolling the middle
  pleco: [{ mode: "rest", x: 200, y: 200, size: 52, flip: true }],
  amano: [244, 290, 336, 376, 266, 312, 356].map((x, i) => ({ mode: "rest", x, y: i < 4 ? 197 : 200, size: i < 4 ? 30 : 28, flip: i % 2 === 0 } as Rest)),
  nerite: [30, 76, 122, 168, 52, 98, 144].map((x, i) => ({ mode: "rest", x, y: i < 4 ? 199 : 202, size: i < 4 ? 24 : 22, flip: i % 2 === 1 } as Rest)),
};
// One drawn animal per animal the customer has, up to these limits (each swimmer is one cheap looping value).
const MAX_PER_SPECIES = 12;
const MAX_SWIMMERS = 24;

/** Where the i-th animal of a species goes. The species' own places come first; extra animals copy them with
 *  a shifted depth, start time and range (swimmers) or sit a little to the side (resting animals), so a
 *  school of 6 reads as six fish rather than one. Species without places swim mid-water, or rest on the bottom. */
function placeFor(art: string, kind: "fish" | "inv", i: number, lane: number): Place {
  const base = PLACES[art] || [kind === "inv"
    ? { mode: "rest", x: 60 + ((lane * 83) % 280), y: 197, size: 26 } as Rest
    : { mode: "swim", x0: 30, x1: 370, y: 64 + ((lane * 37) % 100), size: 30, dur: 7600 + (lane % 3) * 900, meander: 10 } as Swim];
  const t = base[i % base.length];
  const g = Math.floor(i / base.length); // 0 for the species' own places, then 1, 2, ...
  if (!g) return t;
  const side = g % 2 ? 1 : -1, step = Math.ceil(g / 2);
  if (t.mode === "swim") {
    const y = Math.min(188, Math.max(40, t.y + side * step * 9));
    const dx = side * step * 7;
    return { ...t, y, x0: Math.max(4, t.x0 + dx), x1: Math.min(396, t.x1 + dx), delay: (t.delay || 0) + g * 210, size: t.size * (1 - 0.05 * (g % 3)) };
  }
  const x = t.x + side * step * t.size * 0.62;
  return { ...t, x: x < 14 ? 14 + (14 - x) : x > 386 ? 386 - (x - 386) : x, flip: g % 2 ? !t.flip : t.flip, size: t.size * (1 - 0.06 * (g % 2)) };
}

/**
 * A swimming fish. One looping value drives everything, so there is no extra animation loop:
 * eased back-and-forth travel, a smooth turn at each end (the body narrows as it turns instead
 * of snapping round), a quick tail-beat wiggle, gentle bobbing and meandering, and the body tilting
 * nose-up when rising and nose-down when diving.
 */
function Swimmer({ art, x0, x1, y, size, dur, delay = 0, bob = 4, meander = 0, label, onPress, play, jit = 0 }: { art: string; x0: number; x1: number; y: number; size: number; dur: number; delay?: number; bob?: number; meander?: number; label: string; onPress?: () => void; play: Play; jit?: number }) {
  // Starts just past the turn so the fish is visible (not mid-turn) while waiting for its delay.
  const p = useSharedValue(0.06);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(2.06, { duration: dur * 2, easing: Easing.linear }), -1, false));
  }, [dur, delay]);
  const range = Math.max(0, x1 - x0 - size);
  const beats = dur / 170; // tail beats per half lap
  const a = useAnimatedStyle(() => {
    const u = p.value % 2;
    const t = u < 1 ? u : 2 - u;
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    const facing = Math.max(-1, Math.min(1, Math.sin(Math.PI * u) * 4)); // +1 swimming right, -1 left, through 0 while turning
    const speed = Math.sin(Math.PI * t); // fastest mid-tank, slowest at the turns
    const dy = 3 * bob * Math.cos(Math.PI * 3 * u) + meander * Math.cos(Math.PI * u); // vertical velocity
    const tilt = Math.max(-14, Math.min(14, dy * 0.7)) * (facing >= 0 ? 1 : -1);
    const bx = x0 + eased * range, by = Math.sin(u * Math.PI * 3) * bob + Math.sin(u * Math.PI) * meander;
    // feeding: swim towards the sinking food (each fish a little off to the side so they crowd round it)
    const f = play.feed.value;
    const foodY = play.fy0.value + (play.fy1.value - play.fy0.value) * Math.min(1, play.drop.value * 1.3);
    const tx = play.fx.value - size / 2 + jit, ty = foodY - y + jit * 0.4;
    let X = bx + (tx - bx) * f * 0.85, Y = by + (ty - by) * f * 0.85;
    // startled: dart away from where the glass was tapped, more the closer the fish is
    const st = play.startle.value;
    if (st > 0.01) {
      const dx = X + size / 2 - play.tx.value, dy = Y + y - play.ty.value, d = Math.max(8, Math.sqrt(dx * dx + dy * dy));
      const push = st * Math.max(0, 1 - d / 160) * 70;
      X += (dx / d) * push; Y += (dy / d) * push * 0.6;
    }
    const toFood = Math.max(-1, Math.min(1, (play.fx.value - (bx + size / 2)) / 20));
    const face = facing + (toFood - facing) * Math.min(1, f * 1.5);
    const wag = Math.sin(u * Math.PI * beats * (1 + f + st)) * (1.2 + 2.2 * speed + 2 * (f + st));
    return {
      transform: [
        { translateX: X },
        { translateY: Y },
        { rotate: `${tilt * (1 - f) + wag}deg` },
        { scaleX: -face }, // the art faces left
        { scaleY: 1 + 0.03 * Math.cos(u * Math.PI * beats) },
      ] as Transform,
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: y - (size * 32) / 48 / 2 }, a]}>
      <Pressable onPress={onPress} disabled={!onPress} hitSlop={12} accessibilityRole="button" accessibilityLabel={label}>
        <CritterArt art={art} width={size} />
      </Pressable>
    </Animated.View>
  );
}

/** How each resting species idles: gobies hop a little, plecos breathe, shrimp rock, snails barely move. */
const IDLE: Record<string, { bob: number; breathe: number; rock: number }> = {
  goby: { bob: 1.6, breathe: 0.03, rock: 2 },
  pleco: { bob: 0.4, breathe: 0.035, rock: 0.6 },
  cleaner: { bob: 0.8, breathe: 0.02, rock: 4 },
  amano: { bob: 0.8, breathe: 0.02, rock: 3 },
  turbo: { bob: 0.3, breathe: 0.015, rock: 0.8 },
  nerite: { bob: 0.3, breathe: 0.015, rock: 0.8 },
};

/** How far (canvas units, each way) and how fast each bottom dweller wanders. Speeds are multiples of 0.1 so the
 *  movement loops seamlessly on the shared clock: 0.1 is one slow there-and-back every 34 seconds. */
const ROAM: Record<string, { range: number; sp: number }> = {
  goby: { range: 40, sp: 0.3 },
  pleco: { range: 70, sp: 0.1 },
  cleaner: { range: 22, sp: 0.2 },
  amano: { range: 18, sp: 0.2 },
  turbo: { range: 16, sp: 0.1 },
  nerite: { range: 18, sp: 0.1 },
  inv: { range: 22, sp: 0.1 },
};
export const roamOf = (art: string, kind: "fish" | "inv") => ROAM[art] || (kind === "inv" ? ROAM.inv : { range: 30, sp: 0.2 });

/** A bottom dweller, on one clock shared by all of them (each at its own phase): it wanders slowly back and forth
 *  over `roam` points, turning round smoothly at each end, while idling (gobies hop, plecos breathe, shrimp rock).
 *  `dir` starts some going left and some going right. */
function Rester({ art, x, y, size, roam, sp, dir, clock, phase, ground, label, onPress, play }: { art: string; x: number; y: number; size: number; roam: number; sp: number; dir: number; clock: { value: number }; phase: number; ground: boolean; label: string; onPress?: () => void; play: Play }) {
  const m = IDLE[art] || { bob: 0.5, breathe: 0.02, rock: 1 };
  const h = (size * 32) / 48;
  const a = useAnimatedStyle(() => {
    const c = clock.value + phase;
    const w = c * sp + dir;
    // once the food reaches the bottom, bottom dwellers shuffle towards it (a little way, they are slow)
    const g = play.feed.value * Math.max(0, Math.min(1, (play.drop.value - 0.55) * 3));
    const pull = Math.max(-size * 2, Math.min(size * 2, play.fx.value - x)) * g;
    const face0 = Math.max(-1, Math.min(1, Math.cos(w) * 2.5)); // +1 moving right, -1 moving left
    const face = g > 0.2 && Math.abs(pull) > 2 ? (pull > 0 ? 1 : -1) : face0;
    return {
      transform: [
        { translateX: Math.sin(w) * roam * (1 - g) + pull },
        { translateY: -Math.max(0, Math.sin(c)) * m.bob },
        { rotate: `${Math.sin(c * 0.7) * m.rock}deg` },
        { scaleX: -face }, // the art faces left
        { scaleY: 1 + Math.sin(c * 1.9) * m.breathe },
      ] as Transform,
    };
  });
  const sh = useAnimatedStyle(() => {
    const g = play.feed.value * Math.max(0, Math.min(1, (play.drop.value - 0.55) * 3));
    return { transform: [{ translateX: Math.sin((clock.value + phase) * sp + dir) * roam * (1 - g) + Math.max(-size * 2, Math.min(size * 2, play.fx.value - x)) * g }] };
  });
  return (
    <>
      {ground ? <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - size * 0.36, top: y - 2, width: size * 0.72, height: 4, borderRadius: size, backgroundColor: "rgba(4,14,26,0.16)" }, sh]} /> : null}
      <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: x - size / 2, top: y - h, transformOrigin: "50% 100%" } as any, a]}>
        <Pressable onPress={onPress} disabled={!onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}>
          <CritterArt art={art} width={size} />
        </Pressable>
      </Animated.View>
    </>
  );
}

/* ---------------- scenery ---------------- */

const WATER = {
  salt: ["#2378c4", "#114f8c", "#0a2f57"], // reef under blue LEDs
  fresh: ["#2f7f80", "#1b5458", "#0f3337"],
  planted: ["#3d8f6c", "#215c45", "#12382a"],
};

function Anemone({ x, y }: { x: number; y: number }) {
  const tips = [-34, -26, -18, -10, -3, 4, 11, 18, 26, 33];
  return (
    <G>
      <Ellipse cx={x} cy={y + 4} rx={20} ry={6} fill="#be185d" />
      {tips.map((dx, i) => {
        const h = 26 + ((i * 7) % 11);
        const ex = x + dx * 0.9, ey = y - h;
        return (
          <G key={i}>
            <Path d={`M${x + dx * 0.25} ${y + 2}Q${x + dx * 0.7} ${y - h * 0.5} ${ex} ${ey}`} stroke="#fb7185" strokeWidth={5} strokeLinecap="round" fill="none" />
            <Circle cx={ex} cy={ey} r={3} fill="#fecdd3" />
          </G>
        );
      })}
    </G>
  );
}

/** A scene is drawn as layers, back to front. A "sway" layer pivots gently around its base point. */
// `bend` skews instead of rotating: the base stays put and the top moves, like a plant in a current.
// `delay` offsets each clump so nothing moves in lockstep.
type Layer = { el: React.ReactNode; sway?: { x: number; y: number; deg: number; dur: number; bend?: boolean; delay?: number } };

// Small deterministic "random" so plants look natural but draw the same every time.
const rnd = (i: number, salt = 1) => { const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return v - Math.floor(v); };
const mix = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16)), pb = [1, 3, 5].map((k) => parseInt(b.slice(k, k + 2), 16));
  return "#" + pa.map((v, k) => Math.round(v + (pb[k] - v) * t).toString(16).padStart(2, "0")).join("");
};

function reefLayers(): Layer[] {
  return [
    { el: <G>
      <Path d="M0 210V150c20-8 34-6 50 2 14-14 40-16 56-4 10-8 28-8 38 4V210z" fill="#123760" opacity={0.75} />
      <Path d="M250 210v-52c18-14 44-14 60 0 16-10 40-10 56 4 12-4 24-2 34 6v42z" fill="#123760" opacity={0.75} />
    </G> },
    // sea fan behind the right rock
    { sway: { x: 372, y: 176, deg: 3, dur: 4200 }, el: <Path d="M372 176c-2-24-8-40-18-56M372 176c4-22 12-36 22-46M362 140c-8-6-14-8-22-8M368 152c8-10 14-14 22-14M356 124c4-8 4-14 2-20" stroke="#f97316" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.6} /> },
    { el: <G>
      {/* left live rock */}
      <Path d="M14 198c-4-26 8-46 30-52 6-14 26-22 42-14 14-10 36-6 44 8 18 2 30 18 28 36 4 8 4 16 2 22z" fill="#6d5a72" />
      <Path d="M18 198c4-14 18-22 36-20 16-8 36-6 50 2 16-4 34 0 48 12 6 2 8 4 8 6z" fill="#4f4057" />
      {[[40, 160, 3], [66, 150, 2.4], [96, 146, 3], [120, 162, 2.4], [52, 182, 2.6], [140, 180, 2.2], [84, 172, 2]].map(([cx, cy, r], i) => <Circle key={i} cx={cx} cy={cy} r={r} fill="#8a6f86" />)}
      {/* mushroom corals and zoanthids */}
      {/* right live rock, host to the anemone */}
      <Path d="M232 198c-2-22 10-38 28-42 8-12 28-16 40-6 16-4 32 6 36 22 10 6 14 16 12 26z" fill="#76607a" />
      <Path d="M236 198c8-12 22-16 38-14 14-6 32-4 46 4 12 0 22 4 28 10z" fill="#574660" />
      {[[256, 172, 2.6], [282, 160, 2.2], [318, 166, 2.8], [334, 184, 2.2], [270, 188, 2]].map(([cx, cy, r], i) => <Circle key={i} cx={cx} cy={cy} r={r} fill="#937a8f" />)}
    </G> },
    // branching acropora, stiff: barely moves
    { sway: { x: 80, y: 134, deg: 1.2, dur: 5200 }, el: <Path d="M80 134l-8-18M80 134l2-22M80 134l12-16M74 122l-8-6M82 116l6-8M90 122l8-4M70 120l-2-8" stroke="#c084fc" strokeWidth={3} strokeLinecap="round" /> },
    // toadstool leather coral on the left rock: a pale stalk and a soft cap fringed with polyps, swaying slowly
    { sway: { x: 122, y: 152, deg: 3, dur: 4800, delay: 700, bend: true }, el: <G>
      <Path d="M116 152c1-8 1-14-1-20h12c-2 6-2 12-1 20z" fill="#e9dcc0" />
      <Path d="M100 132c0-9 10-15 21-15s21 6 21 15c-6 3-14 4-21 4s-15-1-21-4z" fill="#d8c79a" />
      <Path d="M104 129c5-5 11-7 17-7s12 2 17 7" stroke="#f5ecd4" strokeWidth={1.2} fill="none" opacity={0.7} />
      {Array.from({ length: 13 }).map((_, i) => { const x = 101 + i * 3.3; return <Path key={i} d={`M${x} ${132 + Math.sin(i) * 0.8}l${(i % 2 ? 1 : -1) * 0.8} 3.2`} stroke="#b9a36f" strokeWidth={1} strokeLinecap="round" />; })}
    </G> },
    // the anemone the clownfish play in
    { sway: { x: 298, y: 156, deg: 5, dur: 2600 }, el: <Anemone x={298} y={152} /> },
    { el: <G>
      <Path d="M0 188c40-6 80 2 120-2s90-6 140 0 100 4 140-2V210H0z" fill="url(#reef-sand)" />
      <Path d="M20 198c14-3 26-3 40 0M90 202c16-3 30-3 46 0M210 200c14-3 28-3 42 0M300 204c16-3 30-3 44 0" stroke="#c9b68c" strokeWidth={1.2} strokeLinecap="round" opacity={0.7} />
      <Path d="M350 204c0-10 6-17 14-17s14 7 14 17z" fill="#c8a777" />
      <Path d="M353 201c3-6 7-9 11-9M356 203c2-4 5-6 8-6s7 2 9 6M362 192c4 0 8 3 11 8M358 197c3-3 6-3 9-1" stroke="#8a6a44" strokeWidth={1} fill="none" strokeLinecap="round" />
      <Path d="M150 200c2-4 8-4 10 0z" fill="#fde68a" /><Path d="M228 204c2-3 6-3 8 0z" fill="#fecaca" />
      <Rect x={350} y={34} width={26} height={16} rx={5} fill="#0b1220" opacity={0.8} />
      <Circle cx={356} cy={42} r={4.2} fill="#1e293b" /><Circle cx={356} cy={42} r={1.4} fill="#475569" />
    </G> },
  ];
}

function Heater() {
  return (
    <G>
      <Rect x={370} y={30} width={10} height={112} rx={5} fill="rgba(226,232,240,0.14)" stroke="rgba(226,232,240,0.35)" strokeWidth={1} />
      <Path d="M375 52v80" stroke="#fb923c" strokeWidth={1.6} opacity={0.55} />
      <Circle cx={375} cy={46} r={3} fill="rgba(226,232,240,0.3)" /><Circle cx={375} cy={128} r={3} fill="rgba(226,232,240,0.3)" />
    </G>
  );
}

function Driftwood({ small }: { small?: boolean }) {
  const s = small ? 0.7 : 1;
  return (
    <G transform={`translate(${small ? 30 : 0} ${small ? 60 : 0}) scale(${s})`}>
      <Path d="M8 204c30-6 60-24 90-44 22-14 40-36 56-62 4-6 12-4 10 4-12 28-30 52-54 70-28 20-56 34-92 42z" fill="#5b4330" />
      <Path d="M100 160c14-6 30-8 46-4M126 120c10 2 18 6 24 12" stroke="#5b4330" strokeWidth={6} strokeLinecap="round" />
      <Path d="M30 196c24-8 48-22 70-40M120 140c12-12 22-26 30-40" stroke="#7c5c3f" strokeWidth={2} strokeLinecap="round" fill="none" />
    </G>
  );
}

function Sword({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  const leaves = [-38, -22, -8, 6, 20, 34];
  return (
    <G transform={`translate(${x} ${y}) scale(${k})`}>
      {leaves.map((a, i) => (
        <G key={i} transform={`rotate(${a})`}>
          <Path d="M0 0c-9-20-9-50 0-74 9 24 9 54 0 74z" fill={i % 2 ? "#22c55e" : "#16a34a"} />
          <Path d="M0 -4v-64" stroke="#15803d" strokeWidth={1} />
        </G>
      ))}
    </G>
  );
}

/** Eelgrass: long ribbon blades curling at the tips. */
function Vallis({ x0, x1, n, h, salt }: { x0: number; x1: number; n: number; h: number; salt: number }) {
  const greens = ["#3f9d5a", "#58b56e", "#2f7d4a", "#6cc47f", "#4a9a52"];
  return (
    <G>
      {Array.from({ length: n }).map((_, i) => {
        const x = x0 + ((x1 - x0) * i) / Math.max(1, n - 1) + (rnd(i, salt) - 0.5) * 6;
        const hh = h * (0.7 + rnd(i, salt + 1) * 0.35), lean = (rnd(i, salt + 2) - 0.5) * 34;
        return <Path key={i} d={`M${x} 202C${x + lean * 0.2} ${202 - hh * 0.4} ${x + lean * 0.7} ${202 - hh * 0.75} ${x + lean} ${202 - hh}`}
          stroke={greens[i % greens.length]} strokeWidth={3 + rnd(i, salt + 3) * 1.4} strokeLinecap="round" fill="none" opacity={0.92} />;
      })}
    </G>
  );
}

/** Anubias: broad dark leaves with a pale midrib, growing on wood. */
function Anubias({ x, y, k = 1, tilt = 0 }: { x: number; y: number; k?: number; tilt?: number }) {
  const leaves = [[-42, 1], [-14, 1.15], [16, 1.05], [44, 0.9]];
  return (
    <G transform={`translate(${x} ${y}) scale(${k})`}>
      {/* the rhizome lies along the wood, with little roots gripping it */}
      <G transform={`rotate(${tilt})`}>
        <Path d="M-9 1l-2 6M-3 2l-1 6M3 2l1 6M9 1l2 5" stroke="#4a3a22" strokeWidth={1} strokeLinecap="round" />
        <Path d="M-13 1c6-2 18-2 26-1" stroke="#3f5a2c" strokeWidth={4} strokeLinecap="round" fill="none" />
      </G>
      {leaves.map(([a, s], i) => (
        <G key={i} transform={`rotate(${a}) scale(${s})`}>
          <Path d="M0 0v-10" stroke="#2f6b3a" strokeWidth={1.6} />
          <Path d="M0 -8c-9-4-12-18-5-28 3-4 7-4 10 0 7 10 4 24-5 28z" fill={i % 2 ? "#1f6b35" : "#185c2d"} />
          <Path d="M0 -10v-24" stroke="#4f9a5e" strokeWidth={0.9} />
        </G>
      ))}
    </G>
  );
}

/** Cryptocoryne: a low rosette of wavy bronze-green leaves. */
function Crypt({ x, y, k = 1 }: { x: number; y: number; k?: number }) {
  const cols = ["#6b7d2c", "#8a7a32", "#5d7a33", "#9a7b3c", "#73862f"];
  return (
    <G transform={`translate(${x} ${y}) scale(${k})`}>
      {[-55, -30, -10, 10, 32, 56].map((a, i) => (
        <Path key={i} transform={`rotate(${a})`} d="M0 0c-5-6-7-16-3-26 1-3 3-3 4 0 4 10 3 20-1 26z" fill={cols[i % cols.length]} />
      ))}
    </G>
  );
}

/** Rotala: a feathery bush of slender stems, green at the base turning soft pink at the tips. */
function Rotala({ x0, x1, n }: { x0: number; x1: number; n: number }) {
  return (
    <G>
      {Array.from({ length: n }).map((_, i) => {
        const x = x0 + ((x1 - x0) * i) / (n - 1) + (rnd(i, 21) - 0.5) * 8;
        const h = 100 + rnd(i, 22) * 55, lean = (rnd(i, 23) - 0.5) * 18, leaves = Math.floor(h / 7);
        return (
          <G key={i}>
            <Path d={`M${x} 200Q${x + lean * 0.3} ${200 - h * 0.5} ${x + lean} ${200 - h}`} stroke="#4f7d3a" strokeWidth={1.1} fill="none" />
            {Array.from({ length: leaves }).map((_, j) => {
              const t = j / leaves, yy = 200 - h * t, xx = x + lean * t * t;
              const c = t < 0.6 ? mix("#2f855a", "#5fb36b", t / 0.6) : mix("#5fb36b", "#f2a7b8", (t - 0.6) / 0.4);
              return <G key={j}><Ellipse cx={xx - 3.4} cy={yy} rx={3.4} ry={1.2} fill={c} transform={`rotate(-20 ${xx - 3.4} ${yy})`} /><Ellipse cx={xx + 3.4} cy={yy - 2} rx={3.4} ry={1.2} fill={c} transform={`rotate(20 ${xx + 3.4} ${yy - 2})`} /></G>;
            })}
          </G>
        );
      })}
    </G>
  );
}

/** Floating plants at the surface, with roots trailing down into the water. */
function Floaters({ x0, x1 }: { x0: number; x1: number }) {
  const pads = Array.from({ length: 9 }).map((_, i) => [x0 + ((x1 - x0) * i) / 8 + (rnd(i, 31) - 0.5) * 8, 7 + rnd(i, 32) * 3, 5 + rnd(i, 33) * 3]);
  return (
    <G>
      {pads.map(([x, y, r], i) => <Path key={"r" + i} d={`M${x} ${y + 1}q${(rnd(i, 34) - 0.5) * 6} ${10 + r * 2} ${(rnd(i, 35) - 0.5) * 4} ${18 + r * 3}`} stroke="#d9f99d" strokeWidth={0.7} fill="none" opacity={0.45} />)}
      {pads.map(([x, y, r], i) => <G key={"p" + i}><Ellipse cx={x} cy={y} rx={r} ry={r * 0.36} fill={i % 2 ? "#65a30d" : "#7cb518"} /><Ellipse cx={x - r * 0.2} cy={y - r * 0.08} rx={r * 0.5} ry={r * 0.14} fill="#a3d65c" opacity={0.6} /></G>)}
    </G>
  );
}

/** Floating plants for the surface: rosettes of water lettuce with dangling roots, and scattered duckweed. */
function Lettuce({ x, k = 1 }: { x: number; k?: number }) {
  return (
    <G transform={`translate(${x} 13) scale(${k})`}>
      {[-8, -3, 2, 7].map((dx, i) => <Path key={"r" + i} d={`M${dx * 0.6} 2q${(i - 1.5) * 2} 10 ${(i - 1.5) * 1.5} ${16 + (i % 2) * 6}`} stroke="#e7f5c4" strokeWidth={0.6} fill="none" opacity={0.5} />)}
      {[[-9, -14], [9, 14], [-5, -32], [5, 32], [0, 0]].map(([dx, a], i) => (
        <G key={i} transform={`translate(${dx} 0) rotate(${a})`}>
          <Path d="M0 2c-6-1-8-6-5-9 2-2 8-2 10 0 3 3 1 8-5 9z" fill={["#9bd46a", "#86c45a", "#a8dc78", "#7fbf55", "#b3e384"][i]} />
          <Path d="M0 1v-7M-3 0l-1-5M3 0l1-5" stroke="#6aa645" strokeWidth={0.5} />
        </G>
      ))}
    </G>
  );
}

function Duckweed({ x0, x1, n }: { x0: number; x1: number; n: number }) {
  return (
    <G>
      {Array.from({ length: n }).map((_, i) => {
        const x = x0 + (x1 - x0) * rnd(i, 71), y = 11 + rnd(i, 72) * 2.5, r = 1.4 + rnd(i, 73) * 1;
        return <Ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.5} fill={i % 3 ? "#8bc34a" : "#a5d65f"} />;
      })}
    </G>
  );
}

/** Stacked slate: flat slabs, each with a lit top edge and a darker face, forming a tower with a cave at its foot. */
function SlateTower() {
  const slabs: [number, number, number, number][] = [
    // x, y (top), width, height
    [10, 178, 128, 18], [20, 162, 104, 18], [14, 147, 84, 17], [44, 150, 70, 14], [26, 133, 70, 16], [38, 119, 48, 15], [48, 106, 32, 14],
  ];
  return (
    <G>
      {slabs.map(([x, y, w, h], i) => (
        <G key={i}>
          <Path d={`M${x + 3} ${y + h}L${x} ${y + 4}Q${x + w * 0.3} ${y - 1} ${x + w * 0.62} ${y + 1}T${x + w} ${y + 3}L${x + w - 4} ${y + h}z`} fill={["#5b6470", "#4f5865", "#646d79", "#57606c"][i % 4]} />
          <Path d={`M${x + 1} ${y + 4}Q${x + w * 0.3} ${y - 1} ${x + w * 0.62} ${y + 1}T${x + w} ${y + 3}`} stroke="#8d96a1" strokeWidth={1.4} fill="none" strokeLinecap="round" />
          <Path d={`M${x + 8} ${y + h * 0.6}h${w * 0.35}M${x + w * 0.55} ${y + h * 0.45}h${w * 0.25}`} stroke="#3f4752" strokeWidth={0.8} strokeLinecap="round" opacity={0.7} />
        </G>
      ))}
      {/* the cave the fish can hide in */}
      <Path d="M54 196v-10c0-8 6-13 13-13s13 5 13 13v10z" fill="#1b2129" />
      <Path d="M57 196v-9c0-6 5-10 10-10" stroke="#2c343e" strokeWidth={1.2} fill="none" />
    </G>
  );
}

/** A resin castle ornament: a keep with an arched door and two side towers, battlements and a little flag. */
function Castle({ x, y }: { x: number; y: number }) {
  const stone = "#b3aa9c", dark = "#8a8174", line = "#6f675c";
  const crenels = (x0: number, w: number, top: number) => Array.from({ length: Math.floor(w / 6) }).map((_, i) => <Rect key={i} x={x0 + i * 6 + 0.5} y={top - 5} width={3.6} height={5} fill={stone} />);
  return (
    <G transform={`translate(${x} ${y})`}>
      {/* side towers */}
      <Rect x={0} y={-56} width={18} height={56} fill={dark} />{crenels(0, 18, -56)}
      <Rect x={62} y={-60} width={18} height={60} fill={dark} />{crenels(62, 18, -60)}
      {/* keep */}
      <Rect x={14} y={-78} width={52} height={78} fill={stone} />{crenels(14, 52, -78)}
      {[-66, -52, -38, -24, -10].map((yy, i) => <Path key={i} d={`M${14 + (i % 2) * 6} ${yy}h${46 - (i % 2) * 6}`} stroke={line} strokeWidth={0.6} opacity={0.5} />)}
      <Path d="M30 0v-18c0-6 4.5-10 10-10s10 4 10 10V0z" fill="#20252c" />
      <Path d="M22 -58h6v-8c0-2-1.5-3-3-3s-3 1-3 3zM52 -58h6v-8c0-2-1.5-3-3-3s-3 1-3 3z" fill="#20252c" />
      <Path d="M6 -34h6v-7c0-2-1.5-3-3-3s-3 1-3 3zM68 -38h6v-7c0-2-1.5-3-3-3s-3 1-3 3z" fill="#20252c" />
      {/* flag */}
      <Path d="M40 -83v-16" stroke={line} strokeWidth={1} />
      <Path d="M40 -99l11 3-11 4z" fill="#f97316" />
      {/* algae-free resin shine */}
      <Rect x={16} y={-76} width={4} height={74} fill="#ffffff" opacity={0.12} />
    </G>
  );
}

/** Artificial plant: glossy plastic leaves in a bright colour on a weighted base. */
function FakePlant({ x, y, k = 1, color, tip, h = 60 }: { x: number; y: number; k?: number; color: string; tip: string; h?: number }) {
  const stems = [-14, -6, 0, 7, 15];
  return (
    <G transform={`translate(${x} ${y}) scale(${k})`}>
      {stems.map((a, i) => {
        const len = h * (0.7 + (i % 3) * 0.15), lean = a * 0.9;
        return (
          <G key={i}>
            <Path d={`M0 0Q${lean * 0.4} ${-len * 0.5} ${lean} ${-len}`} stroke={color} strokeWidth={1.6} fill="none" />
            {Array.from({ length: 5 }).map((_, j) => {
              const t = (j + 1) / 6, lx = lean * t * t, ly = -len * t;
              return <G key={j}>
                <Ellipse cx={lx - 5} cy={ly} rx={5.5} ry={2.2} fill={j > 3 ? tip : color} transform={`rotate(-25 ${lx - 5} ${ly})`} />
                <Ellipse cx={lx + 5} cy={ly - 2} rx={5.5} ry={2.2} fill={j > 3 ? tip : color} transform={`rotate(25 ${lx + 5} ${ly - 2})`} />
                <Ellipse cx={lx - 5.5} cy={ly - 0.8} rx={2.6} ry={0.7} fill="#ffffff" opacity={0.35} transform={`rotate(-25 ${lx - 5} ${ly})`} />
              </G>;
            })}
          </G>
        );
      })}
      <Ellipse cx={0} cy={1} rx={9} ry={3} fill="#2b2f36" />
    </G>
  );
}

/** A non-planted freshwater tank: aquarium decor only, no live plants. */
function decorLayers(): Layer[] {
  return [
    // distant rocks for depth
    { el: <G opacity={0.3}><Path d="M150 196c6-30 22-44 40-42 14-14 40-12 50 4 16-2 30 10 32 38zM290 196c4-20 18-30 32-28 12-10 30-8 38 6 12 0 22 8 24 22z" fill="#1f3b4d" /></G> },
    // tall artificial plant at the back right
    { sway: { x: 356, y: 200, deg: 2.5, dur: 4600, bend: true }, el: <FakePlant x={356} y={200} k={1.25} h={86} color="#22c55e" tip="#a3e635" /> },
    { el: <Castle x={160} y={196} /> },
    { el: <SlateTower /> },
    // smaller plastic plants in front, each on its own rhythm
    { sway: { x: 140, y: 201, deg: 3, dur: 3800, bend: true, delay: 500 }, el: <FakePlant x={140} y={201} k={0.75} h={52} color="#d946ef" tip="#f0abfc" /> },
    { sway: { x: 262, y: 202, deg: 3, dur: 4200, bend: true, delay: 1200 }, el: <FakePlant x={262} y={202} k={0.65} h={50} color="#ef4444" tip="#fca5a5" /> },
    // gravel and the air stone the bubble curtain rises from
    { el: (
      <G>
        <Path d="M0 190c50-4 100 2 150-1s100-5 150 0 70 3 100 0V210H0z" fill="#5c5348" />
        {Array.from({ length: 46 }).map((_, i) => {
          const x = (i * 400) / 46 + rnd(i, 61) * 7, y = 194 + rnd(i, 62) * 10, r = 2 + rnd(i, 63) * 2.4;
          const c = ["#a8a29e", "#d6d3d1", "#78716c", "#e7e5e4", "#8f877d", "#c4b5a5"][i % 6];
          return <G key={i}><Ellipse cx={x} cy={y} rx={r} ry={r * 0.7} fill={c} /><Ellipse cx={x - r * 0.25} cy={y - r * 0.25} rx={r * 0.4} ry={r * 0.2} fill="#ffffff" opacity={0.18} /></G>;
        })}
        <Rect x={293} y={194} width={16} height={6} rx={2} fill="#3f4650" />
        <Rect x={293} y={194} width={16} height={2} rx={1} fill="#6b7480" />
        <Heater />
      </G>
    ) },
  ];
}

/** Food flakes: they land on the surface around `fx`, sink slowly with a wobble, and fade as they are eaten. */
function Flake({ i, play, top, bottom, sc }: { i: number; play: Play; top: number; bottom: number; sc: number }) {
  const off = ((i * 37) % 23 - 11) * 2.2 * sc, speed = 0.75 + ((i * 53) % 10) / 20, sz = (2.2 + (i % 3) * 0.8) * sc;
  const col = ["#f59e0b", "#ef4444", "#fbbf24", "#a16207", "#f97316"][i % 5];
  const a = useAnimatedStyle(() => {
    const d = Math.min(1, play.drop.value * speed);
    const eaten = Math.max(0, Math.min(1, (play.drop.value - 0.35 - (i % 5) * 0.08) * 4)) * (i % 4 === 0 ? 0.4 : 1);
    return {
      opacity: play.feed.value > 0.01 || play.drop.value < 1 ? (1 - eaten) * Math.min(1, play.drop.value * 20) : 0,
      transform: [
        { translateX: play.fx.value + off + Math.sin(d * 9 + i) * 4 * sc },
        { translateY: top + (bottom - top) * d },
        { rotate: `${d * 300 + i * 40}deg` },
      ] as Transform,
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: -sz / 2, top: -sz / 2, width: sz, height: sz * 0.7, borderRadius: sz * 0.2, backgroundColor: col }, a]} />;
}

/** The air stone's bubble curtain: a few bubbles rising and wobbling, all on one looping value. */
function BubbleCurtain({ x, y0, y1, sc }: { x: number; y0: number; y1: number; sc: number }) {
  const t = useSharedValue(0);
  useEffect(() => { t.value = withRepeat(withTiming(1, { duration: 3200, easing: Easing.linear }), -1, false); }, []);
  return <>{Array.from({ length: 8 }).map((_, i) => <CurtainBubble key={i} i={i} t={t} x={x} y0={y0} y1={y1} sc={sc} />)}</>;
}
function CurtainBubble({ i, t, x, y0, y1, sc }: { i: number; t: { value: number }; x: number; y0: number; y1: number; sc: number }) {
  const r = (1.6 + (i % 3) * 0.7) * sc;
  const a = useAnimatedStyle(() => {
    const p = (t.value + i / 8) % 1;
    return {
      opacity: p > 0.9 ? (1 - p) * 10 * 0.8 : 0.8,
      transform: [{ translateX: Math.sin(p * 14 + i) * 3 * sc + ((i % 3) - 1) * 2 * sc }, { translateY: y0 - (y0 - y1) * p }, { scale: 0.7 + p * 0.6 }] as Transform,
    };
  });
  return <Animated.View pointerEvents="none" style={[{ position: "absolute", left: x - r, top: -r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: 1, borderColor: "rgba(226,240,255,0.75)", backgroundColor: "rgba(226,240,255,0.15)" }, a]} />;
}

function freshLayers(planted: boolean): Layer[] {
  if (!planted) return decorLayers();
  return [
    // soft, out-of-focus plants at the back for depth
    { el: <G opacity={0.28}>
      <Path d="M0 200c10-60 30-90 26-140 12 40 20 90 6 140zM60 200c6-40 22-70 30-110 6 40-2 80-10 110zM210 200c-6-40 4-70 0-96 12 30 16 64 8 96zM260 200c4-30 16-56 30-78 2 30-6 56-16 78z" fill="#0f4a3a" />
    </G> },
    // back-left: rotala bush (planted) or tall eelgrass (freshwater)
    planted
      ? { sway: { x: 50, y: 200, deg: 4, dur: 4300, bend: true }, el: <Rotala x0={10} x1={96} n={9} /> }
      : { sway: { x: 40, y: 202, deg: 6, dur: 3900, bend: true }, el: <Vallis x0={8} x1={74} n={10} h={170} salt={1} /> },
    // back-right eelgrass, on its own rhythm
    { sway: { x: 340, y: 202, deg: -5, dur: 5100, bend: true, delay: 900 }, el: <Vallis x0={300} x1={384} n={planted ? 11 : 9} h={planted ? 160 : 150} salt={2} /> },
    { el: <G>
      <Driftwood small={planted} />
    </G> },
    // anubias tied to the wood
    { sway: { x: planted ? 127 : 132, y: planted ? 145 : 122, deg: 1.5, dur: 3300, delay: 400 }, el: <Anubias x={planted ? 127 : 132} y={planted ? 145 : 122} k={planted ? 0.8 : 1} tilt={planted ? -48 : 0} /> },
    ...(planted ? [{ el: <G>
      <Path d="M176 200c-4-20 8-34 24-36 10-8 26-6 32 6 10 4 14 16 12 30z" fill="#6b7280" />
      <Path d="M186 184c8-4 16-2 22 4M204 174c8 0 14 4 18 10M214 192c6-2 12 0 16 4" stroke="#4b5563" strokeWidth={1.4} fill="none" />
    </G> }] : []),
    // Amazon sword, right-middle
    { sway: { x: 300, y: 202, deg: 3, dur: 4700, bend: true, delay: 1500 }, el: <Sword x={300} y={202} k={planted ? 0.8 : 0.95} /> },
    // cryptocorynes in the foreground
    { sway: { x: 160, y: 200, deg: 2.5, dur: 3600, bend: true, delay: 600 }, el: <G>
      <Crypt x={planted ? 150 : 168} y={200} k={1} />
      <Crypt x={planted ? 262 : 214} y={201} k={0.8} />
      {!planted ? <Crypt x={352} y={201} k={0.75} /> : null}
    </G> },
    // floating plants drifting at the surface
    { sway: { x: 215, y: 8, deg: 1.4, dur: 6200, delay: 300 }, el: <Floaters x0={150} x1={280} /> },
    // water lettuce rosettes and duckweed drifting on the surface
    // (kept in the open water between the "My tank" label and the "Film your tank" button)
    { sway: { x: 160, y: 8, deg: 1.2, dur: 7000, delay: 1100 }, el: <G><Duckweed x0={96} x1={232} n={26} /><Lettuce x={118} k={1} /><Lettuce x={196} k={0.8} /></G> },
    { el: planted ? (
      <G>
        <Path d="M0 192c50-4 100 2 150-1s100-5 150 0 70 3 100 0V210H0z" fill="#2a2018" />
        {Array.from({ length: 26 }).map((_, i) => {
          const x = (i * 400) / 26 + rnd(i, 51) * 10, y = 196 + rnd(i, 52) * 8, r = 1.8 + rnd(i, 53) * 2;
          return <Ellipse key={i} cx={x} cy={y} rx={r} ry={r * 0.6} fill={["#4a3b2c", "#5c4a38", "#3d3125"][i % 3]} />;
        })}
        <Heater />
      </G>
    ) : (
      <G>
        <Path d="M0 190c50-4 100 2 150-1s100-5 150 0 70 3 100 0V210H0z" fill="#5a4b3c" />
        {Array.from({ length: 34 }).map((_, i) => {
          const x = (i * 400) / 34 + rnd(i, 51) * 8, y = 194 + rnd(i, 52) * 9, r = 2.4 + rnd(i, 53) * 3;
          const c = ["#8b7d6b", "#a89b86", "#6b5d4d", "#9c8f7a", "#7a6d5c"][i % 5];
          return <G key={i}><Ellipse cx={x} cy={y} rx={r} ry={r * 0.66} fill={c} /><Ellipse cx={x - r * 0.25} cy={y - r * 0.25} rx={r * 0.4} ry={r * 0.2} fill="#ffffff" opacity={0.12} /></G>;
        })}
        <Heater />
      </G>
    ) },
  ];
}

/** One scene layer: an SVG on the shared canvas, optionally swaying around its base. */
function SceneLayer({ layer, w, h, sc, offX, offY }: { layer: Layer; w: number; h: number; sc: number; offX: number; offY: number }) {
  const t = useSharedValue(0);
  const sw = layer.sway;
  useEffect(() => {
    if (!sw) return;
    t.value = withDelay(sw.delay || 0, withRepeat(withSequence(withTiming(1, { duration: sw.dur, easing: Easing.inOut(Easing.sin) }), withTiming(-1, { duration: sw.dur, easing: Easing.inOut(Easing.sin) })), -1, true));
  }, []);
  const a = useAnimatedStyle(() => ({
    transform: [sw?.bend ? { skewX: `${t.value * sw.deg}deg` } : { rotate: `${sw ? t.value * sw.deg : 0}deg` }] as Transform,
  }));
  const svg = (
    <Svg width={w} height={h}>
      <Defs>
        <SvgGrad id="reef-sand" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#f1e7cd" />
          <Stop offset="1" stopColor="#d6c7a1" />
        </SvgGrad>
      </Defs>
      <G transform={`translate(${offX} ${offY}) scale(${sc})`}>{layer.el}</G>
    </Svg>
  );
  if (!sw) return <View pointerEvents="none" style={StyleSheet.absoluteFill}>{svg}</View>;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transformOrigin: `${offX + sw.x * sc}px ${offY + sw.y * sc}px` } as any, a]}>
      {svg}
    </Animated.View>
  );
}

/* ---------------- the tank ---------------- */

/** `onFish`: tapping a drawn animal opens its details. */
export function TankScene({ type, size = "m", stock, height = 210, onFish, feedAt, night }: { type: TankType; size?: SizeId; stock?: Critter[]; height?: number; onFish?: (c: Critter) => void; feedAt?: number; night?: boolean }) {
  const salt = chemOf(type) === "salt";
  const look = salt ? "salt" : type === "planted" ? "planted" : "fresh";
  const animals = stock || STOCK[chemOf(type)];
  const [w, setW] = useState(0);

  // The canvas fills the width and keeps its bottom on the substrate; this maps canvas units to points.
  const sc = Math.max(w / VW, 1);
  const offX = (w - VW * sc) / 2;
  const offY = height - VH * sc;
  const px = (x: number) => offX + x * sc;
  const py = (y: number) => offY + y * sc;
  const k = SIZE_K[size] * sc;
  const layers = useMemo(() => (salt ? reefLayers() : freshLayers(look === "planted")), [salt, look]);
  // one clock for every resting animal's idle motion
  const clock = useSharedValue(0);
  useEffect(() => { clock.value = withRepeat(withTiming(Math.PI * 2 * 10, { duration: 34000, easing: Easing.linear }), -1, false); }, []);

  // Feeding and startling (see Play).
  const play: Play = {
    feed: useSharedValue(0), drop: useSharedValue(1), fx: useSharedValue(200), fy0: useSharedValue(20), fy1: useSharedValue(150),
    startle: useSharedValue(0), tx: useSharedValue(0), ty: useSharedValue(0),
  };
  useEffect(() => {
    if (!feedAt || !w) return;
    play.fx.value = px(110 + ((feedAt / 7) % 180)); // a different spot each time, in open water
    play.fy0.value = py(22); play.fy1.value = py(170);
    play.drop.value = 0;
    play.drop.value = withTiming(1, { duration: 7000, easing: Easing.linear });
    play.feed.value = withSequence(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), withDelay(5400, withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.quad) })));
  }, [feedAt, w]);
  const tapGlass = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    play.tx.value = e.nativeEvent.locationX; play.ty.value = e.nativeEvent.locationY;
    play.startle.value = withSequence(withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.quad) }));
  };

  // One drawing per animal, from its species' places, keeping the swimming count inside the budget.
  let swimmers = 0;
  const placed: { art: string; p: Place; key: string; c: Critter }[] = [];
  animals.forEach((c, lane) => {
    for (let i = 0; i < Math.min(c.qty, MAX_PER_SPECIES); i++) {
      const p = placeFor(c.art, c.kind, i, lane);
      if (p.mode === "swim") { if (swimmers >= MAX_SWIMMERS) continue; swimmers++; }
      placed.push({ art: c.art, p, key: c.name + i, c });
    }
  });
  const names = animals.map((c) => `${c.qty} ${c.name.toLowerCase()}`).join(", ") || "no animals listed yet";

  return (
    <View style={{ height, overflow: "hidden" }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View accessible accessibilityRole="image" accessibilityLabel={`Drawing of your ${salt ? "reef" : look === "planted" ? "planted" : "freshwater"} tank with ${names}`} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height={height} viewBox={`0 0 ${VW} ${height}`} preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgGrad id={`water-${look}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={WATER[look][0]} />
            <Stop offset="0.5" stopColor={WATER[look][1]} />
            <Stop offset="1" stopColor={WATER[look][2]} />
          </SvgGrad>
        </Defs>
        <Rect x={0} y={0} width={VW} height={height} fill={`url(#water-${look})`} />
      </Svg>
      {w ? layers.map((l, i) => <SceneLayer key={look + i} layer={l} w={w} h={height} sc={sc} offX={offX} offY={offY} />) : null}
      {/* tapping the water (not a fish) startles the fish nearby */}
      <Pressable onPress={tapGlass} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Tap the glass" />
      {w && look === "fresh" ? <BubbleCurtain x={px(301)} y0={py(192)} y1={py(12)} sc={sc} /> : null}
      {w ? placed.map(({ art, p, key, c }) => p.mode === "swim" ? (
        <Swimmer key={key} play={play} jit={(((key.length * 7 + Number(key.slice(-1)) * 13) % 9) - 4) * 5 * sc} art={art} label={`${c.name}, tap for details`} onPress={onFish ? () => onFish(c) : undefined} x0={px(p.x0)} x1={px(p.x1)} y={py(p.y)} size={p.size * k} dur={p.dur} delay={p.delay} bob={p.bob} meander={(p.meander || 0) * sc} />
      ) : (
        <Rester key={key} play={play} art={art} label={`${c.name}, tap for details`} onPress={onFish ? () => onFish(c) : undefined} x={px(p.x)} y={py(p.y)} size={p.size * k}
          roam={Math.max(0, Math.min(roamOf(c.art, c.kind).range, p.x - 14, VW - 14 - p.x)) * sc} sp={roamOf(c.art, c.kind).sp}
          dir={(p.flip ? Math.PI : 0) + (Number(key.slice(-1)) % 2) * Math.PI + p.x * 0.013} clock={clock} phase={key.length * 1.7 + p.x * 0.05} ground={p.y >= 188} />
      )) : null}
      {w ? Array.from({ length: 12 }).map((_, i) => <Flake key={i} i={i} play={play} top={py(16)} bottom={py(194)} sc={sc} />) : null}
      {/* lights off: moonlight */}
      {night ? <Animated.View entering={FadeIn.duration(600)} exiting={FadeOut.duration(600)} pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(3,10,32,0.55)" }]} /> : null}
    </View>
  );
}
