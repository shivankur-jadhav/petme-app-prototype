// Shake to feed: listens to the phone's accelerometer while the drawn tank is on screen and calls
// `onShake` for a firm shake (at most once every 3 seconds). Works in Expo Go; on the web the browser
// may need permission first (iPhone Safari asks once), which `askMotion` requests from a button tap.
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { Accelerometer } from "expo-sensors";

export function useShake(onShake: () => void, enabled: boolean) {
  const cb = useRef(onShake);
  cb.current = onShake;
  useEffect(() => {
    if (!enabled) return;
    let last = 0, sub: { remove: () => void } | null = null, alive = true;
    Accelerometer.isAvailableAsync().then((ok) => {
      if (!ok || !alive) return;
      Accelerometer.setUpdateInterval(100);
      sub = Accelerometer.addListener(({ x, y, z }) => {
        // readings are in g; at rest the total is about 1, a shake pushes it well past 2
        const g = Math.sqrt(x * x + y * y + z * z);
        const now = Date.now();
        if (g > 2.2 && now - last > 3000) { last = now; cb.current(); }
      });
    }).catch(() => {});
    return () => { alive = false; sub?.remove(); };
  }, [enabled]);
}

/** On the web, iPhone Safari only reports motion after the person allows it from a tap. */
export async function askMotion() {
  if (Platform.OS !== "web") return;
  try { await Accelerometer.requestPermissionsAsync(); } catch {}
}
