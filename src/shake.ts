// Shake to feed: calls `onShake` for a firm shake (at most once every 2.5 seconds) while the drawn tank is on screen.
// - Phone app (Expo Go): expo-sensors accelerometer, readings in g.
// - Browser: the page's own `devicemotion` events (expo-sensors' web accelerometer reports tilt angles, not
//   acceleration, so it can't see a shake). iPhone Safari only sends them after the person allows motion from a
//   tap: `askMotion()` must run straight inside a tap (the Feed button calls it).
// A shake is a big jump between readings (the phone changing direction fast), counted twice within a second,
// so walking, tilting or putting the phone down doesn't feed the fish.
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { Accelerometer } from "expo-sensors";

const JOLT_G = 1.15; // change in g between two readings that counts as one jolt
const JOLTS = 2; // jolts within JOLT_WINDOW ms that make a shake
const JOLT_WINDOW = 1000;
const COOLDOWN = 2500;

function detector(onShake: () => void) {
  let last: [number, number, number] | null = null, jolts: number[] = [], fired = 0;
  return (x: number, y: number, z: number) => {
    const now = Date.now();
    if (last) {
      const d = Math.abs(x - last[0]) + Math.abs(y - last[1]) + Math.abs(z - last[2]);
      if (d > JOLT_G) {
        jolts = jolts.filter((t) => now - t < JOLT_WINDOW).concat(now);
        if (jolts.length >= JOLTS && now - fired > COOLDOWN) { fired = now; jolts = []; onShake(); }
      }
    }
    last = [x, y, z];
  };
}

/** Is shaking possible here? On the web: a touch device that can send motion events. */
export const canShake = () => Platform.OS !== "web" || (typeof window !== "undefined" && "DeviceMotionEvent" in window && (navigator.maxTouchPoints || 0) > 0);

export function useShake(onShake: () => void, enabled: boolean) {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!enabled) return;
    const feel = detector(() => cb.current());
    if (Platform.OS === "web") {
      if (typeof window === "undefined") return;
      const G = 9.81;
      const on = (e: DeviceMotionEvent) => {
        const a = e.accelerationIncludingGravity;
        if (a && a.x != null && a.y != null && a.z != null) feel(a.x / G, a.y / G, a.z / G);
      };
      window.addEventListener("devicemotion", on);
      return () => window.removeEventListener("devicemotion", on);
    }
    let sub: { remove: () => void } | null = null, alive = true;
    Accelerometer.isAvailableAsync().then((ok) => {
      if (!ok || !alive) return;
      Accelerometer.setUpdateInterval(50);
      sub = Accelerometer.addListener(({ x, y, z }) => feel(x, y, z));
    }).catch(() => {});
    return () => { alive = false; sub?.remove(); };
  }, [enabled]);
}

/** iPhone Safari: ask once for motion access. Call it directly inside a tap, before anything is awaited. */
export function askMotion() {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  const D: any = (window as any).DeviceMotionEvent;
  if (D && typeof D.requestPermission === "function") { try { D.requestPermission().catch(() => {}); } catch {} }
}
