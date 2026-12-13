import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, ZoomIn } from "react-native-reanimated";
import { A, C, F, R, T, themed } from "../theme";
import { Icon } from "../components/Icon";
import { PhotoCredits, SpeciesThumb } from "../components/SpeciesThumb";
import { Badge, Btn, Chips, Field, Label, Panel, Press, Screen, SecHeader, Segmented, Stepper, enter, haptic, layout, st } from "../components/ui";
import { TankPill, TankThumb, TankView, mediaCaption } from "../components/TankView";
import { forgetMedia, latestTankMedia, pickTankMedia } from "../media";
import { MetricGrid, TabId } from "../components/visuals";
import { useFishViewer } from "../components/FishViewer";
import { useStore } from "../store";
import { askMotion, canShake, useShake } from "../shake";
import { dueAfter, RECUR, SAMPLE_READINGS, SERVICES, SIZES, TYPES, stockOf, withStock, addToStock, changeQty, stockChoices, agoText, feedStreak, WINDOWS, by, chemOf, fmtDate, iso, metricsFor, money, todayIso, forTank, fishRecord, Critter, SizeId, Tank, TankType, ServiceId, etaMinutes, OUTAGE_STEPS } from "../data";

export default function TanksScreen({ go, openReport }: { go: (t: TabId) => void; openReport: (id: string) => void }) {
  const openFish = useFishViewer();
  // Open one of your animals: its photo, your record (age, health) and the species facts.
  const openCritter = (c: Critter) => { haptic.tap(); openFish({ name: c.name, art: c.art, wiki: c.wiki, own: tank.fishPhotos?.[c.name]?.uri, extra: [{ label: `In your tank: ${c.qty}` }], mine: fishRecord(c) }); };
  const { tank, tanks, setTank, selectTank, addTank, removeTank, bookings, toast, setPreset, setHelpOpen } = useStore();
  const bookWith = (service: ServiceId, note?: string) => { haptic.soft(); setPreset({ service, note }); go("book"); };
  const [outage, setOutage] = useState(false);
  const winter = [11, 0, 1, 2].includes(new Date().getMonth());
  const mine = useMemo(() => bookings.filter((b) => forTank(b, tank)), [bookings, tank.id, tank.name]);
  const switchTo = (t: Tank) => { if (t.id === tank.id) return; haptic.tap(); selectTank(t.id); setEditing(false); setVideoPanel(false); setPhotoFor(null); setQtyFor(null); setAdding(false); setFilter("all"); };
  const newTank = () => { const t = addTank(); setDraft(t); setEditing(true); setVideoPanel(false); haptic.soft(); };
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tank);
  const [filter, setFilter] = useState<"all" | "fish" | "inv">("all");
  const [videoPanel, setVideoPanel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoFor, setPhotoFor] = useState<string | null>(null);
  const [qtyFor, setQtyFor] = useState<string | null>(null); // row whose quantity is being changed
  const [adding, setAdding] = useState(false);

  // Tank play: feed (button or shake the phone) and the tank light. Feeds are kept on the tank for the streak.
  const [feedAt, setFeedAt] = useState<number | undefined>();
  const [night, setNight] = useState(() => { const h = new Date().getHours(); return h >= 21 || h < 6; });
  const feed = (shook = false) => {
    const now = Date.now(), fed = tank.fedAt || [];
    if (feedAt && now - feedAt < 7000) return; // still sinking
    const recent = fed.filter((t) => now - t < 3 * 3600e3).length;
    setFeedAt(now); haptic.soft();
    const all = [...fed, now].slice(-40);
    setTank({ ...tank, fedAt: all });
    const streak = feedStreak(all, now);
    if (recent >= 2) toast("That's plenty for now. Small pinches once or twice a day keep the water clean.");
    else if (recent === 1) toast("They ate not long ago. Go easy: uneaten food clouds the water.");
    else if (streak >= 2) toast(`Fed. ${streak} days in a row.`);
    else toast(shook ? "Shaken in. Watch them come up for it." : "Fed. Watch them come up for it.");
  };

  // The customer's own livestock list. Changes save on the tank, redraw the tank and show on the technician's jobs.
  const setQty = (c: Critter, qty: number) => {
    const q = Math.max(0, Math.min(99, qty));
    const next = q ? stock.map((x) => (x.name === c.name ? changeQty(x, q) : x)) : stock.filter((x) => x.name !== c.name);
    setTank(withStock(tank, next));
    if (!q) { setQtyFor(null); toast(`${c.name} removed from your tank.`); }
  };
  const addCritter = (c: Critter, qty: number) => {
    setTank(withStock(tank, addToStock(stock, c, qty)));
    setAdding(false); setFilter("all");
    haptic.success();
    toast(`Added ${qty} ${c.name.toLowerCase()}. Your technician will see it.`);
  };

  // Photos of the customer's own fish replace the stock species photo in Current livestock.
  const fishPhotos = tank.fishPhotos || {};
  const addFishPhoto = async (name: string, source: "camera" | "library") => {
    setBusy(true);
    try {
      const r = await pickTankMedia(source, "customer", undefined, true);
      if ("denied" in r) { toast("Allow camera access in your phone's Settings to photograph your fish."); return; }
      if ("canceled" in r) return;
      forgetMedia(fishPhotos[name]);
      setTank({ ...tank, fishPhotos: { ...fishPhotos, [name]: r.media } });
      setPhotoFor(null);
      haptic.success();
      toast("Photo added.");
    } catch {
      toast("Couldn't open that. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const removeFishPhoto = (name: string) => {
    forgetMedia(fishPhotos[name]);
    const next = { ...fishPhotos };
    delete next[name];
    setTank({ ...tank, fishPhotos: next });
    setPhotoFor(null);
    toast("Photo removed.");
  };

  // The tank shown at the top: the newest of the customer's own video and any video a technician
  // attached when finishing a visit. Without either, the animated illustration stands in.
  const mediaFor = (t: Tank) => latestTankMedia(t.media, bookings.filter((b) => b.status === "done" && forTank(b, t)).map((b) => b.media));
  const media = useMemo(() => mediaFor(tank), [tank.media, mine]);
  useShake(() => feed(true), !media);
  const lastFed = (tank.fedAt || []).slice(-1)[0];

  const addMedia = async (source: "camera" | "library") => {
    setBusy(true);
    try {
      const r = await pickTankMedia(source, "customer");
      if ("denied" in r) { toast("Allow camera access in your phone's Settings to film your tank."); return; }
      if ("canceled" in r) return;
      forgetMedia(tank.media);
      setTank({ ...tank, media: r.media, sample: false });
      setVideoPanel(false);
      haptic.success();
      toast(r.media.kind === "video" ? "Tank video added." : "Tank photo added.");
    } catch {
      toast("Couldn't open that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const report = useMemo(() => mine.filter((b) => b.status === "done" && b.results && Object.keys(b.results).length)
    .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0))[0], [mine]);
  const next = useMemo(() => { const t = todayIso(); return mine.filter((b) => (b.status === "new" || b.status === "confirmed") && b.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1))[0]; }, [mine]);

  const type = by(TYPES, tank.type)!;
  const size = by(SIZES, tank.size)!;
  const readings = report ? report.results! : SAMPLE_READINGS[chemOf(tank.type)];
  const rType = report ? report.type : tank.type;
  const stock = stockOf(tank);
  const fishN = stock.filter((s) => s.kind === "fish").length;
  const shown = stock.filter((s) => filter === "all" || s.kind === filter);

  return (
    <Screen>
      {/* Your tanks: tap one to switch; everything below follows the chosen tank */}
      <Animated.View entering={enter(0)} style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Label>{tanks.length > 1 ? `Your tanks · ${tanks.length}` : "Your tank"}</Label>
          <Press onPress={newTank} accessibilityLabel="Add a tank" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4 }}>
            <Icon name="plus" size={16} color={C.primary} width={2} />
            <Text style={{ fontFamily: F.body600, fontSize: A.big ? 16 : 14, color: C.primary }}>Add tank</Text>
          </Press>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {tanks.map((t) => {
            const on = t.id === tank.id;
            return (
              <Press key={t.id} onPress={() => switchTo(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.name}, ${by(TYPES, t.type)!.name}`}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: A.big ? 14 : 10, paddingHorizontal: 12, minWidth: 150, borderRadius: R.lg, borderWidth: 1, borderColor: on ? C.primary : C.line, backgroundColor: on ? C.sel : C.glass }}>
                <TankThumb media={mediaFor(t)} size={40} fallback={
                  <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: on ? C.primaryTint : C.sHigh }}>
                    <Icon name="tank" size={18} color={on ? C.primary : C.muted} />
                  </View>
                } />
                <View>
                  <Text style={[T.h3, { fontSize: 14, lineHeight: 18 }]} numberOfLines={1}>{t.name}</Text>
                  <Text style={[T.small, { fontSize: 11 }]}>{by(TYPES, t.type)!.short} · {by(SIZES, t.size)!.short} gal</Text>
                </View>
              </Press>
            );
          })}
        </ScrollView>
      </Animated.View>

      <Animated.View key={tank.id} entering={enter(0)} layout={layout} style={[st.panel, { padding: 0, gap: 0, overflow: "hidden", backgroundColor: C.sLow }]}>
        <TankView
          type={tank.type}
          size={tank.size}
          stock={stock}
          onFish={openCritter}
          play={{ feedAt, night }}
          onAdd={addMedia}
          busy={busy}
          media={media}
          tags={<><Badge text="My tank" />{tank.sample ? <Badge text="Sample profile" tone="slate" dashed /> : null}</>}
          footer={media ? <TankPill icon={media.kind === "video" ? "video" : "gallery"} text={mediaCaption(media)} /> : null}
        />
        {!media ? (
          // Feed, light and shake-to-feed live under the tank so nothing covers the fish.
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
            <Press onPress={() => { askMotion(); feed(); }} accessibilityRole="button" accessibilityLabel="Feed the fish"
              style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: A.big ? 48 : 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.primary }}>
              <Icon name="food" size={16} color={C.onPrimary} width={2.2} />
              <Text style={{ fontFamily: F.body600, fontSize: A.big ? 16 : 14, color: C.onPrimary }}>Feed</Text>
            </Press>
            <Press onPress={() => { haptic.tap(); setNight(!night); }} accessibilityRole="switch" accessibilityState={{ checked: !night }} accessibilityLabel={night ? "Turn the tank light on" : "Turn the tank light off"}
              style={{ width: A.big ? 48 : 40, height: A.big ? 48 : 40, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line2, backgroundColor: night ? C.sHigh : C.glass }}>
              <Icon name={night ? "moon" : "sun"} size={17} color={C.primary} width={2} />
            </Press>
            <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "flex-end" }}>
              {canShake() ? <Icon name="phone" size={14} color={C.muted} /> : null}
              <Text style={[T.small, { flexShrink: 1, textAlign: "right" }]} numberOfLines={2}>
                {lastFed ? `Fed ${agoText(lastFed)}` : ""}{lastFed && canShake() ? " · " : ""}{canShake() ? "Shake your phone to feed" : lastFed ? "" : "Tap Feed and watch them eat"}
              </Text>
            </View>
          </View>
        ) : null}
        <View style={{ padding: 16, gap: 4 }}>
          <Text style={[T.h1, { fontSize: 24 }]}>{tank.name}</Text>
          <Text style={T.small}>{type.name} · {size.name} gal</Text>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14, marginTop: 8 }}>
            <Text style={T.small}>Plan <Text style={{ color: C.tertiary }}>{next && next.recur !== "once" ? by(RECUR, next.recur)!.name : "None yet"}</Text></Text>
            <Text style={T.small}>Last service <Text style={{ color: C.tertiary }}>{report ? fmtDate(report.date, false) : "None"}</Text></Text>
            <Press onPress={() => { setVideoPanel(!videoPanel); setEditing(false); }} style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name={videoPanel ? "close" : "video"} size={15} color={C.muted} />
              <Text style={[T.small, { color: C.ink2 }]}>{videoPanel ? "Close" : "Tank video"}</Text>
            </Press>
            <Press onPress={() => { setDraft(tank); setEditing(!editing); setVideoPanel(false); }} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Icon name={editing ? "close" : "edit"} size={15} color={C.muted} />
              <Text style={[T.small, { color: C.ink2 }]}>{editing ? "Close" : "Edit tank"}</Text>
            </Press>
          </View>
        </View>
      </Animated.View>

      {videoPanel ? (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} layout={layout} style={st.panel}>
          <SecHeader title={tank.media ? "Change your tank video" : "Add your tank video"} icon="video" />
          <Text style={T.body2}>Film 10 to 30 seconds of your tank from the front with the tank light on. Hold your phone sideways and keep it still. It plays on a silent loop at the top of this screen. A photo works too.</Text>
          <Btn label="Record a video" icon="camera" disabled={busy} onPress={() => addMedia("camera")} />
          <Btn label="Choose from my phone" icon="gallery" kind="sec" disabled={busy} onPress={() => addMedia("library")} />
          {tank.media ? (
            <Btn label="Remove my video" icon="trash" kind="danger" confirm="Tap again to remove video" disabled={busy} onPress={() => { forgetMedia(tank.media); setTank({ ...tank, media: undefined }); setVideoPanel(false); toast("Video removed."); }} />
          ) : null}
          {media && media.by === "technician" ? (
            <Text style={T.small}>Showing the video your technician recorded on {fmtDate(iso(new Date(media.addedAt)))}. A video you add now shows instead.</Text>
          ) : null}
        </Animated.View>
      ) : null}

      {editing ? (
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} layout={layout} style={st.panel}>
          <Text style={T.h2}>Edit tank</Text>
          <Field label="Tank name" value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} />
          <Label>Water type</Label>
          <Segmented items={TYPES.map((t) => ({ id: t.id, label: t.short }))} value={draft.type} onChange={(id: TankType) => setDraft({ ...draft, type: id })} />
          <Label>Size (gallons)</Label>
          <Segmented items={SIZES.map((s) => ({ id: s.id, label: s.short }))} value={draft.size} onChange={(id: SizeId) => setDraft({ ...draft, size: id })} />
          <Btn label="Save tank" onPress={() => { setTank({ ...draft, name: draft.name.trim() || "My tank", sample: false }); setEditing(false); toast("Tank saved."); }} />
          {tanks.length > 1 ? (
            <Btn label="Remove this tank" icon="trash" kind="danger" confirm={`Tap again to remove ${tank.name}`} onPress={() => {
              forgetMedia(tank.media);
              Object.values(tank.fishPhotos || {}).forEach((m) => forgetMedia(m));
              removeTank(tank.id); setEditing(false); toast(`${tank.name} removed.`);
            }} />
          ) : null}
        </Animated.View>
      ) : null}

      <Panel index={1}>
        <SecHeader title="Water test results" icon="signal" right={<Label color={C.primary}>{report ? "Logged by technician" : "Sample readings"}</Label>} />
        <MetricGrid readings={readings} type={rType} metrics={metricsFor(rType)} />
        <Text style={T.small}>
          {report ? `Measured on ${fmtDate(report.date)} during visit ${report.ref}.` : "Your technician logs real readings at every visit. These sample numbers show how they will appear."}
        </Text>
      </Panel>

      <Panel index={2}>
        <SecHeader title="Next visit" icon="clock" right={next ? <Badge text={next.status === "new" ? "Requested" : "Confirmed"} tone={next.status === "new" ? "tert" : "cyan"} dot pulse /> : null} />
        {next ? (
          <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
              {next.enRouteAt && next.status === "confirmed" ? (
                <Animated.View entering={FadeIn.duration(250)} style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 10, padding: 12, marginBottom: 4, borderRadius: R.lg, borderWidth: 1, borderColor: C.primary, backgroundColor: C.sel }}>
                  <Icon name="truck" color={C.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={T.h3}>Your technician is on the way</Text>
                    <Text style={T.small}>About {etaMinutes(next)} minutes away. We'll text you when they're close.</Text>
                  </View>
                  <Badge text="On the way" dot pulse />
                </Animated.View>
              ) : null}
              {[["Service", by(SERVICES, next.service)!.name], ["When", next.away ? `${fmtDate(next.away.leave, false)} to ${fmtDate(next.away.back, false)}, ${next.away.days.length} visits` : `${fmtDate(next.date)}, ${by(WINDOWS, next.win)!.start}`], ["Reference", next.ref], ["Due after visit", money(dueAfter(next))]].map(([k, v]) => (
                <View key={k} style={{ width: "50%", paddingRight: 8 }}><Label>{k}</Label><Text style={T.body}>{v}</Text></View>
              ))}
            </View>
            <Btn label="View visit details" kind="sec" onPress={() => openReport(next.id)} />
          </>
        ) : (
          <>
            <Text style={T.body2}>No visit booked. Regular maintenance keeps water stable and costs less per visit.</Text>
            <Btn label="Book a service" icon="cal" onPress={() => go("book")} />
          </>
        )}
      </Panel>

      <Panel index={3}>
        <SecHeader title="Current livestock" right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Badge text={`${stock.reduce((s, x) => s + x.qty, 0)} total`} tone="tert" />
            <Press onPress={() => { haptic.tap(); setAdding(!adding); setQtyFor(null); }} accessibilityLabel={adding ? "Close adding fish" : "Add fish you bought"}
              style={[ls.plus, adding && { backgroundColor: C.primaryTint }]}>
              <Icon name={adding ? "close" : "plus"} size={18} color={C.primary} width={2.2} />
            </Press>
          </View>
        } />
        <Text style={[T.small, { marginTop: -6 }]}>{tank.stock ? "Tap Edit to change a quantity, or + to add fish you bought. Your technician sees every change." : "Sample list. Tap Edit to change a quantity, or + to add fish you bought. Your technician sees every change."}</Text>
        {adding ? <AddFish chem={chemOf(tank.type)} have={stock} onAdd={addCritter} onClose={() => setAdding(false)} /> : null}
        {!stock.length && !adding ? <Text style={[T.body2, { paddingVertical: 8 }]}>No fish listed for this tank yet. Tap + to add the ones you have.</Text> : null}
        <Chips items={[{ id: "all", label: "All" }, { id: "fish", label: `Fish (${fishN})` }, { id: "inv", label: `Invertebrates (${stock.length - fishN})` }]} value={filter} onChange={(v) => setFilter(v as any)} />
        <View>
          {shown.map((s, i) => (
            <Animated.View key={tank.type + s.name} entering={FadeIn.delay(i * 40)} exiting={FadeOut.duration(120)} layout={layout}
              style={{ paddingVertical: 12, gap: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.hair }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                {/* the photo, name and quantity all open the fish; the camera button stays separate */}
                <Press onPress={() => openCritter(s)} scaleTo={0.98} accessibilityLabel={`${s.name}, ${s.qty} in your tank. Open details`}
                  style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <SpeciesThumb species={s} own={fishPhotos[s.name]?.uri} size={60} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={T.h3}>{s.name}</Text>
                    <Text style={T.small}>{s.role}</Text>
                    {fishPhotos[s.name] || s.byCustomer ? <Text style={[T.small, { color: C.primary, fontSize: 11 }]}>{[s.byCustomer ? "Added by you" : "", fishPhotos[s.name] ? "Your photo" : ""].filter(Boolean).join(" · ")}</Text> : null}
                  </View>
                  <View style={{ alignItems: "center", gap: A.big ? 12 : 10 }}>
                    <Badge text={`Qty ${s.qty}`} tone="tert" />
                    {/* a small Edit under the quantity opens − / + for it */}
                    <Press onPress={() => { haptic.tap(); setQtyFor(qtyFor === s.name ? null : s.name); setPhotoFor(null); }} scaleTo={0.94}
                      accessibilityLabel={`Edit how many ${s.name}`} style={[ls.edit, qtyFor === s.name && { backgroundColor: C.primaryTint }]}>
                      <Icon name={qtyFor === s.name ? "close" : "edit"} size={11} color={C.primary} />
                      <Text style={ls.editText}>{qtyFor === s.name ? "Close" : "Edit"}</Text>
                    </Press>
                  </View>
                </Press>
                <View style={{ alignItems: "flex-end" }}>
                  <Press onPress={() => { setPhotoFor(photoFor === s.name ? null : s.name); setQtyFor(null); }} accessibilityLabel={`Photograph your ${s.name}`}
                    style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: photoFor === s.name ? C.primaryTint : C.sHigh }}>
                    <Icon name={photoFor === s.name ? "close" : "camera"} size={16} color={photoFor === s.name ? C.primary : C.muted} />
                  </Press>
                </View>
              </View>
              {qtyFor === s.name ? (
                <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} style={{ gap: 8 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Stepper value={s.qty} min={1} onChange={(q) => setQty(s, q)} label={s.name} />
                    <View style={{ flex: 1 }} />
                    <Btn small label="Done" onPress={() => { setQtyFor(null); toast(`${s.name}: ${s.qty} in your tank.`); }} />
                  </View>
                  {s.was != null && s.was !== s.qty ? <Text style={T.small}>Was {s.was} before your change. Your technician will see both.</Text> : null}
                  <Btn small kind="plain" icon="trash" label={`None left: remove ${s.name.toLowerCase()}`} confirm="Tap again to remove from your tank" onPress={() => setQty(s, 0)} />
                </Animated.View>
              ) : null}
              {photoFor === s.name ? (
                <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} style={{ gap: 8 }}>
                  <Text style={T.small}>Show your own {s.name.toLowerCase()} here instead of the stock photo.</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <Btn small icon="camera" label="Take photo" disabled={busy} onPress={() => addFishPhoto(s.name, "camera")} />
                    <Btn small kind="sec" icon="gallery" label="Choose photo" disabled={busy} onPress={() => addFishPhoto(s.name, "library")} />
                    {fishPhotos[s.name] ? <Btn small kind="plain" icon="trash" label="Use stock photo" confirm="Tap again to remove your photo" onPress={() => removeFishPhoto(s.name)} /> : null}
                  </View>
                </Animated.View>
              ) : null}
            </Animated.View>
          ))}
        </View>
        <PhotoCredits species={stock.filter((c) => !fishPhotos[c.name])} />
        <Btn label="See fish that suit this tank" kind="ghost" icon="fish" onPress={() => go("livestock")} />
      </Panel>

      {/* Vacation care: feeding visits and checks while the customer is away */}
      <Panel index={4}>
        <SecHeader title="Going away?" icon="plane" right={<Label color={C.primary}>Vacation care</Label>} />
        <Text style={T.body2}>We'll look after {tank.name} while you travel: measured feeding, a check on every fish and the equipment, and a photo and a note after each visit.</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {["Feeding visits", "Water checks", "Key pickup", "Photo updates"].map((t) => <Badge key={t} text={t} tone="tert" />)}
        </View>
        <Btn label="Plan care while I'm away" icon="plane" onPress={() => bookWith("away")} />
      </Panel>

      {/* Winter: power outages and cold snaps are the biggest risk to a tank in the GTA */}
      {winter ? (
        <Panel index={5}>
          <SecHeader title="Winter care" icon="snow" right={<Badge text="Dec to Mar" tone="slate" />} />
          <Text style={T.body2}>Ice storms and cold snaps can knock out power and heaters. Know what to do if the power goes out, and get the heater checked before the coldest weeks.</Text>
          <Btn label={outage ? "Hide the power outage plan" : "Power outage plan"} kind="sec" icon={outage ? "close" : "bolt"} onPress={() => { haptic.tap(); setOutage(!outage); }} />
          {outage ? (
            <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} layout={layout} style={{ gap: 10 }}>
              {OUTAGE_STEPS.map(([t, d], i) => (
                <View key={t} style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: C.primaryTint }}>
                    <Text style={{ fontFamily: F.head700, fontSize: 13, color: C.primary }}>{i + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}><Text style={T.h3}>{t}</Text><Text style={T.small}>{d}</Text></View>
                </View>
              ))}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                <Btn small icon="bolt" label="Book an emergency visit" onPress={() => bookWith("emergency", "Power outage: tank getting cold.")} />
                <Btn small kind="sec" icon="phone" label="Call us 24/7" onPress={() => setHelpOpen(true)} />
              </View>
            </Animated.View>
          ) : null}
          <Btn label="Book a heater check" kind="ghost" icon="thermo" onPress={() => bookWith("clean", "Please check the heater before winter.")} />
        </Panel>
      ) : null}
    </Screen>
  );
}

/** Add fish the customer bought themselves: pick a species (or type one in), how many, and add. */
function AddFish({ chem, have, onAdd, onClose }: { chem: "fresh" | "salt"; have: Critter[]; onAdd: (c: Critter, qty: number) => void; onClose: () => void }) {
  const choices = useMemo(() => stockChoices(chem), [chem]);
  const [pick, setPick] = useState<string | null>(null); // a species name, or "other"
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"fish" | "inv">("fish");
  const [qty, setQty] = useState(1);
  const chosen = pick && pick !== "other" ? choices.find((c) => c.name === pick) : null;
  const owned = (n: string) => have.find((h) => h.name.toLowerCase() === n.trim().toLowerCase());
  const ready = chosen || (pick === "other" && name.trim().length > 1);
  const add = () => {
    if (chosen) return onAdd(chosen, qty);
    const n = name.trim().replace(/^./, (x) => x.toUpperCase());
    const known = choices.find((c) => c.name.toLowerCase() === n.toLowerCase());
    onAdd(known || { name: n, kind, qty, role: kind === "fish" ? "Fish" : "Invertebrate", color: "#94A3B8", art: kind === "fish" ? "fish" : "inv", wiki: [n], ageAtAdd: 3, addedMonthsAgo: 0, health: "good", healthNote: "" }, qty);
  };
  return (
    <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(150)} layout={layout} style={ls.add}>
      <Text style={T.h3}>Add fish you bought</Text>
      <Text style={T.small}>Pick what you added. If you already have some, they're added to your count.</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {choices.map((c) => {
          const on = pick === c.name, mine = owned(c.name);
          return (
            <Press key={c.name} onPress={() => { haptic.tap(); setPick(c.name); }} scaleTo={0.95} accessibilityLabel={`${c.name}${mine ? `, you have ${mine.qty}` : ""}`}
              accessibilityState={{ selected: on }} style={[ls.chip, on && { borderColor: C.primary, backgroundColor: C.primaryTint }]}>
              <SpeciesThumb species={c} size={A.big ? 34 : 28} round />
              <Text style={[T.small, { color: on ? C.primary : C.ink }]}>{c.name}{mine ? ` (${mine.qty})` : ""}</Text>
              {on ? <Animated.View entering={ZoomIn.springify().damping(14)}><Icon name="check" size={14} color={C.primary} width={2.4} /></Animated.View> : null}
            </Press>
          );
        })}
        <Press onPress={() => { haptic.tap(); setPick("other"); }} scaleTo={0.95} accessibilityState={{ selected: pick === "other" }}
          style={[ls.chip, { paddingLeft: 12 }, pick === "other" && { borderColor: C.primary, backgroundColor: C.primaryTint }]}>
          <Icon name="edit" size={14} color={C.primary} />
          <Text style={[T.small, { color: pick === "other" ? C.primary : C.ink }]}>Something else</Text>
        </Press>
      </View>
      {pick === "other" ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 8 }}>
          <Field label="What is it called?" value={name} onChangeText={setName} placeholder="e.g. Cherry barb" />
          <Segmented items={[{ id: "fish", label: "Fish" }, { id: "inv", label: "Shrimp, snail or other" }]} value={kind} onChange={(v: "fish" | "inv") => setKind(v)} />
        </Animated.View>
      ) : null}
      {ready ? (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
          <Label>How many did you add?</Label>
          <Stepper value={qty} min={1} onChange={setQty} label={chosen?.name || name || "fish"} />
          <Btn label={`Add ${qty} to my tank`} icon="plus" onPress={add} />
        </Animated.View>
      ) : null}
      <Btn small kind="plain" label="Cancel" onPress={onClose} />
    </Animated.View>
  );
}

const ls = themed(() => StyleSheet.create({
  plus: { width: A.big ? 44 : 36, height: A.big ? 44 : 36, borderRadius: 999, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.line2, backgroundColor: C.sHigh },
  edit: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: A.big ? 6 : 3, borderRadius: 999 },
  editText: { fontFamily: F.body500, fontSize: A.big ? 13 : 11, color: C.primary },
  add: { gap: 10, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 3, paddingRight: 10, paddingVertical: 3, minHeight: A.big ? 44 : 36, borderRadius: 999, borderWidth: 1, borderColor: C.line, backgroundColor: C.sHigh },
}));
