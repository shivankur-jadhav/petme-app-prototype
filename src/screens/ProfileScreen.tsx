import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, SlideInRight, SlideOutRight, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { A, C, F, R, T, ThemePref, themed } from "../theme";
import Svg, { Path } from "react-native-svg";
import { Icon } from "../components/Icon";
import { Badge, Btn, Check, Chips, Field, Label, Panel, Press, SecHeader, Segmented, enter, haptic } from "../components/ui";
import { TabId } from "../components/visuals";
import { useStore } from "../store";
import { CITIES, HOME_TYPES, PLANS, Profile, SIZES, TYPES, by, initials, money0, paidSoFar, phoneOk, planMonthly, referralCode, validEmail, validPostal, CarePlan, HomeType, PlanId } from "../data";

// Field is built for rows (flex: 1). Fields stacked straight in a panel size to their content instead.
const COL = { flexGrow: 0, flexShrink: 0, flexBasis: "auto" } as const;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function ProfileScreen({ onClose, go }: { onClose: () => void; go: (t: TabId) => void }) {
  const { profile, setProfile, bookings, tank, toast, themePref, setThemePref, access, setAccess, setHelpOpen } = useStore();
  const ins = useSafeAreaInsets();
  const [d, setD] = useState<Profile>(profile);
  const [err, setErr] = useState("");
  const set = (p: Partial<Profile>) => { setD((prev) => ({ ...prev, ...p })); setErr(""); };
  const dirty = (Object.keys(d) as (keyof Profile)[]).some((k) => k !== "since" && k !== "plan" && k !== "pay" && k !== "account" && k !== "tankButtons" && d[k] !== profile[k]);
  // Care plan and referral save right away (not with the Save button).
  const setPlan = (plan: CarePlan | undefined, msg: string) => { setProfile({ plan }); setD((x) => ({ ...x, plan })); haptic.success(); toast(msg); };
  const plan = profile.plan;
  // How the customer uses the app: an account (phone or email, saved on this phone for now), Google (needs the backend), or as a guest.
  const [signing, setSigning] = useState(false);
  const setAccount = (account: Profile["account"], msg: string) => { setProfile({ account }); setD((x) => ({ ...x, account })); setSigning(false); haptic.success(); toast(msg); };
  const createAccount = () => {
    if (!d.name.trim()) return fail("Add your name to create your account.");
    if (!phoneOk(d.phone) && !validEmail(d.email)) return fail("Add a phone number or an email address.");
    if (d.email.trim() && !validEmail(d.email)) return fail("Check the email address.");
    setProfile({ name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), account: "phone" }); setD((x) => ({ ...x, account: "phone" }));
    setSigning(false); setErr(""); haptic.success(); toast(`Welcome, ${d.name.trim().split(/\s+/)[0]}. Your account is set up.`);
  };
  const code = profile.referral || referralCode(d.name);
  const share = async () => {
    haptic.soft();
    const message = `I use PetMe for my aquarium. Book your first visit with my code ${code} and we both get $20 off.`;
    try {
      if (Platform.OS === "web" && !(globalThis as any).navigator?.share) throw new Error("no share");
      await Share.share({ message });
    } catch {
      try { await (globalThis as any).navigator?.clipboard?.writeText(message); toast(`Copied: your code is ${code}.`); } catch { toast(`Your code is ${code}.`); }
    }
    if (!profile.referral) setProfile({ referral: code });
  };

  const real = bookings.filter((b) => !b.example);
  const done = real.filter((b) => b.status === "done").length;
  const upcoming = real.filter((b) => b.status === "new" || b.status === "confirmed").length;
  const paid = real.reduce((s, b) => s + paidSoFar(b), 0);
  const first = Math.min(profile.since || Infinity, ...real.map((b) => b.createdAt || Infinity));
  const since = Number.isFinite(first) ? `Customer since ${MON[new Date(first).getMonth()]} ${new Date(first).getFullYear()}` : "New customer";

  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fail = (msg: string) => {
    setErr(msg); haptic.error();
    shake.value = withSequence(withTiming(-8, { duration: 50 }), withRepeat(withTiming(8, { duration: 80 }), 4, true), withTiming(0, { duration: 50 }));
  };
  const save = () => {
    if (d.phone.trim() && !phoneOk(d.phone)) return fail("That phone number looks too short.");
    if (d.email.trim() && !validEmail(d.email)) return fail("Check the email address.");
    if (d.postal.trim() && !validPostal(d.postal)) return fail("Postal codes look like M5V 2T6.");
    const clean = { ...d, name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), street: d.street.trim(), unit: d.unit.trim(), postal: d.postal.trim().toUpperCase(), access: d.access.trim() };
    setProfile(clean); setD(clean);
    haptic.success(); toast("Profile saved.");
  };

  const mono = initials(d.name);
  return (
    <Animated.View entering={SlideInRight.springify().damping(22).stiffness(200)} exiting={SlideOutRight.duration(220)} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ paddingTop: ins.top + 10, paddingHorizontal: 16, paddingBottom: ins.bottom + 112, gap: 16 }}
          keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Press onPress={onClose} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 }} accessibilityLabel="Back">
              <Icon name="back" size={18} color={C.primary} /><Text style={{ color: C.primary, fontFamily: F.body500, fontSize: 15 }}>Back</Text>
            </Press>
            {profile.since ? <Badge text="Saved" tone="cyan" /> : <Badge text="Not set up" tone="slate" dashed />}
          </View>

          <Animated.View entering={enter(0)} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={s.avatar}>
              {mono
                ? <Animated.Text key={mono} entering={FadeIn.duration(200)} style={{ fontFamily: F.head700, fontSize: 24, color: C.primaryHi }}>{mono}</Animated.Text>
                : <Icon name="user" size={28} color={C.primary} />}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Label color={C.primary}>Your profile</Label>
              <Text style={T.h1} numberOfLines={1}>{d.name.trim() || "Add your name"}</Text>
              <Text style={T.small}>{since}</Text>
            </View>
          </Animated.View>

          <Panel index={1}>
            {profile.account && !signing ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: C.primaryTint }}>
                  <Icon name={profile.account === "guest" ? "user" : "lock"} size={18} color={C.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={T.h3}>{profile.account === "guest" ? "Using PetMe as a guest" : "Your PetMe account"}</Text>
                  <Text style={T.small} numberOfLines={1}>{profile.account === "guest" ? "Sign in to keep your tanks and visits if you change phones." : profile.phone || profile.email}</Text>
                </View>
                {profile.account === "guest"
                  ? <Btn small kind="soft" label="Sign in" onPress={() => { haptic.tap(); setSigning(true); }} />
                  : <Btn small kind="plain" label="Sign out" confirm="Tap again to sign out" onPress={() => setAccount(undefined, "Signed out. Your details stay on this phone.")} />}
              </View>
            ) : (
              <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
                <SecHeader title="Sign in to PetMe" icon="user" />
                <Text style={T.small}>Keep your tanks, visits and reports in one place.</Text>
                <Press onPress={() => { haptic.tap(); toast("Google sign-in is coming soon. Use your phone or email for now."); }} accessibilityRole="button" accessibilityLabel="Continue with Google" style={s.auth}>
                  <GoogleMark />
                  <Text style={s.authText}>Continue with Google</Text>
                  <Badge text="Soon" tone="slate" />
                </Press>
                <Press onPress={() => { haptic.tap(); setSigning(!signing || !!profile.account); }} accessibilityRole="button" accessibilityLabel="Sign in with phone or email" style={s.auth}>
                  <Icon name="phone" size={18} color={C.primary} />
                  <Text style={s.authText}>Sign in with phone or email</Text>
                </Press>
                {signing ? (
                  <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
                    <Field label="Name" value={d.name} onChangeText={(v) => set({ name: v })} autoComplete="name" textContentType="name" placeholder="Your name" style={COL} />
                    <Field label="Phone number" value={d.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="416 555 0123" style={COL} />
                    <Field label="Email (optional)" value={d.email} onChangeText={(v) => set({ email: v })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" placeholder="you@email.com" style={COL} />
                    <Btn label="Continue" kind="soft" icon="check" onPress={createAccount} />
                    <Text style={T.small}>Prototype: your account is kept on this phone. Text-message codes come with the PetMe server.</Text>
                  </Animated.View>
                ) : null}
                {profile.account !== "guest" ? (
                  <Btn kind="plain" label="Continue as a guest" onPress={() => setAccount("guest", "You're using PetMe as a guest.")} />
                ) : (
                  <Btn kind="plain" label="Not now" onPress={() => { haptic.tap(); setSigning(false); }} />
                )}
              </Animated.View>
            )}
          </Panel>

          <Animated.View entering={enter(1)} style={{ flexDirection: "row", gap: 10 }}>
            {[[String(done), "Visits done"], [String(upcoming), "Upcoming"], [money0(paid), "Paid so far"]].map(([v, l]) => (
              <View key={l} style={s.stat}>
                <Animated.Text key={v} entering={FadeIn.duration(300)} style={{ fontFamily: F.head700, fontSize: 22, color: C.primaryHi }}>{v}</Animated.Text>
                <Text style={T.small}>{l}</Text>
              </View>
            ))}
          </Animated.View>

          <Panel index={2}>
            <SecHeader title="Contact" icon="user" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Field label="Name" value={d.name} onChangeText={(v) => set({ name: v })} autoComplete="name" textContentType="name" placeholder="Your name" />
              <Field label="Phone number" value={d.phone} onChangeText={(v) => set({ phone: v })} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="416 555 0123" />
            </View>
            <Field label="Email" value={d.email} onChangeText={(v) => set({ email: v })} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="For visit reports and receipts" style={COL} />
          </Panel>

          <Panel index={3}>
            <SecHeader title="Service address" icon="pin" right={<Label>Used for bookings</Label>} />
            <Field label="Street address" value={d.street} onChangeText={(v) => set({ street: v })} autoComplete="street-address" textContentType="streetAddressLine1" placeholder="123 Queen St W" style={COL} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <Field label="Unit" value={d.unit} onChangeText={(v) => set({ unit: v })} placeholder="Optional" style={{ minWidth: 100 }} />
              <Field label="Postal code" value={d.postal} onChangeText={(v) => set({ postal: v })} autoCapitalize="characters" autoComplete="postal-code" textContentType="postalCode" placeholder="M5V 2T6" style={{ minWidth: 100 }} />
            </View>
            <Label>City</Label>
            <Chips items={Object.keys(CITIES).map((c) => ({ id: c, label: c }))} value={d.city} onChange={(v) => set({ city: v })} />
            <Field label="Access notes" value={d.access} onChangeText={(v) => set({ access: v })} multiline placeholder="Buzzer code, parking, stairs, pets at home..." style={COL} />
          </Panel>

          <Panel index={3}>
            <SecHeader title="Building" icon="building" right={<Label>Shown to your technician</Label>} />
            <Segmented<HomeType> items={HOME_TYPES.map((h) => ({ id: h.id, label: h.id === "condo" ? "Condo" : h.name }))} value={d.home} onChange={(v) => set({ home: v })} />
            {d.home !== "house" ? (
              <Animated.View entering={FadeIn.duration(200)} style={{ gap: 12 }}>
                <Check label="The service elevator must be booked ahead" value={d.elevator} onChange={(v) => set({ elevator: v })} />
                <Field label="Parking or loading" value={d.parking} onChangeText={(v) => set({ parking: v })} placeholder="Visitor parking P1, loading dock on the side street..." style={COL} />
                <Field label="Concierge or front desk" value={d.concierge} onChangeText={(v) => set({ concierge: v })} placeholder="Name and hours, or phone" style={COL} />
                <Field label="Building manager email" value={d.manager} onChangeText={(v) => set({ manager: v })} keyboardType="email-address" autoCapitalize="none" placeholder="For our certificate of insurance" style={COL} />
                <Text style={T.small}>Many condos ask for a contractor's certificate of insurance. You can ask us to send it when you book.</Text>
              </Animated.View>
            ) : null}
          </Panel>

          <Panel index={4}>
            <SecHeader title="Care plan" icon="cal" right={plan ? <Badge text={plan.paused ? "Paused" : "Active"} tone={plan.paused ? "slate" : "ok"} dot pulse={!plan.paused} /> : <Label>For {tank.name}</Label>} />
            {PLANS.map((p) => {
              const on = plan?.id === p.id;
              return (
                <Press key={p.id} scaleTo={0.985} onPress={() => { if (!on) setPlan({ id: p.id, since: Date.now(), paused: false, skipNext: false }, `${p.name} chosen. We'll confirm your first visit.`); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  style={{ gap: 6, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.sel : C.sLow }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <View style={{ flex: 1 }}><Text style={T.h3}>{p.name}</Text><Text style={T.small}>{p.sub}</Text></View>
                    <Text style={{ fontFamily: F.head700, fontSize: 17, color: C.ink }}>~{money0(planMonthly(p.id, tank, profile.city, profile.postal))}<Text style={T.small}>/mo</Text></Text>
                  </View>
                  {on || !plan ? p.perks.map((k) => (
                    <View key={k} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="check" size={13} color={C.ok} width={2.4} /><Text style={T.body2}>{k}</Text></View>
                  )) : null}
                </Press>
              );
            })}
            {plan ? (
              <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
                <Check label="Skip my next visit" value={plan.skipNext} onChange={(v) => setPlan({ ...plan, skipNext: v }, v ? "Next visit skipped. The one after stays booked." : "Next visit back on.")} />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Btn small kind="sec" icon={plan.paused ? "check" : "clock"} label={plan.paused ? "Resume plan" : "Pause plan"} onPress={() => setPlan({ ...plan, paused: !plan.paused }, plan.paused ? "Plan resumed." : "Plan paused. Resume any time.")} />
                  <Btn small kind="danger" label="End plan" confirm="Tap again to end your plan" onPress={() => setPlan(undefined, "Plan ended.")} />
                </View>
              </Animated.View>
            ) : null}
            <Text style={T.small}>Prices include HST and travel to your address. Pause, skip or end any time. Nothing is charged in this prototype.</Text>
          </Panel>

          <Panel index={4}>
            <SecHeader title="Give $20, get $20" icon="gift" />
            <Text style={T.body2}>Share your code with a friend who keeps fish. They get $20 off their first visit, and you get $20 off your next one.</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderRadius: R.md, borderWidth: 1, borderStyle: "dashed", borderColor: C.primary, backgroundColor: C.primaryTint }}>
                <Label>Your code</Label>
                <Text style={{ fontFamily: F.mono, fontSize: 20, color: C.ink, letterSpacing: 2 }}>{code}</Text>
              </View>
              <Btn icon="share" label="Share" onPress={share} />
            </View>
          </Panel>

          <Panel index={4}>
            <SecHeader title="Notifications" icon="signal" />
            <Check label="Text me when the technician is 15 minutes away" value={d.smsEta} onChange={(v) => set({ smsEta: v })} />
            <Check label="Remind me the day before a visit" value={d.reminders} onChange={(v) => set({ reminders: v })} />
          </Panel>

          <Panel index={5}>
            <SecHeader title="Help & support" icon="help" right={<Badge text="24/7" tone="ok" dot />} />
            <Text style={T.small}>Chat, call or email us any time. Also: about PetMe, reviews, questions and careers.</Text>
            <Btn small kind="sec" icon="chat" label="Open help & contact" onPress={() => { onClose(); setHelpOpen(true); }} />
          </Panel>

          <Panel index={5}>
            <SecHeader title="Appearance" icon="sun" right={<Label>Saved right away</Label>} />
            <Segmented<ThemePref> items={[{ id: "system", label: "System", sub: "Match phone" }, { id: "light", label: "Light" }, { id: "dark", label: "Dark" }]} value={themePref} onChange={setThemePref} />
            <Label>Tank buttons</Label>
            <Segmented<"playful" | "classic"> items={[{ id: "playful", label: "Playful", sub: "Colourful" }, { id: "classic", label: "Classic", sub: "Simple lines" }]} value={profile.tankButtons || "playful"}
              onChange={(v) => { setProfile({ tankButtons: v }); setD((x) => ({ ...x, tankButtons: v })); }} />
          </Panel>

          <Panel index={6}>
            <SecHeader title="Accessibility" icon="user" right={<Label>Saved right away</Label>} />
            <Check label="Larger buttons and touch areas" value={access.big} onChange={(v) => setAccess({ big: v })} />
            <Check label="Ask me to tap twice before cancelling or removing anything" value={access.confirm} onChange={(v) => setAccess({ confirm: v })} />
            <Text style={T.small}>PetMe also follows your phone's Reduce Motion setting. Buttons are labelled so Voice Control and screen readers can use them.</Text>
          </Panel>

          <Panel index={7}>
            <SecHeader title="Your tank" icon="tank" right={tank.sample ? <Badge text="Sample profile" tone="slate" dashed /> : null} />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={T.h3}>{tank.name}</Text>
                <Text style={T.small}>{by(TYPES, tank.type)!.name} · {by(SIZES, tank.size)!.name} gal</Text>
              </View>
              <Btn small kind="sec" label="Edit tank" onPress={() => { onClose(); go("tanks"); }} />
            </View>
          </Panel>

          <Animated.View style={shakeStyle}>
            <Btn label={dirty ? "Save profile" : "All changes saved"} icon="check" kind={dirty ? "primary" : "sec"} disabled={!dirty} onPress={save} />
          </Animated.View>
          {err ? <Animated.Text entering={FadeIn} style={{ color: C.crit, fontFamily: F.body500, textAlign: "center", marginTop: -6 }}>{err}</Animated.Text> : null}
          <Text style={[T.small, { textAlign: "center", marginTop: -6 }]}>Saved on this phone. Your details fill in each booking for you.</Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: -8 }}>
            <Icon name="lock" size={13} color={C.muted} />
            <Text style={[T.small, { fontSize: 12 }]}>Your details stay on this phone. Nothing is sent anywhere yet.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

/** Google's "G" in its four colours (brand colours are fixed, so they are not theme tokens). */
function GoogleMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.8 6.1C12.4 13.7 17.7 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.5 5.8c4.4-4 6.8-10 6.8-17.2z" />
      <Path fill="#FBBC05" d="M10.5 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.8-6.1z" />
      <Path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6.1C6.6 42.6 14.6 48 24 48z" />
    </Svg>
  );
}

const s = themed(() => StyleSheet.create({
  auth: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: A.big ? 56 : 48, paddingHorizontal: 14, borderRadius: R.lg, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass },
  authText: { flex: 1, fontFamily: F.body600, fontSize: A.big ? 16 : 15, color: C.ink },
  avatar: { width: 64, height: 64, borderRadius: R.lg, backgroundColor: C.sTop, borderWidth: 1, borderColor: C.primary, alignItems: "center", justifyContent: "center" },
  stat: { flex: 1, backgroundColor: C.s, borderWidth: 1, borderColor: C.hair, borderRadius: R.lg, padding: 12 },
}));
