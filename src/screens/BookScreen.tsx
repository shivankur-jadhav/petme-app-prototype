import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { C, F, R, T } from "../theme";
import { Icon } from "../components/Icon";
import { Badge, Btn, Check, Chips, Field, Label, Ledger, Panel, Press, Screen, SecHeader, Segmented, Stepper, Title, haptic, layout } from "../components/ui";
import { useStore } from "../store";
import { FSA } from "../fsa";
import { FishChips } from "../components/SpeciesThumb";
import { TankThumb } from "../components/TankView";
import {
  ALL_IDEAS, CITIES, RECUR, SERVICES, SIZES, TYPES, WINDOWS, by, addressLine, dateOptions, fmtDate, fmtDur, makeBooking, phoneOk, money, money0, quote,
  areaOf, AWAY_ADDONS, AWAY_DEFAULT, AWAY_EVERY, AWAY_LEVELS, PAY_METHODS, awayDays, backDate, buildingLine,
  AwayPlan, PayId, RecurId, ServiceId, SizeId, TankType,
  HST,
} from "../data";

export default function BookScreen({ showSheet, closeSheet, openReport }: { showSheet: (n: React.ReactNode) => void; closeSheet: () => void; openReport: (id: string) => void }) {
  const { tank, tanks, selectTank, addTank, patchTank, toast, wish, toggleWish, clearWish, addBooking, profile, setProfile, setProfileOpen, preset, setPreset } = useStore();
  // Add another tank right here (name, water and size); it becomes the tank for this visit.
  const [newTank, setNewTank] = useState<{ name: string; type: TankType; size: SizeId } | null>(null);
  const saveNewTank = () => {
    if (!newTank) return;
    const t = addTank();
    const name = newTank.name.trim() || `Tank ${tanks.length + 1}`;
    patchTank(t.id, (x) => ({ ...x, name, type: newTank.type, size: newTank.size, stockChem: newTank.type === "salt" ? "salt" : "fresh" }));
    setNewTank(null); haptic.success(); toast(`${name} added. Booking for it now.`);
  };
  const hasProfile = !!(profile.name.trim() && profile.phone.trim() && profile.street.trim());
  // "Going away?" and the winter card open Book with a service (and a note) already chosen.
  const [service, setService] = useState<ServiceId>(preset?.service || "clean");
  useEffect(() => { if (preset) setPreset(null); }, []);
  const [trip, setTrip] = useState<AwayPlan>(AWAY_DEFAULT); // vacation care
  const patchTrip = (p: Partial<AwayPlan>) => { haptic.tap(); setTrip((t) => ({ ...t, ...p })); };
  const [pay, setPay] = useState<PayId>(profile.pay || "interac");
  const building = buildingLine(profile);
  const [coi, setCoi] = useState(profile.home === "condo");
  const [recur, setRecur] = useState<RecurId>("w4");
  const [city, setCity] = useState(hasProfile ? profile.city : "Toronto");
  const [date, setDate] = useState("");
  const [win, setWin] = useState("am");
  const [notes, setNotes] = useState(preset?.note || "");
  const [sms, setSms] = useState(profile.smsEta);
  const [away, setAway] = useState(false);
  // Tick "Use the details in my profile" to book with the saved profile; untick to enter other details.
  const [useProfile, setUseProfile] = useState(hasProfile);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const det = useProfile ? { name: profile.name, phone: profile.phone, address: addressLine(profile) } : { name, phone, address };
  const toggleProfile = (on: boolean) => { setUseProfile(on); setErr(""); if (on) setCity(profile.city); };
  // The profile address belongs to the profile's city, so picking another city switches to typed details.
  const pickCity = (c: string) => { setCity(c); if (useProfile && c !== profile.city) setUseProfile(false); };
  const [err, setErr] = useState("");

  const days = useMemo(() => dateOptions(service), [service]);
  useEffect(() => { if (date && !days.some((d) => d.id === date)) setDate(""); }, [days]);
  const isAway = service === "away";
  // Travel is priced for the visit address: its postal area when we know it, otherwise the city.
  const postal = useProfile ? profile.postal : address;
  const area = areaOf(postal);
  const q = quote({ service, type: tank.type, size: tank.size, recur, city, away: trip, postal });
  // Billing summary: service and HST before any discount, then the discount (tax included) so each line adds up.
  const fullTax = Math.round((q.subtotal + q.discAmt) * HST * 100) / 100;
  const fullTotal = Math.round((q.subtotal + q.discAmt + fullTax) * 100) / 100;
  const tripDays = useMemo(() => (isAway && date ? awayDays(date, trip) : []), [isAway, date, trip.nights, trip.every]);
  const wishItems = wish.map((id) => by(ALL_IDEAS, id)).filter(Boolean);

  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fail = (msg: string) => {
    setErr(msg); haptic.error();
    shake.value = withSequence(withTiming(-8, { duration: 50 }), withRepeat(withTiming(8, { duration: 80 }), 4, true), withTiming(0, { duration: 50 }));
  };

  const submit = () => {
    if (!date) return fail(isAway ? "Pick the day you leave." : "Pick a day for the visit.");
    if (!det.name.trim()) return fail("Add your name.");
    if (!phoneOk(det.phone)) return fail("Add a phone number we can reach you on.");
    if (!det.address.trim()) return fail("Add the address for the visit.");
    setErr("");
    const days = awayDays(date, trip);
    const first = isAway ? (trip.addons.includes("meet") ? date : days[0]) : date;
    const b = makeBooking(
      { service, type: tank.type, size: tank.size, recur, city, date: first, win, tankName: tank.name, tankId: tank.id, away: isAway ? trip : undefined, postal },
      {
        name: det.name.trim(), phone: det.phone.trim(), address: det.address.trim(), sms, wishlist: wishItems.map((i) => i!.name),
        notes: [notes.trim(), useProfile && profile.access ? `Access: ${profile.access}` : "", away || isAway ? "(Customer may not be home.)" : ""].filter(Boolean).join(" "),
      },
      {
        pay, coi: building ? coi : undefined, building: building || undefined,
        away: isAway ? { ...trip, leave: date, back: backDate(date, trip.nights), days } : undefined,
      }
    );
    if (pay !== profile.pay) setProfile({ pay });
    // First booking fills in any blank profile details, so the next booking is quicker.
    if (!hasProfile) {
      setProfile({ name: profile.name || det.name.trim(), phone: profile.phone || det.phone.trim(), email: profile.email || email.trim(), street: profile.street || det.address.trim(), city: profile.street ? profile.city : city });
    }
    addBooking(b); clearWish(); haptic.success();
    setDate(""); setNotes(""); setAway(false);
    showSheet(
      <View style={{ gap: 14 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Label color={C.primary}>Request received</Label>
          <Badge text="Requested" tone="tert" dot pulse />
        </View>
        <Animated.View entering={ZoomIn.delay(120).springify().damping(12)} style={{ alignSelf: "center", width: 72, height: 72, borderRadius: 36, backgroundColor: C.primaryTint, borderWidth: 1, borderColor: C.primary, alignItems: "center", justifyContent: "center" }}>
          <Icon name="check" size={34} color={C.primary} width={2.6} />
        </Animated.View>
        <Text style={[T.h1, { fontFamily: F.mono, textAlign: "center" }]}>{b.ref}</Text>
        <Text style={[T.body, { textAlign: "center" }]}>{b.away ? `Vacation care: ${b.away.days.length} visit${b.away.days.length > 1 ? "s" : ""} while you're away, ${fmtDate(b.away.leave, false)} to ${fmtDate(b.away.back, false)}, in ${b.city}.` : `${by(SERVICES, b.service)!.name} on ${fmtDate(b.date)}, ${by(WINDOWS, b.win)!.name}, in ${b.city}.`}</Text>
        <Text style={[T.small, { textAlign: "center" }]}>Booking charge of {money(b.bookTotal || 0)} paid, and it comes off your service charge. We will confirm your arrival window by text or phone.</Text>
        <Btn label="View visit details" onPress={() => { closeSheet(); openReport(b.id); }} />
        <Btn label="Done" kind="sec" onPress={closeSheet} />
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <Title eyebrow="Book service" title="Schedule a tank visit" sub="Toronto and the GTA. Starter prices for this prototype, in CAD." />

        <Panel index={1}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <Label>Tank for this visit</Label>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Badge text={tank.sample ? "Sample profile" : "Saved"} tone={tank.sample ? "slate" : "cyan"} dashed={tank.sample} />
              <Press onPress={() => { haptic.tap(); setNewTank(newTank ? null : { name: "", type: "fresh", size: "m" }); }} accessibilityLabel={newTank ? "Close adding a tank" : "Add a tank"} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 }}>
                <Icon name={newTank ? "close" : "plus"} size={16} color={C.primary} width={2} />
                <Text style={{ fontFamily: F.body600, fontSize: 14, color: C.primary }}>{newTank ? "Close" : "Add tank"}</Text>
              </Press>
            </View>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <TankThumb media={tank.media} size={48} fallback={<View style={{ width: 48, height: 48, backgroundColor: C.sHigh, alignItems: "center", justifyContent: "center" }}><Icon name="tank" color={C.tertiary} /></View>} />
            <View style={{ flex: 1 }}>
              <Text style={T.h3}>{tank.name}</Text>
              <Text style={T.small}>{by(TYPES, tank.type)!.name} · {by(SIZES, tank.size)!.name} gal</Text>
            </View>
          </View>
          {tanks.length > 1 ? <Chips items={tanks.map((t) => ({ id: t.id, label: t.name }))} value={tank.id} onChange={(id) => selectTank(id)} /> : null}
          {newTank ? (
            <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={layout} style={{ gap: 10, paddingTop: 4, borderTopWidth: 1, borderTopColor: C.hair }}>
              <Label color={C.primary}>New tank</Label>
              <Field label="Tank name" value={newTank.name} onChangeText={(v) => setNewTank({ ...newTank, name: v })} placeholder={`Tank ${tanks.length + 1}, e.g. Office tank`} style={{ flexGrow: 0, flexBasis: "auto" }} />
              <Label>Water</Label>
              <Segmented<TankType> items={TYPES.map((t) => ({ id: t.id, label: t.short }))} value={newTank.type} onChange={(v) => setNewTank({ ...newTank, type: v })} />
              <Label>Size (gallons)</Label>
              <Segmented<SizeId> items={SIZES.map((z) => ({ id: z.id, label: z.short }))} value={newTank.size} onChange={(v) => setNewTank({ ...newTank, size: v })} />
              <Btn label="Add tank and book for it" kind="soft" icon="plus" onPress={saveNewTank} />
            </Animated.View>
          ) : (
            <Text style={T.small}>To change the water type or size, edit the tank on the Tanks tab.</Text>
          )}
        </Panel>

        <Panel index={2}>
          <SecHeader title="Select service" right={<Label>Priced for your tank</Label>} />
          {SERVICES.map((s) => {
            const on = s.id === service;
            const sq = quote({ service: s.id, type: tank.type, size: tank.size, recur: "once", city, postal, away: { ...AWAY_DEFAULT, level: "feed", addons: [] } });
            const price = s.id === "away" ? sq.perVisit : sq.base + sq.travel;
            return (
              <Press key={s.id} scaleTo={0.985} onPress={() => setService(s.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ gap: 10, padding: 14, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line, backgroundColor: on ? C.sel : C.glass }}>
                <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                  <View style={{ marginTop: 2 }}><Icon name={s.icon} color={C.tertiary} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={T.h3}>{s.name}</Text>
                    <Text style={T.small}>{s.tag}</Text>
                  </View>
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: on ? C.tertiary : C.radioOff, backgroundColor: on ? C.tertiary : C.sTop, alignItems: "center", justifyContent: "center" }}>
                    {on ? <Animated.View entering={ZoomIn.springify().damping(12)}><Icon name="check" size={13} color={C.onPrimary} width={3} /></Animated.View> : null}
                  </View>
                </View>
                {on ? <Animated.Text entering={FadeIn.duration(200)} style={T.body2}>{s.blurb}</Animated.Text> : null}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: C.bg, borderRadius: R.sm, paddingHorizontal: 10, paddingVertical: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="clock" size={15} color={C.muted} /><Text style={T.small}>~{fmtDur(s.hours[tank.size])}{s.id === "away" ? " a visit" : ""}</Text></View>
                  <Animated.Text key={price} entering={FadeInDown.springify().damping(16)} style={{ fontFamily: F.head700, fontSize: 18, color: C.ink }}>{s.id === "away" ? <Text style={T.small}>from </Text> : null}{money0(price)}{s.id === "away" ? <Text style={T.small}> a visit</Text> : null}</Animated.Text>
                </View>
              </Press>
            );
          })}
        </Panel>

        {service === "clean" ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} layout={layout}>
            <Panel>
              <SecHeader title="Maintenance plan" right={<Label color={C.primary}>Saves on every visit</Label>} />
              <Segmented<RecurId> items={RECUR.map((r) => ({ id: r.id, label: r.name, sub: r.sub }))} value={recur} onChange={setRecur} />
            </Panel>
          </Animated.View>
        ) : null}

        {isAway ? (
          <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} layout={layout}>
            <Panel>
              <SecHeader title="While you're away" right={<Label color={C.primary}>Photo after every visit</Label>} />
              {AWAY_LEVELS.map((lv) => {
                const on = lv.id === trip.level;
                return (
                  <Press key={lv.id} scaleTo={0.985} onPress={() => patchTrip({ level: lv.id })} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ gap: 8, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.sel : C.sLow }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={T.h3}>{lv.name}</Text>
                        <Text style={T.small}>{lv.sub}</Text>
                      </View>
                      <Text style={{ fontFamily: F.head700, fontSize: 17, color: C.ink }}>{money0(lv.price[tank.size] + q.travel / Math.max(1, q.visits + (trip.addons.includes("meet") ? 1 : 0)))}<Text style={T.small}> a visit</Text></Text>
                      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: on ? C.tertiary : C.radioOff, backgroundColor: on ? C.tertiary : C.sTop, alignItems: "center", justifyContent: "center" }}>
                        {on ? <Animated.View entering={ZoomIn.springify().damping(12)}><Icon name="check" size={12} color={C.onPrimary} width={3} /></Animated.View> : null}
                      </View>
                    </View>
                    {on ? (
                      <Animated.View entering={FadeIn.duration(200)} style={{ gap: 4 }}>
                        {lv.does.map((d) => (
                          <View key={d} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="check" size={13} color={C.ok} width={2.4} /><Text style={T.body2}>{d}</Text></View>
                        ))}
                      </Animated.View>
                    ) : null}
                  </Press>
                );
              })}
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Label>How long are you away?</Label>
                  <Text style={T.small}>Nights away from home</Text>
                </View>
                <Stepper value={trip.nights} min={2} max={30} onChange={(n) => patchTrip({ nights: n })} label="nights away" unit={trip.nights === 1 ? "night" : "nights"} />
              </View>
              <Label>How often should we visit?</Label>
              <Segmented<string> items={AWAY_EVERY.map((e) => ({ id: String(e.id), label: e.name, sub: e.sub }))} value={String(trip.every)} onChange={(id) => patchTrip({ every: Number(id) })} />
              <Label>Add-ons</Label>
              {AWAY_ADDONS.map((a) => {
                const on = trip.addons.includes(a.id);
                return (
                  <Press key={a.id} scaleTo={0.99} onPress={() => patchTrip({ addons: on ? trip.addons.filter((x) => x !== a.id) : [...trip.addons, a.id] })} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, minHeight: 48, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.sel : C.sLow }}>
                    <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: on ? C.primary : C.radioOff, backgroundColor: on ? C.primary : "transparent", alignItems: "center", justifyContent: "center" }}>
                      {on ? <Animated.View entering={ZoomIn.springify().damping(12)}><Icon name="check" size={13} color={C.onPrimary} width={3} /></Animated.View> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={T.h3}>{a.name}</Text>
                      <Text style={T.small}>{a.sub}</Text>
                    </View>
                    <Text style={[T.body, { fontFamily: F.mono }]}>+{money0(a.price)}{a.id === "plants" ? "/visit" : ""}</Text>
                  </Press>
                );
              })}
              <View style={{ gap: 8, padding: 12, borderRadius: R.lg, backgroundColor: C.bg }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Label>Your visit plan</Label>
                  <Badge text={`${q.visits} visit${q.visits > 1 ? "s" : ""}${q.discAmt ? " · 10% off" : ""}`} tone="tert" />
                </View>
                {date ? (
                  <Animated.View key={date + trip.nights + trip.every + trip.addons.join()} entering={FadeIn.duration(220)} style={{ gap: 6 }}>
                    {trip.addons.includes("meet") ? <PlanDay icon="key" when={fmtDate(date)} what="We meet you and pick up the key" /> : null}
                    {tripDays.map((d, i) => <PlanDay key={d} icon="food" when={fmtDate(d)} what={`Visit ${i + 1}: ${by(AWAY_LEVELS, trip.level)!.name.toLowerCase()}${trip.level === "full" && i % Math.max(1, Math.round(7 / trip.every)) === Math.max(1, Math.round(7 / trip.every)) - 1 ? " + water change" : ""}`} />)}
                    <PlanDay icon="heart" when={fmtDate(backDate(date, trip.nights))} what="You're home. Welcome back!" last />
                  </Animated.View>
                ) : (
                  <Text style={T.small}>Pick the day you leave below to see each visit day.</Text>
                )}
                {q.visits >= 7 ? null : <Text style={T.small}>Trips with 7 or more visits save 10%.</Text>}
              </View>
            </Panel>
          </Animated.View>
        ) : null}

        <Panel index={3}>
          <SecHeader title={isAway ? "When you leave" : "Service window"} right={<Label color={date ? C.primary : C.muted}>{date ? fmtDate(date) : isAway ? "Day you leave" : "Pick a day"}</Label>} />
          <Label>City</Label>
          <Chips items={Object.keys(CITIES).map((c) => ({ id: c, label: c }))} value={city} onChange={pickCity} />
          <Text style={[T.small, { marginTop: -4 }]}>{area ? `Prices include travel to your address (${area}, ${FSA[area][2]}).` : `Prices include travel to ${city}. Add your postal code below for your exact price.`}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
            {days.map((d) => {
              const on = d.id === date;
              return (
                <Press key={d.id} onPress={() => { setDate(d.id); setErr(""); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={fmtDate(d.id)}
                  style={{ width: 60, alignItems: "center", gap: 2, paddingVertical: 9, borderRadius: R.md, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.secondary : C.sLow }}>
                  <Text style={[T.label, on && { color: C.primary }]}>{d.dw}</Text>
                  <Text style={{ fontFamily: F.head600, fontSize: 21, color: C.ink }}>{d.dn}</Text>
                  <Text style={[T.small, { fontSize: 10 }]}>{d.dm}</Text>
                </Press>
              );
            })}
          </ScrollView>
          {isAway ? <Label>Time for each visit</Label> : null}
          {WINDOWS.map((w) => {
            const on = w.id === win;
            return (
              <Press key={w.id} scaleTo={0.985} onPress={() => setWin(w.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.sel : C.sLow }}>
                <Icon name={w.icon} color={C.tertiary} />
                <View style={{ flex: 1 }}><Text style={T.h3}>{w.name}</Text><Text style={T.small}>{w.sub}</Text></View>
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: on ? C.tertiary : C.radioOff, backgroundColor: on ? C.tertiary : C.sTop }} />
              </Press>
            );
          })}
        </Panel>

        <Panel index={4}>
          <SecHeader title="Notes for your technician" right={<Label>Optional</Label>} />
          <Field label="Field notes" value={notes} onChangeText={setNotes} multiline placeholder="Recent fish losses, parking, gate codes, stairs, equipment issues..." />
          {wishItems.length ? (
            <Animated.View entering={FadeIn} style={{ gap: 6 }}>
              <Label>Fish to discuss at this visit</Label>
              <FishChips names={wishItems.map((i) => i!.name)} onRemove={(n) => { const it = wishItems.find((i) => i!.name === n); if (it) { toggleWish(it.id); haptic.tap(); toast(`${n} removed from this visit.`); } }} />
            </Animated.View>
          ) : null}
          <Check label="Text me when the technician is 15 minutes away" value={sms} onChange={setSms} />
          {isAway ? null : <Check label="I may not be home. I will leave access instructions in the notes" value={away} onChange={setAway} />}
          {building ? <Check label="Send PetMe's certificate of insurance to my building before the visit" value={coi} onChange={setCoi} /> : null}
        </Panel>

        <Panel index={5}>
          <SecHeader title="Your details" right={useProfile ? <Label color={C.primary}>From your profile</Label> : null} />
          {hasProfile ? (
            <Check label="Use the details in my profile" value={useProfile} onChange={toggleProfile} />
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={[T.small, { flex: 1 }]}>Save your name, phone and address in your profile to fill these in with one tap.</Text>
              <Btn small kind="sec" label="Open profile" onPress={() => setProfileOpen(true)} />
            </View>
          )}
          {useProfile ? (
            <Animated.View key="profile" entering={FadeIn.duration(200)} layout={layout} style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
                {[["Name", profile.name], ["Phone", profile.phone], ...(profile.email ? [["Email", profile.email]] : []), [`Address in ${profile.city}`, addressLine(profile)], ...(profile.access ? [["Access notes", profile.access]] : [])].map(([k, v]) => (
                  <View key={k} style={{ width: k === "Name" || k === "Phone" ? "50%" : "100%", paddingRight: 8 }}><Label>{k}</Label><Text style={T.body}>{v}</Text></View>
                ))}
              </View>
              <Btn small kind="plain" icon="edit" label="Edit in profile" onPress={() => setProfileOpen(true)} />
            </Animated.View>
          ) : (
            <Animated.View key="typed" entering={FadeIn.duration(200)} layout={layout} style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder="Your name" />
                <Field label="Phone number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="416 555 0123" />
              </View>
              <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="For your visit report and receipt" style={{ flexGrow: 0, flexShrink: 0, flexBasis: "auto" }} />
              <Field label={`Visit address in ${city}`} value={address} onChangeText={setAddress} autoComplete="street-address" textContentType="fullStreetAddress" placeholder="Street, unit, postal code" style={{ flexGrow: 0, flexShrink: 0, flexBasis: "auto" }} />
            </Animated.View>
          )}
        </Panel>

        <Panel index={6}>
          <SecHeader title="How you'll pay" right={<Label>After the visit</Label>} />
          {PAY_METHODS.map((m) => {
            const on = m.id === pay;
            return (
              <Press key={m.id} scaleTo={0.985} onPress={() => { haptic.tap(); setPay(m.id); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.sel : C.sLow }}>
                <Icon name={m.icon} color={C.tertiary} />
                <View style={{ flex: 1 }}><Text style={T.h3}>{m.name}</Text><Text style={T.small}>{m.sub}</Text></View>
                <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: on ? C.tertiary : C.radioOff, backgroundColor: on ? C.tertiary : C.sTop }} />
              </Press>
            );
          })}
          <Text style={T.small}>Prototype: your choice is saved with the booking. Nothing is charged in this app yet.</Text>
        </Panel>

        <Panel index={7} flat>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Label>Billing summary</Label>
            {service === "clean" && recur !== "once" ? <Label color={C.primary}>{by(RECUR, recur)!.name}</Label> : null}
          </View>
          <Ledger
            rows={[
              ["Booking charge", money(q.bookFee)],
            ]}
            totalLabel="Pay now"
            totalSub="Charged when you book"
            total={money(q.bookTotal)}
          />
          <Text style={[T.small, { marginTop: -2 }]}>This holds your visit and comes off your service charge, so you don't pay extra. Cancel more than 24 hours ahead for a full refund.</Text>
          <View style={{ height: 6 }} />
          <Ledger
            rows={[
              ...(isAway
                ? [[`Vacation care, ${q.visits} visit${q.visits > 1 ? "s" : ""}`, money(q.base - q.addons + q.travel)] as [string, string], ...(q.addons ? [["Add-ons", money(q.addons)] as [string, string]] : [])]
                : [[`Service: ${q.svc.name}`, money(q.base + q.travel)] as [string, string]]),
              ["HST 13%", money(fullTax)],
              ["Subtotal", money(fullTotal), "sub"],
              ...(q.discAmt ? [[isAway ? "Longer trip saving" : "Plan discount", money(q.total - fullTotal), true] as [string, string, boolean]] : []),
              ["Booking charge already paid", money(-q.bookTotal), true],
            ]}
            totalLabel={q.monthly ? "Due after the first visit" : "Due after visit"}
            totalSub={q.monthly ? `Then ${money(q.total)} after each visit` : undefined}
            total={money(q.due)}
          />
        </Panel>

        <Animated.View style={shakeStyle}>
          <Btn label={`Confirm and pay ${money(q.bookTotal)}`} icon="cal" onPress={submit} />
        </Animated.View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 14, marginTop: -4 }}>
          {[["shield", "Insured visits"], ["user", "Background-checked technicians"], ["phone", "Support 24/7"]].map(([i, t]) => (
            <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name={i} size={14} color={C.ok} width={2} /><Text style={[T.small, { fontSize: 12 }]}>{t}</Text></View>
          ))}
        </View>
        {err ? <Animated.Text entering={FadeIn} style={{ color: C.crit, fontFamily: F.body500, textAlign: "center", marginTop: -6 }}>{err}</Animated.Text> : null}
        <Text style={[T.small, { textAlign: "center", marginTop: -6 }]}>You pay {money(q.bookTotal)} now to reserve your visit and the remaining {money(q.due)} after it. Cancellations more than 24 hours ahead are refunded in full.</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** One day in the vacation-care plan: icon, date and what happens. */
function PlanDay({ icon, when, what, last }: { icon: string; when: string; what: string; last?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: last ? C.primaryTint : C.sHigh }}>
        <Icon name={icon} size={14} color={last ? C.primary : C.tertiary} width={2} />
      </View>
      <Text style={[T.small, { width: 92, color: C.ink2 }]}>{when}</Text>
      <Text style={[T.body2, { flex: 1 }]}>{what}</Text>
    </View>
  );
}
