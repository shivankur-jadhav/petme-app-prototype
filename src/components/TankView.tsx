// The customer's tank, drawn as a real open-top aquarium (no lid): clear glass with reflections and a
// base trim. Inside it plays the customer's own tank video on a silent loop, shows their photo with a
// slow drift. Without either, a drawing of their own tank and livestock (TankScene) with a small
// "Record a video" bar. Over all of these, gentle water life: light sweeping through the water, the hood light
// breathing, and a few bubbles rising up the glass. Until one is added, the empty tank asks the
// customer to film theirs.
// The tank is underwater art, so it stays dark in both themes.
import React, { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View, ViewStyle } from "react-native";
import Animated, { Easing, FadeIn, interpolate, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";

type Transform = NonNullable<ViewStyle["transform"]>;
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer } from "expo-video";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { Icon } from "./Icon";
import { Btn, Press } from "./ui";
import { useMediaUri } from "../webMedia";
import { F } from "../theme";
import { Critter, SizeId, TankMedia, TankType, fmtDate, iso } from "../data";
import { TankScene } from "./TankScene";

const TANK = {
  frame: "#0a1424",
  lip: "#16243a",
  light: "rgba(125,211,252,0.95)",
  lightFade: "rgba(125,211,252,0)",
  glow: "rgba(186,230,253,0.20)",
  glowFade: "rgba(186,230,253,0)",
  shine: "rgba(255,255,255,0.08)",
  shineFade: "rgba(255,255,255,0)",
  edge: "rgba(186,230,253,0.22)",
  shade: "rgba(6,20,38,0.6)",
  shadeFade: "rgba(6,20,38,0)",
  pill: "rgba(6,20,38,0.72)",
  pillText: "#E2F2FF",
  frost: "rgba(6,20,38,0.78)",
  pillSub: "rgba(226,242,255,0.75)",
  water: ["#0f3a5c", "#0a2a45", "#071d33"] as const,
  sweep: "rgba(224,242,254,0.13)",
  film: "rgba(0,210,211,0.92)",
  filmText: "#061426",
  sweep2: "rgba(186,230,253,0.09)",
  surface: "rgba(224,242,254,0.35)",
  speck: "rgba(224,242,254,0.9)",
  bubble: "rgba(224,242,254,0.75)",
  bubbleFill: "rgba(224,242,254,0.12)",
  ring: "rgba(186,230,253,0.35)",
};

/**
 * Water life: makes the tank feel alive, over the customer's video or photo and in the empty tank.
 * A rippling surface, two light bands drifting at different speeds, the hood light breathing,
 * bubbles rising up the glass and a few specks floating in the water. All on the UI thread; it
 * stands still when the phone has Reduce Motion on (Reanimated's default).
 */
