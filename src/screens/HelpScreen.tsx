// Help & PetMe: contact (24/7 chat, call, email), about, testimonials, FAQ and careers.
// Opened from the help button in the header and from Profile. Content lives in src/company.ts.
import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, SlideInRight, SlideOutRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { A, C, F, R, T, themed } from "../theme";
import { Icon } from "../components/Icon";
import { Badge, Btn, Label, Panel, Press, SecHeader, enter, haptic, layout } from "../components/ui";
import { TabId } from "../components/visuals";
import { useStore } from "../store";
import { ABOUT, CONTACT, ChatReply, FAQ, JOBS, TESTIMONIALS, chatReply } from "../company";

/** Open a phone or email link; if this device can't, say where to reach us instead. */
function useReach() {
  const { toast } = useStore();
  return (url: string, fallback: string) => {
    haptic.soft();
    Linking.openURL(url).catch(() => toast(fallback));
  };
}

type Msg = { from: "me" | "us"; text: string; emergency?: boolean };

/** 24/7 support chat: instant answers from the FAQ, and a fast route to a person for anything urgent. */
function SupportChat({ onClose, go }: { onClose: () => void; go: (t: TabId) => void }) {
  const ins = useSafeAreaInsets();
  const reach = useReach();
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: "us", text: "Hi! I'm PetMe's support assistant, here 24/7. Ask about prices, areas, cancelling, fish deliveries or anything going wrong with your tank." },
  ]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const scroll = useRef<any>(null);
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60); }, [msgs, typing]);

  const send = (t = text) => {
    const m = t.trim();
    if (!m || typing) return;
    haptic.tap();
    setMsgs((p) => [...p, { from: "me", text: m }]);
    setText("");
    setTyping(true);
    const r: ChatReply = chatReply(m);
    setTimeout(() => { setTyping(false); setMsgs((p) => [...p, { from: "us", text: r.text, emergency: r.emergency }]); if (r.emergency) haptic.error(); }, 700);
  };
  const quick = ["How much is a visit?", "My tank is leaking", "Can I cancel?", "Do you deliver fish?"];

  return (
    <Animated.View entering={SlideInRight.springify().damping(22).stiffness(200)} exiting={SlideOutRight.duration(220)} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[s.chatHead, { paddingTop: ins.top + 10 }]}>
          <Press onPress={onClose} accessibilityLabel="Back" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 }}>
            <Icon name="back" size={18} color={C.primary} /><Text style={{ color: C.primary, fontFamily: F.body500, fontSize: 15 }}>Help</Text>
          </Press>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={T.h3}>PetMe support</Text>
            <Badge text="Online 24/7" tone="ok" dot pulse />
          </View>
        </View>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
          {msgs.map((m, i) => (
            <Animated.View key={i} entering={FadeInDown.springify().damping(18)} style={[s.bubble, m.from === "me" ? s.mine : s.theirs]}>
              <Text style={[T.body, m.from === "me" && { color: C.onPrimary }]}>{m.text}</Text>
              {m.emergency ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
                  <Btn small icon="phone" label="Call now" onPress={() => reach(`tel:${CONTACT.phoneDial}`, `Call us any time at ${CONTACT.phone}.`)} />
                  <Btn small kind="sec" icon="bolt" label="Book an emergency visit" onPress={() => { onClose(); go("book"); }} />
                </View>
              ) : null}
            </Animated.View>
          ))}
          {typing ? <Animated.Text entering={FadeIn} exiting={FadeOut} style={[T.small, { marginLeft: 6 }]}>PetMe is typing…</Animated.Text> : null}
          {msgs.length === 1 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
              {quick.map((q) => (
                <Press key={q} onPress={() => send(q)} style={s.quick}><Text style={[T.small, { color: C.primary, fontFamily: F.body500 }]}>{q}</Text></Press>
              ))}
            </View>
          ) : null}
          <Text style={[T.small, { textAlign: "center", marginTop: 6 }]}>Instant answers here are automatic. To speak to a person any time, call {CONTACT.phone}.</Text>
        </ScrollView>
        <View style={[s.composer, { paddingBottom: ins.bottom + 10 }]}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => send()} placeholder="Type your question" placeholderTextColor={C.faint}
            accessibilityLabel="Message" style={s.input} returnKeyType="send" />
          <Press onPress={() => send()} disabled={!text.trim()} accessibilityLabel="Send" style={s.sendBtn}>
            <Icon name="send" size={20} color={C.onPrimary} width={2} />
          </Press>
        </View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 2 }} accessibilityLabel={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => <Icon key={i} name="star" size={14} color={i <= n ? C.warn : C.line2} width={1.6} />)}
    </View>
  );
}

