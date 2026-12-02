// Tap any fish photo to open it full screen. At first only the fish shows, filling the screen, with
// its name and a "Scroll for details" cue. Scrolling up lifts the photo away slowly (parallax), zooming
// and dimming it, while a sheet rises over it and each block of details (at a glance, about, what it
// needs) slides and pops in as it reaches the screen, like a car maker's model page.
// On the photo: pinch, double-tap or + / − to zoom (scrolling pauses while zoomed); × or Back closes.
// Built on PanResponder + Reanimated so it needs no extra native package and works in Expo Go.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Image, Linking, Modal, PanResponder, Pressable, Text, View, ViewStyle, useWindowDimensions } from "react-native";

type Transform = NonNullable<ViewStyle["transform"]>;
import Animated, {
  Extrapolation, FadeIn, FadeOut, SharedValue, interpolate, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue,
  withRepeat, withSequence, withSpring, withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { C, F, R, SPRING, T } from "../theme";
import { CritterArt, Icon } from "./Icon";
import { Badge, Press, haptic } from "./ui";
import { useMediaUri } from "../webMedia";
import { SPECIES_PHOTOS } from "../speciesPhotos";
import { SPECIES_INFO, SPECIES_NEEDS } from "../speciesInfo";
import { useSpeciesPhoto } from "../speciesPhoto";
import { largePhotoUrl } from "../zoomPhoto";
import { FishRecord } from "../data";

export type FishView = {
  name: string;
  art: string;
  wiki?: string[];
  own?: string; // the customer's own photo of this fish
  extra?: { label: string; tone?: string }[]; // e.g. "In your tank: 2", "Good fit"
  mine?: FishRecord; // the customer's own animals: age, time in the tank, health
};

const HEALTH: Record<string, [string, string]> = { good: ["Healthy", "ok"], watch: ["Keep an eye on", "warn"], sick: ["Needs care", "crit"] };

/** "Your fish": estimated age, time in the tank and health, above the species facts. */
function YourFish({ r }: { r: FishRecord }) {
  const [label, tone] = HEALTH[r.health] || HEALTH.good;
  return (
    <View style={{ gap: 10, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text style={T.h3}>{r.qty > 1 ? `Your ${r.qty}` : "Yours"}</Text>
        <Badge text={label} tone={tone} dot pulse={r.health !== "good"} />
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {[["Age (estimated)", r.age], ["In your tank", `${r.inTank} · since ${r.since}`]].map(([k, v]) => (
          <View key={k} style={{ flex: 1, gap: 3 }}>
            <Text style={T.label}>{k}</Text>
            <Text style={[T.body, { fontFamily: F.head600 }]}>{v}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 3 }}>
        <Text style={T.label}>Health</Text>
        <Text style={T.body2}>{r.note}</Text>
      </View>
      <Text style={[T.small, { fontSize: 11 }]}>Sample record. Your technician updates age and health at each visit.</Text>
    </View>
  );
}

const Ctx = createContext<(f: FishView) => void>(() => {});
/** Open the fish viewer from anywhere: `const openFish = useFishViewer(); openFish({ name, art })`. */
export const useFishViewer = () => useContext(Ctx);

export function FishViewerProvider({ children }: { children: React.ReactNode }) {
  const [fish, setFish] = useState<FishView | null>(null);
  const open = useCallback((f: FishView) => { haptic.soft(); setFish(f); }, []);
  return (
    <Ctx.Provider value={open}>
      {children}
      <Modal visible={!!fish} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setFish(null)}>
        {fish ? <Viewer fish={fish} onClose={() => setFish(null)} /> : null}
      </Modal>
    </Ctx.Provider>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const dist = (t: readonly any[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
const MAX = 4;
const DARK = { bg: "#020812", ink: "#F2F8FF", soft: "rgba(226,242,255,0.72)", chip: "rgba(6,20,38,0.72)", chipLine: "rgba(226,242,255,0.25)", shade: "rgba(2,8,18,0)", shadeEnd: "rgba(2,8,18,0.92)" };

/**
 * Pinch, double-tap and + / − zoom for the full-screen photo. It lives inside the scroll view, so it
 * only takes over a touch when two fingers are down or the photo is already zoomed; one-finger
 * swipes on an unzoomed photo scroll the page. Reports zoom on/off so scrolling can pause.
 */
function Zoomable({ w, h, onZoom, children, controlsBottom }: { w: number; h: number; onZoom: (z: boolean) => void; children: React.ReactNode; controlsBottom: number }) {
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const g = useRef({ scale: 1, tx: 0, ty: 0, d: 0, x: 0, y: 0, pinch: false, lastTap: 0, moved: false, zoomed: false });
  const limit = (s: number) => ({ x: (w * s - w) / 2, y: (h * s - h) / 2 });

  const setZoomed = (z: boolean) => { if (g.current.zoomed !== z) { g.current.zoomed = z; onZoom(z); } };
  const begin = (t: readonly any[]) => {
    Object.assign(g.current, { scale: scale.value, tx: tx.value, ty: ty.value, x: t[0].pageX, y: t[0].pageY, pinch: t.length >= 2, d: t.length >= 2 ? dist(t) : 0 });
  };
  const zoomTo = (s: number, x = 0, y = 0) => {
    const b = limit(s);
    scale.value = withSpring(s, SPRING);
    tx.value = withSpring(clamp(x, -b.x, b.x), SPRING);
    ty.value = withSpring(clamp(y, -b.y, b.y), SPRING);
    setZoomed(s > 1.01);
  };
  const doubleTap = (x: number, y: number) => {
    haptic.tap();
    if (scale.value > 1.2) zoomTo(1);
    else zoomTo(2.5, (w / 2 - x) * 1.5, (h / 2 - y) * 1.5);
  };

  const wants = (e: any) => e.nativeEvent.touches.length >= 2 || g.current.zoomed;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: wants,
    onMoveShouldSetPanResponder: wants,
    onMoveShouldSetPanResponderCapture: wants, // the second finger takes the gesture from the scroll view
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { begin(e.nativeEvent.touches); g.current.moved = false; },
    onPanResponderMove: (e) => {
      const t = e.nativeEvent.touches;
      if (t.length >= 2) {
        if (!g.current.pinch) begin(t);
        g.current.moved = true;
        const s = clamp((g.current.scale * dist(t)) / (g.current.d || 1), 1, MAX);
        const b = limit(s);
        scale.value = s;
        tx.value = clamp(g.current.tx * (s / g.current.scale), -b.x, b.x);
        ty.value = clamp(g.current.ty * (s / g.current.scale), -b.y, b.y);
        setZoomed(s > 1.01);
      } else if (t.length === 1) {
        if (g.current.pinch) { begin(t); return; }
        const dx = t[0].pageX - g.current.x, dy = t[0].pageY - g.current.y;
        if (Math.abs(dx) + Math.abs(dy) > 6) g.current.moved = true;
        if (scale.value > 1.01) {
          const b = limit(scale.value);
          tx.value = clamp(g.current.tx + dx, -b.x, b.x);
          ty.value = clamp(g.current.ty + dy, -b.y, b.y);
        }
      }
    },
    onPanResponderRelease: (e) => {
      if (scale.value < 1.05) zoomTo(1);
      if (!g.current.moved && g.current.zoomed) {
        // while zoomed, this responder owns taps, so double-tap to zoom out is detected here
        const now = Date.now();
        if (now - g.current.lastTap < 300) { g.current.lastTap = 0; doubleTap(e.nativeEvent.locationX, e.nativeEvent.locationY); }
        else g.current.lastTap = now;
      }
    },
  }), [w, h]);

  // Unzoomed taps go through Pressable, so they don't fight the scroll view.
  const tapRef = useRef(0);
  const onTap = (e: any) => {
    const now = Date.now();
    if (now - tapRef.current < 300) { tapRef.current = 0; doubleTap(e.nativeEvent.locationX, e.nativeEvent.locationY); }
    else tapRef.current = now;
  };

  const a = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] as Transform }));
  return (
    <View style={{ width: w, height: h, overflow: "hidden" }} {...pan.panHandlers}>
      <Pressable onPress={onTap} accessible={false}>
        <Animated.View style={[{ width: w, height: h }, a]}>{children}</Animated.View>
      </Pressable>
      {/* Buttons as well as gestures, for anyone who can't pinch or double-tap */}
      <View style={{ position: "absolute", right: 16, bottom: controlsBottom, flexDirection: "row", gap: 10 }}>
        <Press accessibilityLabel="Zoom out" onPress={() => zoomTo(Math.max(1, scale.value / 1.6), tx.value / 1.6, ty.value / 1.6)} style={ZBTN}>
          <Icon name="minus" size={22} color="#FFFFFF" width={2.2} />
        </Press>
        <Press accessibilityLabel="Zoom in" onPress={() => { const n = Math.min(MAX, scale.value * 1.6); zoomTo(n, tx.value * (n / scale.value), ty.value * (n / scale.value)); }} style={ZBTN}>
          <Icon name="plus" size={22} color="#FFFFFF" width={2.2} />
        </Press>
      </View>
    </View>
  );
}