function WaterLife({ height }: { height: number }) {
  const [w, setW] = useState(0);
  const sweep = useSharedValue(0);
  const sweep2 = useSharedValue(0);
  const glow = useSharedValue(0.6);
  const wave = useSharedValue(0);
  useEffect(() => {
    sweep.value = withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true);
    sweep2.value = withDelay(1200, withRepeat(withTiming(1, { duration: 13000, easing: Easing.inOut(Easing.sin) }), -1, true));
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 2800 }), withTiming(0.55, { duration: 2800 })), -1);
    wave.value = withRepeat(withTiming(1, { duration: 4200, easing: Easing.linear }), -1, false);
  }, []);
  const band = useAnimatedStyle(() => ({ transform: [{ translateX: -w * 0.6 + sweep.value * w * 1.2 }, { rotate: "18deg" }] as Transform }));
  const band2 = useAnimatedStyle(() => ({ transform: [{ translateX: w * 0.7 - sweep2.value * w * 1.1 }, { rotate: "-12deg" }] as Transform }));
  const top = useAnimatedStyle(() => ({ opacity: glow.value }));
  const surface = useAnimatedStyle(() => ({ transform: [{ translateX: -wave.value * 80 }] as Transform }));
  // one wave period is 80 points, so sliding by 80 loops seamlessly
  const ripple = w ? "M0 6" + " q20 -5 40 0 t40 0".repeat(Math.ceil((w + 80) / 80)) : "";
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, height: height * 0.4 }, top]}>
        <LinearGradient colors={[TANK.glow, TANK.glowFade]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {w ? (
        <>
          <Animated.View style={[{ position: "absolute", top: -height * 0.3, width: w * 0.35, height: height * 1.6 }, band]}>
            <LinearGradient colors={[TANK.shineFade, TANK.sweep, TANK.shineFade]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View style={[{ position: "absolute", top: -height * 0.3, width: w * 0.22, height: height * 1.6 }, band2]}>
            <LinearGradient colors={[TANK.shineFade, TANK.sweep2, TANK.shineFade]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <Animated.View style={[{ position: "absolute", left: 0, top: 0, width: w + 80, height: 12 }, surface]}>
            <Svg width={w + 80} height={12}><Path d={ripple} stroke={TANK.surface} strokeWidth={1.4} fill="none" /></Svg>
          </Animated.View>
          {[0.86, 0.9, 0.12].map((x, i) => <Bubble key={i} x={w * x + (i === 1 ? 6 : 0)} delay={i * 1500} rise={height - 24} size={i === 1 ? 4 : 6} />)}
          {[[0.22, 0.55], [0.4, 0.3], [0.58, 0.7], [0.7, 0.42], [0.32, 0.82]].map(([x, y], i) => <Speck key={i} x={w * x} y={height * y} delay={i * 700} />)}
        </>
      ) : null}
    </View>
  );
}

/** A tiny speck drifting slowly in the water. */
function Speck({ x, y, delay }: { x: number; y: number; delay: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, []);
  const a = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.5, 1], [0.15, 0.55, 0.15]),
    transform: [{ translateY: -p.value * 14 }, { translateX: Math.sin(p.value * 3.1) * 6 }] as Transform,
  }));
  return <Animated.View style={[{ position: "absolute", left: x, top: y, width: 2.5, height: 2.5, borderRadius: 2, backgroundColor: TANK.speck }, a]} />;
}

function Bubble({ x, delay, rise, size }: { x: number; delay: number; rise: number; size: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 4600, easing: Easing.in(Easing.quad) }), -1, false));
  }, []);
  const a = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.1, 0.8, 1], [0, 0.85, 0.6, 0]),
    transform: [{ translateY: -p.value * rise }, { translateX: Math.sin(p.value * 12) * 3 }, { scale: 0.7 + p.value * 0.5 }] as Transform,
  }));
  return <Animated.View style={[{ position: "absolute", left: x, bottom: 10, width: size, height: size, borderRadius: size, borderWidth: 1, borderColor: TANK.bubble, backgroundColor: TANK.bubbleFill }, a]} />;
}

/** Small picture of a tank for lists: its photo, a tiny live loop of its video, or the tank icon. */
export function TankThumb({ media, size = 40, active, fallback }: { media?: TankMedia; size?: number; active?: boolean; fallback: React.ReactNode }) {
  const uri = useMediaUri(media?.uri);
  return (
    <View style={{ width: size, height: size, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: TANK.frame, borderWidth: active ? 1.5 : 0, borderColor: TANK.light }}>
      {media && uri ? (media.kind === "video" ? <ThumbVideo uri={uri} size={size} /> : <Image source={{ uri }} style={{ width: size, height: size }} resizeMode="cover" />) : fallback}
    </View>
  );
}
function ThumbVideo({ uri, size }: { uri: string; size: number }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <VideoView player={player} style={{ width: size, height: size }} contentFit="cover" nativeControls={false} />;
}

function LoopVideo({ uri, height }: { uri: string; height: number }) {
  const ref = useRef<VideoView>(null);
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return (
    <Animated.View entering={FadeIn.duration(500)} style={{ height }}>
      <VideoView
        ref={ref}
        player={player}
        style={{ width: "100%", height }}
        contentFit="cover"
        nativeControls={false}
        fullscreenOptions={{ enable: true }}
        allowsPictureInPicture={false}
      />
      <Press
        onPress={() => { ref.current?.enterFullscreen().catch(() => {}); }}
        accessibilityLabel="Watch full screen"
        style={[s.pill, { position: "absolute", right: 10, bottom: 10 }]}
      >
        <Icon name="expand" size={14} color={TANK.pillText} width={2} />
        <Text style={s.pillText}>Full screen</Text>
      </Press>
    </Animated.View>
  );
}