export default function HelpScreen({ onClose, go }: { onClose: () => void; go: (t: TabId) => void }) {
  const ins = useSafeAreaInsets();
  const reach = useReach();
  const [chat, setChat] = useState(false);
  const [openQ, setOpenQ] = useState<number | null>(0);

  return (
    <Animated.View entering={SlideInRight.springify().damping(22).stiffness(200)} exiting={SlideOutRight.duration(220)} style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]}>
      <ScrollView contentContainerStyle={{ paddingTop: ins.top + 10, paddingHorizontal: 16, paddingBottom: ins.bottom + 32, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Press onPress={onClose} accessibilityLabel="Back" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, alignSelf: "flex-start" }}>
          <Icon name="back" size={18} color={C.primary} /><Text style={{ color: C.primary, fontFamily: F.body500, fontSize: 15 }}>Back</Text>
        </Press>
        <Animated.View entering={enter(0)} style={{ gap: 4 }}>
          <Label color={C.primary}>Help & PetMe</Label>
          <Text style={T.h1}>We're here, day and night</Text>
          <Text style={T.small}>{CONTACT.area}.</Text>
        </Animated.View>

        {/* Contact */}
        <Panel index={1}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={T.h2}>Contact us</Text>
            <Badge text="24/7 support" tone="ok" dot pulse />
          </View>
          <Btn label="Chat with us now" icon="chat" onPress={() => { haptic.soft(); setChat(true); }} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}><Btn kind="sec" icon="phone" label="Call" onPress={() => reach(`tel:${CONTACT.phoneDial}`, `Call us any time at ${CONTACT.phone}.`)} /></View>
            <View style={{ flex: 1 }}><Btn kind="sec" icon="mail" label="Email" onPress={() => reach(`mailto:${CONTACT.email}`, `Email us at ${CONTACT.email}.`)} /></View>
          </View>
          <View style={{ gap: 6 }}>
            {[["phone", CONTACT.phone], ["mail", CONTACT.email]].map(([icon, v]) => (
              <View key={icon} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name={icon} size={16} color={C.muted} />
                <Text selectable style={[T.body, { fontFamily: F.mono }]}>{v}</Text>
              </View>
            ))}
            <Text style={T.small}>{CONTACT.hours}</Text>
          </View>
        </Panel>

        {/* About */}
        <Panel index={2}>
          <SecHeader title="About PetMe" icon="fish" />
          <Text style={T.body2}>{ABOUT.lead}</Text>
          <View style={{ gap: 12 }}>
            {ABOUT.points.map((p) => (
              <View key={p.title} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
                <View style={s.pointIcon}><Icon name={p.icon} size={18} color={C.primary} /></View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={T.h3}>{p.title}</Text>
                  <Text style={T.small}>{p.text}</Text>
                </View>
              </View>
            ))}
          </View>
        </Panel>

        {/* Testimonials */}
        <Animated.View entering={enter(3)} style={{ gap: 10 }}>
          <Text style={[T.h2, { paddingHorizontal: 2 }]}>What customers say</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingRight: 8 }}>
            {TESTIMONIALS.map((t) => (
              <View key={t.name} style={s.review}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Stars n={t.stars} />
                  {t.sample ? <Badge text="Sample review" tone="slate" dashed /> : null}
                </View>
                <Text style={[T.body, { lineHeight: 21 }]}>“{t.text}”</Text>
                <Text style={T.small}>{t.name} · {t.area} · {t.tank}</Text>
              </View>
            ))}
          </ScrollView>
        </Animated.View>

        {/* FAQ */}
        <Panel index={4}>
          <SecHeader title="Questions" icon="help" />
          {FAQ.map((f, i) => {
            const open = openQ === i;
            return (
              <Animated.View key={f.q} layout={layout} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: C.hair }}>
                <Press onPress={() => setOpenQ(open ? null : i)} scaleTo={0.99} accessibilityRole="button" accessibilityState={{ expanded: open }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: A.big ? 16 : 12 }}>
                  <Text style={[T.h3, { flex: 1, fontSize: 15 }]}>{f.q}</Text>
                  <Icon name={open ? "up" : "down"} size={16} color={C.muted} />
                </Press>
                {open ? <Animated.Text entering={FadeIn.duration(200)} style={[T.body2, { paddingBottom: 12 }]}>{f.a}</Animated.Text> : null}
              </Animated.View>
            );
          })}
          <Btn small kind="plain" icon="chat" label="Still stuck? Chat with us" onPress={() => setChat(true)} />
        </Panel>

        {/* Careers */}
        <Panel index={5}>
          <SecHeader title="Careers" icon="briefcase" right={<Label>{JOBS.length} open roles</Label>} />
          <Text style={T.small}>Love fish? Join the team looking after tanks across the GTA.</Text>
          {JOBS.map((j, i) => (
            <View key={j.title} style={[s.job, i ? null : { marginTop: 2 }]}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
                <Text style={[T.h3, { flex: 1 }]}>{j.title}</Text>
                <Badge text={j.type} tone="tert" />
              </View>
              <Text style={T.small}>{j.where} · <Text style={{ fontFamily: F.mono, color: C.ink2 }}>{j.pay}</Text></Text>
              <Text style={T.body2}>{j.about}</Text>
              <Btn small kind="sec" icon="mail" label="Apply by email"
                onPress={() => reach(`mailto:${CONTACT.careersEmail}?subject=${encodeURIComponent("Application: " + j.title)}`, `Send your resume to ${CONTACT.careersEmail}.`)} />
            </View>
          ))}
          <Text selectable style={T.small}>Resumes to {CONTACT.careersEmail}</Text>
        </Panel>
        <Text style={[T.small, { textAlign: "center", fontSize: 11 }]}>Travel is priced from postal area locations by GeoNames (geonames.org), CC BY 4.0.</Text>
      </ScrollView>
      {chat ? <SupportChat onClose={() => setChat(false)} go={(t) => { setChat(false); onClose(); go(t); }} /> : null}
    </Animated.View>
  );
}

const s = themed(() => StyleSheet.create({
  pointIcon: { width: 36, height: 36, borderRadius: R.md, backgroundColor: C.primaryTint, alignItems: "center", justifyContent: "center" },
  review: { width: 270, gap: 10, padding: 14, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass },
  job: { gap: 6, padding: 12, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, backgroundColor: C.sLow },
  chatHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: C.hair },
  bubble: { maxWidth: "86%", padding: 12, borderRadius: R.xl },
  mine: { alignSelf: "flex-end", backgroundColor: C.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: "flex-start", backgroundColor: C.sHigh, borderBottomLeftRadius: 4 },
  quick: { paddingHorizontal: 12, paddingVertical: A.big ? 12 : 8, borderRadius: 999, borderWidth: 1, borderColor: C.line },
  composer: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.hair, backgroundColor: C.s },
  input: { flex: 1, minHeight: A.big ? 52 : 44, borderRadius: 999, borderWidth: 1, borderColor: C.line2, backgroundColor: C.input, paddingHorizontal: 16, color: C.ink, fontFamily: F.body, fontSize: 15 },
  sendBtn: { width: A.big ? 52 : 44, height: A.big ? 52 : 44, borderRadius: 999, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
}));