const ZBTN = { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: DARK.chip, borderWidth: 1, borderColor: DARK.chipLine } as const;

/* ---------- scroll-driven reveal ---------- */
// A Section measures where it sits on the sheet; each Pop inside it rises, fades and scales in as
// that point scrolls up into the lower part of the screen. `step` staggers items in the same section.
const SectionCtx = createContext<SharedValue<number> | null>(null);
type RevealEnv = { y: SharedValue<number>; screen: number; sheetTop: number };
const RevealCtx = createContext<RevealEnv | null>(null);

function Section({ children, style }: { children: React.ReactNode; style?: any }) {
  const top = useSharedValue(100000);
  return (
    <View style={style} onLayout={(e) => { top.value = e.nativeEvent.layout.y; }}>
      <SectionCtx.Provider value={top}>{children}</SectionCtx.Provider>
    </View>
  );
}

function Pop({ step = 0, children, style }: { step?: number; children: React.ReactNode; style?: any }) {
  const env = useContext(RevealCtx)!;
  const top = useContext(SectionCtx)!;
  const { y, screen, sheetTop } = env;
  const a = useAnimatedStyle(() => {
    // how far this item has come up past the bottom 10% of the screen
    const seen = y.value + screen * 0.9 - (sheetTop + top.value + step * 34);
    const p = interpolate(seen, [0, screen * 0.28], [0, 1], Extrapolation.CLAMP);
    return { opacity: p, transform: [{ translateY: (1 - p) * 56 }, { scale: 0.9 + 0.1 * p }] as Transform };
  });
  return <Animated.View style={[style, a]}>{children}</Animated.View>;
}