function DriftPhoto({ uri, height }: { uri: string; height: number }) {
  const z = useSharedValue(1);
  useEffect(() => {
    z.value = withRepeat(withTiming(1.08, { duration: 9000, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, []);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: z.value }] }));
  return <Animated.Image entering={FadeIn.duration(500)} source={{ uri }} resizeMode="cover" style={[{ width: "100%", height }, a]} />;
}

/**
 * The tank before the customer has filmed it: a drawing of their own tank (scenery for its type,
 * their livestock swimming), the water life on top, and a small "Film your tank" pill in the
 * top-right corner (open water, so it never covers the animals resting on the bottom).
 */
/** Feeding and the tank light for the drawn tank (the buttons sit below the tank, on the Tanks screen). */
export type TankPlay = { feedAt?: number; night?: boolean; onFeed?: () => void; onLight?: () => void; look?: "playful" | "classic" };

/** Playful icons for the tank buttons (fixed colours: the tank is always dark). */
function FoodJar() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24">
      <Rect x={6} y={8} width={11} height={13} rx={3} fill="#7DD3FC" opacity={0.35} stroke="#BAE6FD" strokeWidth={1.4} />
      <Rect x={5} y={4.5} width={13} height={4} rx={1.5} fill="#F472B6" />
      <Circle cx={9.5} cy={14} r={1.6} fill="#FB923C" />
      <Circle cx={13.5} cy={16.5} r={1.4} fill="#FACC15" />
      <Circle cx={12} cy={12} r={1.1} fill="#34D399" />
      <Circle cx={20.5} cy={10} r={1.1} fill="#FB923C" />
      <Circle cx={21.5} cy={14} r={0.9} fill="#FACC15" />
    </Svg>
  );
}
function HappySun() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24">
      <Path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="#FDE047" strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={12} cy={12} r={5.6} fill="#FACC15" />
      <Circle cx={10} cy={11.2} r={0.8} fill="#78350F" />
      <Circle cx={14} cy={11.2} r={0.8} fill="#78350F" />
      <Path d="M9.8 13.6c1.2 1.3 3.2 1.3 4.4 0" stroke="#78350F" strokeWidth={1.1} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
function MoonStars() {
  return (
    <Svg width={13} height={13} viewBox="0 0 24 24">
      <Path d="M17 15.5A7 7 0 1 1 9.5 6a5.5 5.5 0 0 0 7.5 9.5z" fill="#C4B5FD" />
      <Path d="M18.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" fill="#FDE68A" />
      <Circle cx={20.5} cy={10} r={0.9} fill="#FDE68A" />
    </Svg>
  );
}

function DrawnTank({ type, size, stock, height, onAdd, busy, onFish, play }: { type: TankType; size?: SizeId; stock?: Critter[]; height: number; onAdd?: (source: "camera" | "library") => void; busy?: boolean; onFish?: (c: Critter) => void; play?: TankPlay }) {
  return (
    <View style={{ height }}>
      <TankScene type={type} size={size} stock={stock} height={height} onFish={onFish} feedAt={play?.feedAt} night={play?.night} />
      <WaterLife height={height} />
      {onAdd ? (
        <Press onPress={() => onAdd("camera")} disabled={busy} accessibilityRole="button" accessibilityLabel="Record a video of your tank" style={s.filmPill}>
          <Icon name="camera" size={15} color={TANK.filmText} width={2} />
          <Text style={s.filmText}>Film your tank</Text>
        </Press>
      ) : null}
      {play?.onFeed ? (
        // Small feed and light pills at the bottom left of the tank. Two looks to compare (Profile → Appearance → Tank buttons):
        // "playful" (colourful food jar, smiling sun, moon with stars) and "classic" (plain line icons).
        <View pointerEvents="box-none" style={s.play}>
          <Press onPress={play.onFeed} accessibilityRole="button" accessibilityLabel="Feed the fish" style={[s.playBtn, play.look === "playful" && s.playBtnFun]}>
            {play.look === "playful" ? <FoodJar /> : <Icon name="food" size={12} color={TANK.pillText} width={2} />}
            <Text style={s.playText}>Feed</Text>
          </Press>
          <Press onPress={play.onLight} accessibilityRole="switch" accessibilityState={{ checked: !play.night }} accessibilityLabel={play.night ? "Turn the tank light on" : "Turn the tank light off"} style={[s.playBtn, play.look === "playful" && s.playBtnFun]}>
            {play.look === "playful" ? (play.night ? <MoonStars /> : <HappySun />) : <Icon name={play.night ? "moon" : "sun"} size={12} color={TANK.pillText} width={2} />}
            {play.look === "playful" ? <Text style={s.playText}>{play.night ? "Night" : "Day"}</Text> : null}
          </Press>
        </View>
      ) : null}
    </View>
  );
}

