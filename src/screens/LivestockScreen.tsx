import React, { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";
import { A, C, F, R, T } from "../theme";
import { Icon } from "../components/Icon";
import { PhotoCredits, SpeciesThumb } from "../components/SpeciesThumb";
import { Badge, Btn, Ledger, Panel, Press, Screen, Segmented, Title, enter, haptic, layout } from "../components/ui";
import { TabId } from "../components/visuals";
import { useStore } from "../store";
import {
  Idea, IDEAS, Order, OrderMode, SHOP, SIZES, TYPES, WINDOWS, by, chemOf, deliveryDays, DELIVERY_WINDOWS, fmtDate, forTank,
  money, newId, newRef, openWindows, quoteOrder, todayIso,
} from "../data";

/** When an order arrives, in plain words: "With your visit on Thu, Dec 10" or "Thu, Dec 10, 3 – 5 PM". */
export const orderWhen = (o: Pick<Order, "mode" | "date" | "win">) =>
  o.mode === "visit"
    ? `With your visit on ${fmtDate(o.date)}`
    : `${o.date === todayIso() ? "Today" : fmtDate(o.date)}, ${by(DELIVERY_WINDOWS, o.win)?.name || ""}`;

/**
 * Buy a fish: how many, then either with the next booked visit (no delivery fee) or a separate
 * delivery on a chosen day and 2-hour window. Shown inside the fish's card.
 */
function BuyPanel({ f, onDone }: { f: Idea; onDone: () => void }) {
  const { tank, bookings, addOrder, toast } = useStore();
  const shop = SHOP[f.id];
  const [qty, setQty] = useState(shop.min);
  const next = useMemo(() => {
    const t = todayIso();
    return bookings.filter((b) => forTank(b, tank) && (b.status === "new" || b.status === "confirmed") && b.date >= t).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
  }, [bookings, tank.id]);
  const [mode, setMode] = useState<OrderMode>(next ? "visit" : "delivery");
  const days = useMemo(() => deliveryDays(), []);
  const [date, setDate] = useState(days[0].id);
  const wins = openWindows(date);
  const [win, setWin] = useState(wins[0]?.id);
  const pickDay = (d: string) => { setDate(d); const w = openWindows(d); if (!w.some((x) => x.id === win)) setWin(w[0]?.id); };
  const q = quoteOrder(f.id, qty, mode, date);

  const place = () => {
    const o: Order = {
      id: newId(), ref: newRef(), tankId: tank.id, tankName: tank.name, fishId: f.id, fishName: f.name, qty, unit: q.unit,
      mode, bookingId: mode === "visit" ? next?.id : undefined,
      date: mode === "visit" ? next!.date : date, win: mode === "visit" ? next!.win : win!,
      subtotal: q.subtotal, delivery: q.delivery, tax: q.tax, total: q.total, status: "placed", createdAt: Date.now(),
    };
    addOrder(o);
    haptic.success();
    toast(`Ordered ${qty} ${f.name}. ${orderWhen(o)}.`);
    onDone();
  };

  const step = (d: number) => { const n = Math.min(shop.max, Math.max(shop.min, qty + d)); if (n !== qty) { haptic.tap(); setQty(n); } };
  const stepBtn = (d: number, icon: string, label: string, off: boolean) => (
    <Press onPress={() => step(d)} disabled={off} accessibilityLabel={label}
      style={{ width: A.big ? 48 : 40, height: A.big ? 48 : 40, borderRadius: R.md, borderWidth: 1, borderColor: C.line2, backgroundColor: C.sLow, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={18} color={C.primary} width={2.2} />
    </Press>
  );

  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} layout={layout}
      style={{ gap: 12, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass }}>
      {/* how many */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={T.h3}>How many?</Text>
          <Text style={T.small}>{money(shop.price)} each{shop.min > 1 ? ` · comes in groups of ${shop.min}+` : ""}{shop.max === 1 ? " · one per tank" : ""}</Text>
        </View>
        {stepBtn(-1, "minus", "One fewer", qty <= shop.min)}
        <Animated.Text key={qty} entering={FadeIn.duration(150)} style={{ minWidth: 30, textAlign: "center", fontFamily: F.head700, fontSize: 20, color: C.ink }}>{qty}</Animated.Text>
        {stepBtn(1, "plus", "One more", qty >= shop.max)}
      </View>

      {/* how it arrives */}
      <Segmented<OrderMode>
        items={[{ id: "visit", label: "With my next visit", sub: next ? fmtDate(next.date, false) : "None booked" }, { id: "delivery", label: "Schedule a delivery", sub: "Pick a time" }]}
        value={mode} onChange={(m) => { if (m === "visit" && !next) { toast("No visit booked yet. Choose a delivery, or book a visit first."); return; } setMode(m); }} />

      {mode === "visit" && next ? (
        <Animated.Text entering={FadeIn.duration(200)} style={T.body2}>
          Your technician brings {qty > 1 ? "them" : "it"} on {fmtDate(next.date)} ({by(WINDOWS, next.win)?.name}), checks your water and acclimates {qty > 1 ? "them" : "it"} into {tank.name}. No delivery fee.
        </Animated.Text>
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={{ gap: 10 }}>
          <Text style={T.label}>Day</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
            {days.map((d) => {
              const on = d.id === date, today = d.id === todayIso();
              return (
                <Press key={d.id} onPress={() => pickDay(d.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={today ? "Today" : fmtDate(d.id)}
                  style={{ width: 58, alignItems: "center", gap: 2, paddingVertical: 8, borderRadius: R.md, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.secondary : C.sLow }}>
                  <Text style={[T.label, on && { color: C.primary }]}>{today ? "Today" : d.dw}</Text>
                  <Text style={{ fontFamily: F.head600, fontSize: 19, color: C.ink }}>{d.dn}</Text>
                  <Text style={[T.small, { fontSize: 10 }]}>{d.dm}</Text>
                </Press>
              );
            })}
          </ScrollView>
          <Text style={T.label}>Time window</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {DELIVERY_WINDOWS.map((w) => {
              const open = wins.some((x) => x.id === w.id), on = open && w.id === win;
              return (
                <Press key={w.id} onPress={() => { if (open) setWin(w.id); }} disabled={!open} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !open }}
                  style={{ paddingHorizontal: 12, paddingVertical: A.big ? 13 : 9, borderRadius: R.md, borderWidth: 1, borderColor: on ? C.primary : C.line2, backgroundColor: on ? C.secondary : C.sLow }}>
                  <Text style={{ fontFamily: on ? F.body600 : F.body500, fontSize: 13, color: on ? C.primary : C.ink2 }}>{w.name}</Text>
                </Press>
              );
            })}
          </View>
          <Text style={T.small}>{date === todayIso() ? "Same-day delivery." : "Delivery"} includes acclimating the fish into your tank.</Text>
        </Animated.View>
      )}

      <Ledger
        rows={[
          [`${f.name} × ${qty}`, money(q.subtotal)],
          ...(q.delivery ? [[date === todayIso() ? "Same-day delivery" : "Delivery", money(q.delivery)] as [string, string]] : []),
          ["HST 13%", money(q.tax)],
        ]}
        totalLabel="Total"
        totalSub={mode === "visit" ? "Delivered with your visit" : `Arrives ${orderWhen({ mode, date, win: win || "" })}`}
        total={money(q.total)}
      />
      <Btn label={`Place order · ${money(q.total)}`} icon="check" disabled={mode === "delivery" && !win} onPress={place} />
      <Btn small kind="plain" label="Not now" onPress={onDone} />
    </Animated.View>
  );
}

export default function LivestockScreen({ go }: { go: (t: TabId) => void }) {
  const { tank, wish, toggleWish, toast, orders } = useStore();
  const [buying, setBuying] = useState<string | null>(null);
  const ideas = IDEAS[chemOf(tank.type)];
  const gal = by(SIZES, tank.size)!.gal;
  return (
    <Screen>
      <Title eyebrow="Livestock" title="Fish that suit your tank"
        sub={`Ideas for a ${by(SIZES, tank.size)!.name} gal ${by(TYPES, tank.type)!.name.toLowerCase()} tank. Buy one now, or add it to your next visit and your technician will check fit first.`} />
      {ideas.map((f, i) => {
        const tooSmall = f.minGal > gal;
        const on = wish.includes(f.id);
        const fit = tooSmall ? ["crit", "Tank too small"] : f.fit === "good" ? ["ok", "Good fit"] : ["warn", "Use caution"];
        const ordered = orders.find((o) => o.fishId === f.id && o.tankId === tank.id && o.status === "placed");
        const shop = SHOP[f.id];
        return (
          <Panel key={tank.type + f.id} index={i + 1}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <SpeciesThumb species={{ name: f.name, art: f.id, wiki: f.wiki }} size={84} zoom={{ extra: [{ label: fit[1], tone: fit[0] }, { label: `Min. ${f.minGal} gal`, tone: "slate" }] }} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={[T.label, { letterSpacing: 0.8 }]}>{f.sci}</Text>
                <Text style={[T.h2, { fontSize: 18 }]}>{f.name}</Text>
                <Badge text={fit[1]} tone={fit[0]} dot pulse={fit[0] !== "ok"} />
                {shop ? <Text style={[T.small, { fontFamily: F.mono }]}>{money(shop.price)} each</Text> : null}
              </View>
            </View>
            <Text style={T.body2}>{f.note}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {f.tags.map((t) => <Badge key={t} text={t} tone="slate" />)}
              <Badge text={`Min. ${f.minGal} gal`} tone="slate" />
            </View>
            {ordered ? (
              <Animated.View entering={FadeIn.duration(200)} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: R.md, backgroundColor: C.okTint }}>
                <Icon name="check" size={16} color={C.ok} width={2.4} />
                <Text style={[T.body2, { flex: 1, color: C.ink }]}>Ordered {ordered.qty} · {orderWhen(ordered)}</Text>
              </Animated.View>
            ) : null}
            {buying === f.id ? (
              <BuyPanel f={f} onDone={() => setBuying(null)} />
            ) : (
              <Animated.View layout={layout} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {shop && !tooSmall ? (
                  <View style={{ flexGrow: 1, flexBasis: 140 }}>
                    <Btn label={ordered ? "Buy more" : "Buy now"} icon="plus" onPress={() => { haptic.soft(); setBuying(f.id); }} />
                  </View>
                ) : null}
                <Animated.View key={String(on)} entering={FadeIn.duration(180)} style={{ flexGrow: 1, flexBasis: 140 }}>
                  <Btn
                    label={on ? "Added to next visit" : "Discuss at next visit"}
                    icon={on ? "check" : "plus"}
                    kind={on ? "sec" : "ghost"}
                    disabled={tooSmall}
                    onPress={() => { const now = toggleWish(f.id); toast(now ? `${f.name} added to your next visit.` : "Removed from your next visit."); }}
                  />
                </Animated.View>
              </Animated.View>
            )}
          </Panel>
        );
      })}
      <PhotoCredits species={ideas.map((f) => ({ name: f.name, art: f.id, wiki: f.wiki }))} />
      <Animated.Text entering={enter(6)} style={T.small}>Minimum tank sizes are common hobby guidance, not a guarantee. Your technician confirms fit with your current fish before anything is added. Prices are starter prices in CAD.</Animated.Text>
      {wish.length ? (
        <Animated.View entering={FadeInDown.springify()} exiting={FadeOut} layout={layout}>
          <Btn label={`Book a visit with ${wish.length} to discuss`} kind="soft" icon="cal" onPress={() => go("book")} />
        </Animated.View>
      ) : null}
    </Screen>
  );
}