function Viewer({ fish, onClose }: { fish: FishView; onClose: () => void }) {
  const ins = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const bundled = SPECIES_PHOTOS[fish.art];
  const looked = useSpeciesPhoto(fish.own || bundled ? undefined : fish.wiki);
  const ownUri = useMediaUri(fish.own);
  const info = SPECIES_INFO[fish.art];
  const needs = SPECIES_NEEDS[fish.art];
  const [large, setLarge] = useState<string | null>(null);
  const [largeShown, setLargeShown] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (fish.own || !bundled || bundled.large) return; // the sharp version ships with the app
    let live = true;
    largePhotoUrl(bundled.source).then((u) => { if (live) setLarge(u); });
    return () => { live = false; };
  }, [fish.art, fish.own]);

  const y = useSharedValue(0);
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const onScroll = useAnimatedScrollHandler((e) => { y.value = e.contentOffset.y; });

  // The photo moves up at half the scroll speed, zooms in a little and dims as the sheet covers it.
  const hero = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, height * 0.85], [1, 0.25], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(y.value, [-200, 0, height], [-100, 0, height * 0.5], Extrapolation.CLAMP) },
      { scale: interpolate(y.value, [-200, 0, height], [1.08, 1, 1.18], Extrapolation.CLAMP) },
    ] as Transform,
  }));
  const titleFade = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [0, height * 0.22], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(y.value, [0, height * 0.3], [0, -40], Extrapolation.CLAMP) }] as Transform,
  }));
  // A slim bar with the fish's name fades in once the details cover the screen.
  const bar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [height * 0.7, height * 0.9], [0, 1], Extrapolation.CLAMP) }));

  const nudge = useSharedValue(0);
  useEffect(() => { nudge.value = withRepeat(withSequence(withTiming(7, { duration: 700 }), withTiming(0, { duration: 700 })), -1); }, []);
  const nudgeStyle = useAnimatedStyle(() => ({ transform: [{ translateY: nudge.value }] as Transform }));

  const credit = fish.own ? null : bundled ? { who: bundled.credit, lic: bundled.license, url: bundled.source, site: "iNaturalist" } : looked ? { who: looked.credit, lic: looked.license, url: looked.source, site: "Wikimedia Commons" } : null;
  const baseSource = fish.own ? (ownUri ? { uri: ownUri } : null) : bundled ? bundled.large || bundled.src : looked ? { uri: looked.uri } : null;
  const careTone = info?.care === "Easy" ? "ok" : info?.care === "Moderate" ? "warn" : "crit";
  const env = useMemo(() => ({ y, screen: height, sheetTop: height }), [height]);

  const glance: [string, string, string][] = [];
  if (info) glance.push(["ruler", "Adult size", info.size], ["globe", "Comes from", info.origin], ["heart", "Care level", info.care]);
  if (needs) glance.push(["drop", "Water", needs.water]);
  const needRows: [string, string, string][] = needs ? [
    ["tank", "Tank size", `At least ${needs.tank} gallons (${Math.round(needs.tank * 3.785)} L)`],
    ["thermo", "Water temperature", `${needs.temp[0]}–${needs.temp[1]} °C`],
    ["food", "Food", needs.diet],
    ["group", "Keep as", needs.group],
    ["fish", "Temperament", needs.temper],
  ] : [];

  return (
    <View style={{ flex: 1, backgroundColor: DARK.bg }}>
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        scrollEnabled={!zoomed}
        showsVerticalScrollIndicator={false}
        decelerationRate="normal"
      >
        {/* 1. The fish, filling the screen */}
        <Animated.View style={[{ width, height }, hero]}>
          <Zoomable w={width} h={height} onZoom={setZoomed} controlsBottom={ins.bottom + 24}>
            {baseSource ? (
              <View style={{ width, height, justifyContent: "center" }}>
                <Image source={baseSource as any} resizeMode="contain" style={{ width, height }} accessibilityLabel={`Photo of ${fish.name}`} />
                {large ? (
                  <Image source={{ uri: large }} resizeMode="contain" onLoad={() => setLargeShown(true)}
                    style={{ position: "absolute", left: 0, top: 0, width, height, opacity: largeShown ? 1 : 0 }} />
                ) : null}
              </View>
            ) : (
              <View style={{ width, height, alignItems: "center", justifyContent: "center" }}>
                <CritterArt art={fish.art} width={Math.round(width * 0.7)} />
              </View>
            )}
          </Zoomable>
        </Animated.View>

        {/* 2. Details sheet that rises over the photo; at least a screen tall so it can cover it */}
        <RevealCtx.Provider value={env}>
          <View style={{ minHeight: height, backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12, paddingHorizontal: 20, paddingBottom: ins.bottom + 40, gap: 28, marginTop: -2 }}>
            <View style={{ alignSelf: "center", width: 44, height: 5, borderRadius: 3, backgroundColor: C.line2 }} />

            <Section style={{ gap: 10 }}>
              <Pop><Text style={[T.h1, { fontSize: 32, lineHeight: 38 }]}>{fish.name}</Text></Pop>
              {info ? <Pop step={1}><Text style={[T.body2, { fontStyle: "italic" }]}>{info.sci}</Text></Pop> : null}
              <Pop step={2} style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {fish.own ? <Badge text="Your photo" tone="cyan" /> : null}
                {(fish.extra || []).map((x) => <Badge key={x.label} text={x.label} tone={x.tone || "tert"} />)}
                {info ? <Badge text={`Care: ${info.care}`} tone={careTone} dot /> : null}
              </Pop>
            </Section>

            {fish.mine ? <Section><Pop><YourFish r={fish.mine} /></Pop></Section> : null}

            {glance.length ? (
              <Section style={{ gap: 12 }}>
                <Pop><Text style={T.label}>At a glance</Text></Pop>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                  {glance.map(([icon, k, v], i) => (
                    <Pop key={k} step={i} style={{ flexBasis: "47%", flexGrow: 1 }}>
                      <View style={{ padding: 14, gap: 8, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass, minHeight: 104 }}>
                        <Icon name={icon} size={22} color={C.primary} />
                        <Text style={T.label}>{k}</Text>
                        <Text style={[T.h3, { fontSize: 17 }]}>{v}</Text>
                      </View>
                    </Pop>
                  ))}
                </View>
              </Section>
            ) : null}

            {info ? (
              <Section style={{ gap: 10 }}>
                <Pop><Text style={T.label}>About</Text></Pop>
                <Pop step={1}><Text style={[T.body, { fontSize: 16, lineHeight: 25 }]}>{info.about}</Text></Pop>
              </Section>
            ) : null}

            {needRows.length ? (
              <Section style={{ gap: 4 }}>
                <Pop><Text style={[T.label, { marginBottom: 8 }]}>What it needs</Text></Pop>
                {needRows.map(([icon, k, v], i) => (
                  <Pop key={k} step={i + 1}>
                    <View style={{ flexDirection: "row", gap: 14, alignItems: "center", paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: C.hair }}>
                      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: C.primaryTint }}>
                        <Icon name={icon} size={20} color={C.primary} />
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={T.small}>{k}</Text>
                        <Text style={[T.body, { fontFamily: F.body500 }]}>{v}</Text>
                      </View>
                    </View>
                  </Pop>
                ))}
              </Section>
            ) : null}

            <Section style={{ gap: 16 }}>
              {credit ? (
                <Pop>
                  <Press scaleTo={0.99} accessibilityRole="link" onPress={() => { if (credit.url.startsWith("https://")) Linking.openURL(credit.url).catch(() => {}); }}>
                    <Text style={[T.small, { fontSize: 11 }]}>Photo: {credit.who}, {credit.lic}, via {credit.site}. Tap to see the original.</Text>
                  </Press>
                </Pop>
              ) : null}
              <Pop step={1}>
                <Press onPress={() => scrollRef.current?.scrollTo({ y: 0, animated: true })} accessibilityLabel="Back to the photo"
                  style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, borderRadius: R.sm, borderWidth: 1, borderColor: C.line }}>
                  <Icon name="up" size={18} color={C.primary} />
                  <Text style={{ fontFamily: F.body600, fontSize: 15, color: C.primary }}>Back to the photo</Text>
                </Press>
              </Pop>
            </Section>
          </View>
        </RevealCtx.Provider>
      </Animated.ScrollView>

      {/* Name over the photo and the scroll cue; fade away as soon as you scroll */}
      {!zoomed ? (
        <Animated.View pointerEvents="box-none" style={[{ position: "absolute", left: 0, right: 0, bottom: 0 }, titleFade]}>
          <LinearGradient pointerEvents="none" colors={[DARK.shade, DARK.shadeEnd]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 260 }} />
          <View pointerEvents="box-none" style={{ paddingHorizontal: 20, paddingRight: 140, paddingBottom: ins.bottom + 22, gap: 4 }}>
            <Animated.Text entering={FadeIn.delay(150).duration(500)} style={{ fontFamily: F.head700, fontSize: 34, lineHeight: 40, color: DARK.ink }}>{fish.name}</Animated.Text>
            {info ? <Animated.Text entering={FadeIn.delay(300).duration(500)} style={{ fontFamily: F.body, fontStyle: "italic", fontSize: 15, color: DARK.soft }}>{info.sci}</Animated.Text> : null}
            <Press onPress={() => scrollRef.current?.scrollTo({ y: height * 0.92, animated: true })} accessibilityLabel="Show details"
              style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginTop: 10, minHeight: 40 }}>
              <Animated.View style={nudgeStyle}><Icon name="down" size={18} color={DARK.ink} width={2.2} /></Animated.View>
              <Text style={{ fontFamily: F.body500, fontSize: 14, color: DARK.ink }}>Scroll for details</Text>
            </Press>
          </View>
        </Animated.View>
      ) : null}

      {/* Slim name bar once the details cover the screen */}
      <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, top: 0, paddingTop: ins.top + 10, paddingBottom: 12, paddingHorizontal: 20, paddingRight: 80, backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: C.hair }, bar]}>
        <Text style={T.h3} numberOfLines={1}>{fish.name}</Text>
      </Animated.View>

      {zoomed ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} pointerEvents="none" style={{ position: "absolute", top: ins.top + 18, left: 20, backgroundColor: DARK.chip, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Text style={{ fontFamily: F.body500, fontSize: 12, color: DARK.ink }}>Zoomed in · double-tap or − to zoom out</Text>
        </Animated.View>
      ) : null}

      <Press onPress={onClose} accessibilityLabel="Close photo"
        style={{ position: "absolute", top: ins.top + 8, right: 16, width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: DARK.chip, borderWidth: 1, borderColor: DARK.chipLine }}>
        <Icon name="close" size={20} color="#FFFFFF" width={2} />
      </Press>
    </View>
  );
}