/** Small dark label that sits on the glass, e.g. "Your video · Nov 20". */
export function TankPill({ text, icon }: { text: string; icon?: string }) {
  return (
    <View style={s.pill}>
      {icon ? <Icon name={icon} size={13} color={TANK.pillText} width={2} /> : null}
      <Text style={s.pillText} numberOfLines={1}>{text}</Text>
    </View>
  );
}

export const mediaCaption = (m: TankMedia) =>
  `${m.by === "technician" ? "Recorded at your visit" : "Your " + (m.kind === "video" ? "video" : "photo")} · ${fmtDate(iso(new Date(m.addedAt)), false)}`;

export function TankView({
  type, size, stock, media, height = 210, tags, footer, onAdd, busy, onFish, play,
}: { type: TankType; size?: SizeId; stock?: Critter[]; onFish?: (c: Critter) => void; media?: TankMedia; height?: number; tags?: React.ReactNode; footer?: React.ReactNode; onAdd?: (source: "camera" | "library") => void; busy?: boolean; play?: TankPlay }) {
  const uri = useMediaUri(media?.uri); // on the web, saved files are looked up in the browser's storage
  return (
    <View style={s.tank}>
      <View style={[s.glass, { height }]}>
        {media?.kind === "video" && uri ? (
          <LoopVideo key={uri} uri={uri} height={height} />
        ) : media?.kind === "image" && uri ? (
          <DriftPhoto key={uri} uri={uri} height={height} />
        ) : (
          <DrawnTank type={type} size={size} stock={stock} height={height} onAdd={onAdd} busy={busy} onFish={onFish} play={play} />
        )}
        {/* light falling from the hood (alive when there is a video or photo), a diagonal reflection on the glass, and the glass edges */}
        {media && uri ? <WaterLife height={height} /> : null}
        <LinearGradient pointerEvents="none" colors={[TANK.shineFade, TANK.shine, TANK.shineFade]} locations={[0.3, 0.45, 0.6]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.fill} />
        {media ? <LinearGradient pointerEvents="none" colors={[TANK.shade, TANK.shadeFade]} style={[s.fill, { height: 64 }]} /> : null}
        <View pointerEvents="none" style={s.edges} />
        {tags ? <View pointerEvents="box-none" style={[s.tags, !(media && uri) && s.tagsLeft]}>{tags}</View> : null}
        {footer ? <View pointerEvents="box-none" style={s.footer}>{footer}</View> : null}
      </View>
      <View style={s.trim} />
    </View>
  );
}

const s = StyleSheet.create({
  tank: { backgroundColor: TANK.frame, borderTopLeftRadius: 8, borderTopRightRadius: 8, overflow: "hidden" },
  glass: { overflow: "hidden", marginHorizontal: 6 },
  fill: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0 },
  edges: { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderLeftWidth: 1, borderRightWidth: 1, borderTopWidth: 1, borderColor: TANK.edge },
  trim: { height: 8, backgroundColor: TANK.frame, borderTopWidth: 2, borderTopColor: TANK.lip },
  tags: { position: "absolute", top: 10, left: 10, right: 10, flexDirection: "row", justifyContent: "space-between", gap: 8 },
  footer: { position: "absolute", left: 10, bottom: 10, right: 120 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: TANK.pill, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  pillText: { fontFamily: F.body500, fontSize: 12, color: TANK.pillText, flexShrink: 1 },
  tagsLeft: { justifyContent: "flex-start", right: 150 },
  filmPill: { position: "absolute", top: 8, right: 10, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: TANK.film, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  filmText: { fontFamily: F.body600, fontSize: 13, color: TANK.filmText },
  play: { position: "absolute", bottom: 8, left: 10, flexDirection: "row", gap: 5 },
  playBtn: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 24, paddingHorizontal: 8, borderRadius: 999, backgroundColor: TANK.pill },
  playText: { fontFamily: F.body500, fontSize: 10.5, color: TANK.pillText },
  playBtnFun: { backgroundColor: TANK.frost, borderWidth: 1, borderColor: TANK.edge },
});
