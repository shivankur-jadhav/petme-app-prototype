import React, { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { C, F, R, T } from "../theme";
import { Icon } from "../components/Icon";
import { Badge, Btn, Check, Chips, Field, Label, Ledger, Panel, Press, Screen, SecHeader, Segmented, Title, haptic, layout } from "../components/ui";
import { useStore } from "../store";
import { FishChips } from "../components/SpeciesThumb";
import { TankThumb } from "../components/TankView";
import {
  ALL_IDEAS, CITIES, RECUR, SERVICES, SIZES, TYPES, WINDOWS, by, addressLine, dateOptions, fmtDate, fmtDur, makeBooking, phoneOk, money, money0, quote,
  RecurId, ServiceId, SizeId, TankType,
} from "../data";

export default function BookScreen({ showSheet, closeSheet, openReport }: { showSheet: (n: React.ReactNode) => void; closeSheet: () => void; openReport: (id: string) => void }) {
  const { tank, tanks, selectTank, wish, clearWish, addBooking, profile, setProfile, setProfileOpen } = useStore();
  const hasProfile = !!(profile.name.trim() && profile.phone.trim() && profile.street.trim());
  const [service, setService] = useState<ServiceId>("clean");
  const [recur, setRecur] = useState<RecurId>("w4");
  const [city, setCity] = useState(hasProfile ? profile.city : "Toronto");
  const [date, setDate] = useState("");
  const [win, setWin] = useState("am");
  const [notes, setNotes] = useState("");
  const [sms, setSms] = useState(profile.smsEta);
  const [away, setAway] = useState(false);
  // Tick "Use the details in my profile" to book with the saved profile; untick to enter other details.
  const [useProfile, setUseProfile] = useState(hasProfile);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const det = useProfile ? { name: profile.name, phone: profile.phone, address: addressLine(profile) } : { name, phone, address };
  const toggleProfile = (on: boolean) => { setUseProfile(on); setErr(""); if (on) setCity(profile.city); };
  // The profile address belongs to the profile's city, so picking another city switches to typed details.
  const pickCity = (c: string) => { setCity(c); if (useProfile && c !== profile.city) setUseProfile(false); };
  const [err, setErr] = useState("");

  const days = useMemo(() => dateOptions(service), [service]);
  useEffect(() => { if (date && !days.some((d) => d.id === date)) setDate(""); }, [days]);
  const q = quote({ service, type: tank.type, size: tank.size, recur, city });
  const wishItems = wish.map((id) => by(ALL_IDEAS, id)).filter(Boolean);

  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const fail = (msg: string) => {
    setErr(msg); haptic.error();
    shake.value = withSequence(withTiming(-8, { duration: 50 }), withRepeat(withTiming(8, { duration: 80 }), 4, true), withTiming(0, { duration: 50 }));
  };

  const submit = () => {
    if (!date) return fail("Pick a day for the visit.");
    if (!det.name.trim()) return fail("Add your name.");
    if (!phoneOk(det.phone)) return fail("Add a phone number we can reach you on.");
    if (!det.address.trim()) return fail("Add the address for the visit.");
    setErr("");
    const b = makeBooking(
      { service, type: tank.type, size: tank.size, recur, city, date, win, tankName: tank.name, tankId: tank.id },
      {
        name: det.name.trim(), phone: det.phone.trim(), address: det.address.trim(), sms, wishlist: wishItems.map((i) => i!.name),
        notes: [notes.trim(), useProfile && profile.access ? `Access: ${profile.access}` : "", away ? "(Customer may not be home.)" : ""].filter(Boolean).join(" "),
      }
    );
    // First booking fills in any blank profile details, so the next booking is quicker.
    if (!hasProfile) {
      setProfile({ name: profile.name || det.name.trim(), phone: profile.phone || det.phone.trim(), street: profile.street || det.address.trim(), city: profile.street ? profile.city : city });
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
        <Text style={[T.body, { textAlign: "center" }]}>{by(SERVICES, b.service)!.name} on {fmtDate(b.date)}, {by(WINDOWS, b.win)!.name}, in {b.city}.</Text>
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
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Label>Tank for this visit</Label>
            <Badge text={tank.sample ? "Sample profile" : "Saved"} tone={tank.sample ? "slate" : "cyan"} dashed={tank.sample} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <TankThumb media={tank.media} size={48} fallback={<View style={{ width: 48, height: 48, backgroundColor: C.sHigh, alignItems: "center", justifyContent: "center" }}><Icon name="tank" color={C.tertiary} /></View>} />
            <View style={{ flex: 1 }}>
              <Text style={T.h3}>{tank.name}</Text>
              <Text style={T.small}>{by(TYPES, tank.type)!.name} · {by(SIZES, tank.size)!.name} gal</Text>
            </View>
          </View>
          {tanks.length > 1 ? <Chips items={tanks.map((t) => ({ id: t.id, label: t.name }))} value={tank.id} onChange={(id) => selectTank(id)} /> : null}
          <Text style={T.small}>To change the water type or size, edit the tank on the Tanks tab.</Text>
        </Panel>

        <Panel index={2}>
          <SecHeader title="Select service" right={<Label>Priced for your tank</Label>} />
          {SERVICES.map((s) => {
            const on = s.id === service;
            const sq = quote({ service: s.id, type: tank.type, size: tank.size, recur: "once", city });
            const price = sq.base + sq.travel;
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
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="clock" size={15} color={C.muted} /><Text style={T.small}>~{fmtDur(s.hours[tank.size])}</Text></View>
                  <Animated.Text key={price} entering={FadeInDown.springify().damping(16)} style={{ fontFamily: F.head700, fontSize: 18, color: C.ink }}>{money0(price)}</Animated.Text>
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

        <Panel index={3}>
          <SecHeader title="Service window" right={<Label color={date ? C.primary : C.muted}>{date ? fmtDate(date) : "Pick a day"}</Label>} />
          <Label>City</Label>
          <Chips items={Object.keys(CITIES).map((c) => ({ id: c, label: c }))} value={city} onChange={pickCity} />
          <Text style={[T.small, { marginTop: -4 }]}>Prices include travel to {city}.</Text>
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
              <FishChips names={wishItems.map((i) => i!.name)} />
            </Animated.View>
          ) : null}
          <Check label="Text me when the technician is 15 minutes away" value={sms} onChange={setSms} />
          <Check label="I may not be home. I will leave access instructions in the notes" value={away} onChange={setAway} />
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
                {[["Name", profile.name], ["Phone", profile.phone], [`Address in ${profile.city}`, addressLine(profile)], ...(profile.access ? [["Access notes", profile.access]] : [])].map(([k, v]) => (
                  <View key={k} style={{ width: k === "Name" || k === "Phone" ? "50%" : "100%", paddingRight: 8 }}><Label>{k}</Label><Text style={T.body}>{v}</Text></View>
                ))}
              </View>
              <Btn small kind="plain" icon="edit" label="Edit in profile" onPress={() => setProfileOpen(true)} />
            </Animated.View>
          ) : (
            <Animated.View key="typed" entering={FadeIn.duration(200)} layout={layout} style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                <Field label="Name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
                <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
              </View>
              <Field label={`Visit address in ${city}`} value={address} onChangeText={setAddress} autoComplete="street-address" textContentType="fullStreetAddress" placeholder="Street, unit, postal code" style={{ flexGrow: 0, flexShrink: 0, flexBasis: "auto" }} />
            </Animated.View>
          )}
        </Panel>

        <Panel index={6} flat>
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
          <Text style={[T.small, { marginTop: -2 }]}>The {money(q.bookTotal)} reserves your visit and a technician's time for you, and it is applied in full to your service charge, so your total stays the same. If your plans change, let us know more than 24 hours before your visit and we will refund it in full. For changes within 24 hours, it covers the time we set aside for you.</Text>
          <View style={{ height: 6 }} />
          <Ledger
            rows={[
              [`Service: ${q.svc.name}`, money(q.base + q.travel)],
              ...(q.discAmt ? [["Plan discount", money(-q.discAmt), true] as [string, string, boolean]] : []),
              ["HST 13%", money(q.tax)],
              ["Booking charge already paid", money(-q.bookTotal), true],
            ]}
            totalLabel={q.monthly ? "Due after the first visit" : "Due after visit"}
            totalSub={q.monthly ? `Service ${money(q.total)}, less the booking charge. Then ${money(q.total)} after each visit, about ${money(q.monthly)} a month` : `Service ${money(q.total)}, less the ${money(q.bookTotal)} you paid when booking`}
            total={money(q.due)}
          />
        </Panel>

        <Animated.View style={shakeStyle}>
          <Btn label={`Confirm and pay ${money(q.bookTotal)}`} icon="cal" onPress={submit} />
        </Animated.View>
        {err ? <Animated.Text entering={FadeIn} style={{ color: C.crit, fontFamily: F.body500, textAlign: "center", marginTop: -6 }}>{err}</Animated.Text> : null}
        <Text style={[T.small, { textAlign: "center", marginTop: -6 }]}>You pay {money(q.bookTotal)} now to reserve your visit and the remaining {money(q.due)} after it. Cancellations more than 24 hours ahead are refunded in full.</Text>
      </Screen>
    </KeyboardAvoidingView>
  );
}
