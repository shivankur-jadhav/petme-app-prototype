import { FSA } from "./fsa";
// Business model, catalogue and helpers. Prices are starter assumptions to validate with real customers.

export type TankType = "fresh" | "planted" | "salt";
export type SizeId = "s" | "m" | "l" | "xl";
export type ServiceId = "clean" | "consult" | "setup" | "move" | "emergency" | "away";
export type RecurId = "once" | "w4" | "w2";
export type Status = "new" | "confirmed" | "done" | "cancelled";

/** A video (or photo) of the real tank. Stored as a file on the phone; `uri` points at the saved copy. */
export type TankMedia = { uri: string; kind: "video" | "image"; addedAt: number; by: "customer" | "technician"; ref?: string };

/** `fishPhotos`: photos of the customer's own fish, keyed by species name; they replace the stock photo. */
/** `stock`: the customer's own livestock list for this tank, once they (or a technician) have edited it; `stockChem` is the
 *  water it was kept for. Until then the tank shows the sample list (see `stockOf`). */
export type Tank = { id: string; name: string; type: TankType; size: SizeId; sample: boolean; media?: TankMedia; fishPhotos?: Record<string, TankMedia>; stock?: Critter[]; stockChem?: "fresh" | "salt"; fedAt?: number[] };
/** "just now", "25 min ago", "3 h ago", "2 days ago". */
export const agoText = (t: number, now = Date.now()) => { const m = Math.round((now - t) / 60000); if (m < 2) return "just now"; if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); if (h < 24) return `${h} h ago`; const d = Math.round(h / 24); return d === 1 ? "yesterday" : `${d} days ago`; };
/** Days in a row (ending today or yesterday) with at least one feed. */
export const feedStreak = (fed: number[], now = Date.now()) => { const days = new Set(fed.map((t) => new Date(t).toDateString())); let n = 0; const d = new Date(now); if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1); while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); } return n; };
/** Does this booking belong to this tank? Older bookings have no tankId, so they match by name. */
export const forTank = (b: { tankId?: string; tankName?: string }, t: Tank) => (b.tankId ? b.tankId === t.id : (b.tankName || "") === t.name);

/** The customer's own details, saved on the phone and used to fill in bookings. */
export type Profile = {
  name: string; phone: string; email: string;
  street: string; unit: string; postal: string; city: string; access: string;
  smsEta: boolean; reminders: boolean;
  since: number; // first time the profile was saved, 0 if never
  // Condo and building details, shown to the technician on every job
  home: HomeType; elevator: boolean; parking: string; concierge: string; manager: string;
  pay: PayId; // preferred way to pay
  plan?: CarePlan; // care plan, if chosen
  referral?: string; // this customer's referral code
  account?: "guest" | "phone";
  tankButtons?: "playful" | "classic"; // look of the Feed / light buttons on the tank // how they chose to use the app (saved on this phone until the backend exists)
};
export type HomeType = "house" | "condo" | "town";
export const HOME_TYPES: { id: HomeType; name: string }[] = [{ id: "house", name: "House" }, { id: "condo", name: "Condo or apartment" }, { id: "town", name: "Townhouse" }];
export const EMPTY_PROFILE: Profile = { name: "", phone: "", email: "", street: "", unit: "", postal: "", city: "Toronto", access: "", smsEta: true, reminders: true, since: 0, home: "house", elevator: false, parking: "", concierge: "", manager: "", pay: "interac" };
/** Building notes for the technician, from the profile (empty for a house with no notes). */
export const buildingLine = (p: Profile) => p.home === "house" ? "" : [by(HOME_TYPES, p.home)!.name, p.elevator ? "service elevator must be booked" : "", p.parking ? `parking: ${p.parking}` : "", p.concierge ? `concierge: ${p.concierge}` : ""].filter(Boolean).join(" · ");

/* ---------- care plans: regular visits on a subscription ---------- */
export type PlanId = "basic" | "reef" | "all";
export type CarePlan = { id: PlanId; since: number; paused: boolean; skipNext: boolean };
export const PLANS: { id: PlanId; name: string; sub: string; every: RecurId; perks: string[]; extra: number }[] = [
  { id: "basic", name: "Basic care", sub: "Every 4 weeks", every: "w4", perks: ["Routine maintenance every 4 weeks", "Water test with every visit", "8% off every visit"], extra: 0 },
  { id: "reef", name: "Reef care", sub: "Every 2 weeks", every: "w2", perks: ["Maintenance every 2 weeks", "Full reef test: alkalinity, calcium, salinity", "12% off every visit", "Priority emergency visits"], extra: 0 },
  { id: "all", name: "Everything included", sub: "Every 2 weeks, nothing extra to pay", every: "w2", perks: ["Maintenance every 2 weeks", "Emergency visits included, no visit charge", "Two nights of vacation care a year", "Replacement filter media included"], extra: 25 },
];
/** Monthly price of a plan for a tank: the visit price with the plan's discount, times visits per month, plus extras. */
export function planMonthly(id: PlanId, t: { type: TankType; size: SizeId }, city: string, postal?: string) {
  const pl = by(PLANS, id)!;
  const q = quote({ service: "clean", type: t.type, size: t.size, recur: pl.every, city, postal });
  return Math.round((q.monthly + pl.extra * 1.13) );
}
export const referralCode = (name: string) => ((name.trim().split(/\s+/)[0] || "PETME").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6) || "PETME") + "20";
export const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
export const addressLine = (p: Pick<Profile, "street" | "unit" | "postal">) => [p.unit ? `${p.unit}-${p.street}` : p.street, p.postal.toUpperCase()].filter((x) => x.trim()).join(", ");
export const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
export const validPostal = (s: string) => /^[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d$/.test(s.trim());
export const phoneOk = (s: string) => s.replace(/\D/g, "").length >= 7;

/** What to do when the power goes out (winter card on Tanks, and Help). */
export const OUTAGE_STEPS: [string, string][] = [
  ["Keep the heat in", "Wrap the tank in blankets or towels and cover the top, leaving a small gap for air. Close nearby doors and windows."],
  ["Don't feed", "With the filter off, food and waste foul the water fast. Fish are fine without food for a few days."],
  ["Get air into the water", "Run a battery air pump if you have one. If not, gently stir or pour some tank water back in every 30 minutes."],
  ["Warm it slowly if it gets cold", "Below 22 °C (72 °F), float sealed bottles of warm tap water and swap them as they cool. Never add hot water to the tank."],
  ["When the power is back", "Check the heater, filter and pumps restart. If the filter was off for more than 4 hours, rinse its media in tank water before you restart it."],
  ["Call us", "Out for more than 6 hours, or the water below 20 °C (68 °F)? We can bring battery pumps and heaters."],
];

export type PayId = "interac" | "wallet" | "card";
export const PAY_METHODS: { id: PayId; name: string; sub: string; icon: string }[] = [
  { id: "interac", name: "Interac e-Transfer", sub: "We email you a request after the visit", icon: "send" },
  { id: "wallet", name: "Apple Pay or Google Pay", sub: "Pay from your phone", icon: "phone" },
  { id: "card", name: "Credit or debit card", sub: "Visa, Mastercard, Amex", icon: "card" },
];
/** Rough minutes until the technician arrives after tapping "On my way": 8 min + 1.3 min per km of road, less time already passed. */
export const etaMinutes = (b: Pick<Booking, "enRouteAt" | "km">, now = Date.now()) => b.enRouteAt ? Math.max(2, Math.round(8 + 1.3 * (b.km || 12) - (now - b.enRouteAt) / 60000)) : 0;

export type Booking = {
  id: string;
  ref: string;
  service: ServiceId;
  type: TankType;
  size: SizeId;
  tankName: string;
  tankId?: string; // which of the customer's tanks (missing on bookings saved before multiple tanks)
  city: string;
  zone?: string; // only on bookings saved before distance pricing
  km?: number; // estimated one-way km from the base
  recur: RecurId;
  date: string; // YYYY-MM-DD
  win: string;
  name: string;
  phone: string;
  address?: string; // street, unit and postal code for the visit
  notes: string;
  sms: boolean;
  wishlist: string[];
  base: number;
  discAmt: number;
  travel: number; // travel charge, shown inside the service price
  subtotal: number; // service charge before tax
  tax: number;
  total: number; // service charge, paid after the visit
  monthly: number;
  bookFee?: number; // booking charge before tax, paid when booking (missing on bookings saved before this existed)
  bookTax?: number; // 0 on new bookings; older bookings saved on the phone may have HST here
  bookTotal?: number;
  cancelledAt?: number;
  bookRefunded?: boolean; // set on cancel: true when the booking charge went back to the customer
  status: Status;
  example: boolean;
  createdAt: number;
  completedAt?: number;
  results?: Record<string, number>;
  techNotes?: string;
  media?: TankMedia; // tank video the technician recorded at this visit
  away?: AwayPlan & { leave: string; back: string; days: string[] }; // vacation care: the trip and each visit day
  pay?: PayId; // how the customer chose to pay (recorded, not charged, until payments are connected)
  coi?: boolean; // send our certificate of insurance to the building before the visit
  building?: string; // condo / building notes for the technician, copied from the profile
  enRouteAt?: number; // technician tapped "On my way"
  before?: TankMedia; // photo before the work (technician)
  after?: TankMedia; // photo after the work (technician)
};

export const SIZES: { id: SizeId; name: string; short: string; gal: number }[] = [
  { id: "s", name: "Up to 30", short: "≤30", gal: 30 },
  { id: "m", name: "31 to 75", short: "31–75", gal: 75 },
  { id: "l", name: "76 to 150", short: "76–150", gal: 150 },
  { id: "xl", name: "Over 150", short: "150+", gal: 200 },
];

export const TYPES: { id: TankType; name: string; short: string; mult: number; chem: "fresh" | "salt" }[] = [
  { id: "fresh", name: "Freshwater", short: "Freshwater", mult: 1, chem: "fresh" },
  { id: "planted", name: "Planted", short: "Planted", mult: 1.1, chem: "fresh" },
  { id: "salt", name: "Saltwater reef", short: "Saltwater", mult: 1.4, chem: "salt" },
];

/* Prices: starter numbers set against GTA aquarium services in December 2026 (CAD, before HST and travel):
 * maintenance about $95 to $180 a visit (reef at the top), moves from about $499, in-home water testing $50 to $150,
 * emergency call-outs about $125 to $150 plus parts, fish-sitting drop-ins about $35 to $75 a visit. */
export const SERVICES: {
  id: ServiceId; icon: string; name: string; tag: string; blurb: string;
  base: Record<SizeId, number>; hours: Record<SizeId, number>; typeMult: boolean;
}[] = [
  { id: "clean", icon: "drop", name: "Routine maintenance", tag: "Water change and full tank care", blurb: "Water test, 20 to 30% water change, glass and decor clean, filter media rinse, equipment check.", base: { s: 95, m: 125, l: 165, xl: 230 }, hours: { s: 1.25, m: 1.75, l: 2.5, xl: 3.5 }, typeMult: true },
  { id: "consult", icon: "flask", name: "Water chemistry and advice", tag: "Full test and a written plan", blurb: "In-home assessment, full water test, stocking and care advice, then a written plan for your tank.", base: { s: 95, m: 105, l: 115, xl: 135 }, hours: { s: 1, m: 1, l: 1, xl: 1 }, typeMult: false },
  { id: "setup", icon: "tank", name: "New tank setup", tag: "From empty stand to cycling tank", blurb: "Placement and leveling, equipment, filling, aquascape, and a cycling plan before fish go in.", base: { s: 199, m: 299, l: 449, xl: 699 }, hours: { s: 2.5, m: 3.5, l: 5, xl: 7 }, typeMult: true },
  { id: "move", icon: "truck", name: "Tank move", tag: "Livestock kept safe the whole way", blurb: "Bag livestock in tank water, drain and pack, transport, re-level and refill at the new address.", base: { s: 399, m: 499, l: 699, xl: 999 }, hours: { s: 3, m: 4, l: 6, xl: 8 }, typeMult: true },
  { id: "emergency", icon: "bolt", name: "Emergency visit", tag: "Leaks, crashes, failed equipment", blurb: "Same or next day. Stop the problem, test the water, move livestock to safety if needed.", base: { s: 165, m: 185, l: 215, xl: 255 }, hours: { s: 1.5, m: 1.5, l: 1.5, xl: 1.5 }, typeMult: false },
  { id: "away", icon: "plane", name: "Vacation care", tag: "Feeding and checks while you're away", blurb: "We visit while you travel: feed measured portions, check every fish and the equipment, and send you a photo and a note after each visit.", base: { s: 39, m: 42, l: 49, xl: 59 }, hours: { s: 0.5, m: 0.5, l: 0.6, xl: 0.75 }, typeMult: false },
];

/* ---------- vacation care: visits while the customer is away ---------- */
export type AwayLevel = "feed" | "check" | "full";
export type AwayAddon = "meet" | "feeder" | "plants";
export type AwayPlan = { level: AwayLevel; nights: number; every: number; addons: AwayAddon[] };
export const AWAY_DEFAULT: AwayPlan = { level: "check", nights: 7, every: 2, addons: ["meet"] };
/** Per-visit prices by tank size (starter numbers). Travel is added per visit and folded in, like every service. */
export const AWAY_LEVELS: { id: AwayLevel; name: string; sub: string; does: string[]; price: Record<SizeId, number>; hours: number }[] = [
  { id: "feed", name: "Feeding visit", sub: "Quick drop-in", does: ["Measured feeding", "Every fish counted and checked", "Heater, filter and lights checked", "Photo and a note sent to you"], price: { s: 39, m: 42, l: 49, xl: 59 }, hours: 0.5 },
  { id: "check", name: "Feed and check", sub: "Most popular", does: ["Everything in a feeding visit", "Water test: ammonia, nitrite, nitrate, pH", "Top up evaporated water", "Glass wiped, filter intake cleared"], price: { s: 55, m: 62, l: 72, xl: 85 }, hours: 0.75 },
  { id: "full", name: "Full holiday care", sub: "Trips of a week or more", does: ["Everything in feed and check", "Partial water change", "Filter media rinse", "Same technician every visit"], price: { s: 75, m: 89, l: 105, xl: 129 }, hours: 1 },
];
export const AWAY_EVERY = [
  { id: 1, name: "Every day", sub: "Young fish, reefs" },
  { id: 2, name: "Every 2 days", sub: "Most tanks" },
  { id: 3, name: "Every 3 days", sub: "Hardy fish" },
];
export const AWAY_ADDONS: { id: AwayAddon; name: string; sub: string; price: number }[] = [
  { id: "meet", name: "Meet before you leave", sub: "Key pickup, a walk-through of your tank and feeding, key back when you're home", price: 25 },
  { id: "feeder", name: "Set up an automatic feeder", sub: "Fewer visits on long trips; we set and test it on your fish's food (feeder not included)", price: 35 },
  { id: "plants", name: "Water your houseplants too", sub: "While we're there, at every visit", price: 5 },
];
/** Share of the usual travel charge on each vacation-care visit (visits are grouped on a route). */
export const AWAY_TRAVEL_SHARE = 0.5;
/** Longer trips (7 visits or more) save 10% on visits. */
export const AWAY_LONG_DISC = 0.1;
/** Visit days for a trip: leave on `leave`, back after `nights` nights, a visit every `every` days in between. */
export function awayDays(leave: string, plan: Pick<AwayPlan, "nights" | "every">) {
  const out: string[] = [];
  for (let d = plan.every; d < plan.nights; d += plan.every) { const x = parseIso(leave); x.setDate(x.getDate() + d); out.push(iso(x)); }
  if (!out.length) { const x = parseIso(leave); x.setDate(x.getDate() + Math.max(1, Math.floor(plan.nights / 2))); out.push(iso(x)); }
  return out;
}
export const awayVisits = (plan: Pick<AwayPlan, "nights" | "every">) => awayDays("2026-01-05", plan).length;
export const backDate = (leave: string, nights: number) => { const x = parseIso(leave); x.setDate(x.getDate() + nights); return iso(x); };

const TASKS: Record<ServiceId, string[]> = {
  clean: ["Water test: ammonia, nitrite, nitrate, pH", "Partial water change, 20 to 30%", "Glass, decor and gravel cleaning", "Filter media rinse in tank water", "Equipment check: heater, pumps, lights", "Livestock health check"],
  consult: ["Tank and equipment review", "Full water test", "Stocking and feeding discussion", "Written care plan sent"],
  setup: ["Site check: level floor, power, stand", "Tank and equipment placement", "Fill and condition water", "Filter, heater and lighting set up", "Aquascape", "Cycling plan explained"],
  move: ["Livestock bagged in tank water", "Drain, pack equipment, save water", "Transport to new address", "Re-level and refill", "Equipment restart and leak check", "Livestock acclimated"],
  emergency: ["Find and stop the problem", "Emergency water test", "Livestock moved to safety if needed", "Repair or replace equipment", "Follow-up plan agreed"],
  away: ["Feed the measured portion", "Count and check every fish", "Heater, filter and lights working", "Lock up and send the customer a photo and a note"],
};
const SALT_TASKS = ["Protein skimmer cup cleaned", "Salinity checked and topped off"];

export const RECUR: { id: RecurId; name: string; sub: string; disc: number; perMonth: number }[] = [
  { id: "once", name: "One visit", sub: "No plan", disc: 0, perMonth: 0 },
  { id: "w4", name: "Every 4 wks", sub: "8% off", disc: 0.08, perMonth: 13 / 12 },
  { id: "w2", name: "Every 2 wks", sub: "12% off", disc: 0.12, perMonth: 26 / 12 },
];

export const WINDOWS = [
  { id: "am", icon: "sunrise", name: "9:00 AM – 12:00 PM", start: "9:00 AM", hour: 9, sub: "Morning window" },
  { id: "mid", icon: "sun", name: "12:00 PM – 3:00 PM", start: "12:00 PM", hour: 12, sub: "Midday window" },
  { id: "pm", icon: "moon", name: "3:00 PM – 6:00 PM", start: "3:00 PM", hour: 15, sub: "Late afternoon window" },
];

/* ---------- travel: charged by distance from the PetMe base ---------- */
// Technicians start from Bramalea City Centre in Brampton. Each city is priced from its centre,
// so the distance is an estimate until we geocode real addresses.
export const BASE = { name: "Bramalea City Centre", lat: 43.7166, lng: -79.7234 };
/** City centres [lat, lng]. Order is the order shown in the city picker. */
export const CITIES: Record<string, [number, number]> = {
  Brampton: [43.6831, -79.7663], Mississauga: [43.589, -79.6441], Toronto: [43.6532, -79.3832], Vaughan: [43.8361, -79.4983],
  "Halton Hills": [43.647, -79.903], Milton: [43.5183, -79.8774], Oakville: [43.4675, -79.6877], King: [43.926, -79.528],
  "Richmond Hill": [43.8828, -79.4403], Markham: [43.8561, -79.337], Burlington: [43.3255, -79.799], Aurora: [44.0065, -79.4504],
  Newmarket: [44.0592, -79.4613], "Whitchurch-Stouffville": [43.971, -79.245], Pickering: [43.8384, -79.0868], Ajax: [43.8509, -79.0204],
  Whitby: [43.8975, -78.9429], Oshawa: [43.8971, -78.8658],
};
export const ROAD_FACTOR = 1.3; // straight-line distance x 1.3 ~ driving distance in the GTA
export const TRAVEL_FREE_KM = 10; // no travel charge within this many km of the base
export const TRAVEL_PER_KM = 1; // $ per km beyond the free distance (one way), before HST
export const TRAVEL_COST_PER_KM = 0.3; // our driving cost per km, counted both ways, for margins
/** Estimated one-way driving distance from the base to a point, in whole km. */
function kmTo(lat: number, lng: number) {
  const rad = Math.PI / 180, dLat = (lat - BASE.lat) * rad, dLng = (lng - BASE.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(BASE.lat * rad) * Math.cos(lat * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * ROAD_FACTOR);
}
/** The postal area (first three characters, e.g. "M5V") in a postal code or a typed address, if we know where it is. */
export function areaOf(text?: string) {
  if (!text) return undefined;
  const t = text.toUpperCase();
  const m = t.match(/\b([A-Z]\d[A-Z])[ -]?\d[A-Z]\d\b/) || t.match(/^\s*([A-Z]\d[A-Z])\s*$/);
  return m && FSA[m[1]] ? m[1] : undefined;
}
/** Estimated one-way driving distance from the base, in whole km: to the postal area of the address when we
 *  know it (so travel is priced for the customer's own address), otherwise to the city centre. */
export function roadKm(city: string, postal?: string) {
  const a = areaOf(postal);
  if (a) return kmTo(FSA[a][0], FSA[a][1]);
  const c = CITIES[city];
  return c ? kmTo(c[0], c[1]) : 0;
}
export const travelFee = (km: number) => Math.round(Math.max(0, km - TRAVEL_FREE_KM) * TRAVEL_PER_KM);
/** Travel cost for bookings saved before distance pricing, which only stored a zone. */
const LEGACY_ZONE_COST: Record<string, number> = { A: 12, B: 18, C: 24 };
export const HST = 0.13;
export const LABOUR = 32;
export const SUPPLY = 0.1;
/** Flat booking charge (no HST), paid when the customer books. When the visit goes ahead it counts toward the
 *  service charge, so only the rest is paid after the work. Cancelled visits: refunded more than REFUND_HOURS ahead. */
export const BOOKING_FEE = 25;
/** The booking charge is refunded when the customer cancels more than this many hours before the arrival window starts. */
export const REFUND_HOURS = 24;

export function by<T extends { id: string }>(list: T[], id: string): T | undefined {
  return list.find((x) => x.id === id);
}
const round2 = (n: number) => Math.round(n * 100) / 100;

export function quote(s: { service: ServiceId; type: TankType; size: SizeId; recur: RecurId; city: string; away?: AwayPlan; postal?: string }) {
  const svc = by(SERVICES, s.service)!;
  const type = by(TYPES, s.type)!;
  let base = svc.base[s.size];
  if (svc.typeMult) base *= type.mult;
  base = Math.round(base / 5) * 5;
  const rec = svc.id === "clean" ? by(RECUR, s.recur) : undefined;
  let discAmt = rec ? Math.round(base * rec.disc) : 0;
  const km = roadKm(s.city, s.postal);
  let travel = travelFee(km);
  // Vacation care: a price per visit (level and tank size) times the visits, plus add-ons; travel is per visit.
  let visits = 0, perVisit = 0, addons = 0;
  if (svc.id === "away") {
    const plan = s.away || AWAY_DEFAULT;
    const lv = by(AWAY_LEVELS, plan.level)!;
    visits = awayVisits(plan);
    const extra = plan.addons.includes("plants") ? 5 : 0;
    travel = Math.round(travel * AWAY_TRAVEL_SHARE); // repeat visits are planned on a route, so each carries part of the trip
    perVisit = lv.price[s.size] + extra + travel;
    addons = AWAY_ADDONS.filter((a) => a.id !== "plants" && plan.addons.includes(a.id)).reduce((n, a) => n + a.price, 0);
    base = (lv.price[s.size] + extra) * visits + addons;
    travel = travel * (visits + (plan.addons.includes("meet") ? 1 : 0));
    discAmt = visits >= 7 ? Math.round((lv.price[s.size] + extra) * visits * AWAY_LONG_DISC) : 0;
  }
  const subtotal = base - discAmt + travel;
  const tax = round2(subtotal * HST);
  const total = round2(subtotal + tax);
  const monthly = rec && rec.perMonth ? round2(total * rec.perMonth) : 0;
  const bookFee = BOOKING_FEE;
  const bookTax = 0; // the booking charge has no HST; HST applies to the service charge only
  const bookTotal = round2(bookFee + bookTax);
  const due = round2(Math.max(0, total - bookTotal)); // after the visit: the service charge less the booking charge already paid
  return { svc, base, discAmt, km, travel, subtotal, tax, total, monthly, bookFee, bookTax, bookTotal, due, visits, perVisit, addons };
}

/** Start of the arrival window, as a timestamp. */
export function visitStart(b: Pick<Booking, "date" | "win">) {
  const d = parseIso(b.date);
  d.setHours(by(WINDOWS, b.win)?.hour ?? 9, 0, 0, 0);
  return d.getTime();
}
/** Would the booking charge be refunded if the customer cancelled at `now`? */
export const refundable = (b: Booking, now = Date.now()) => visitStart(b) - now > REFUND_HOURS * 3600e3;
/** Patch for a cancellation. When PetMe cancels or declines, the customer is always refunded. */
export function cancelPatch(b: Booking, by: "customer" | "petme", now = Date.now()): Partial<Booking> {
  return { status: "cancelled", cancelledAt: now, bookRefunded: by === "petme" || refundable(b, now) };
}
export const restorePatch: Partial<Booking> = { status: "new", cancelledAt: undefined, bookRefunded: undefined };

/** Booking charge already paid; the full amount for the visit (the booking charge counts toward it, so it is the
 *  service charge); and what is left to pay after the visit. */
export const bookingPaid = (b: Booking) => b.bookTotal || 0;
export const grandTotal = (b: Booking) => round2(Math.max(b.total || 0, bookingPaid(b)));
export const dueAfter = (b: Booking) => round2(Math.max(0, (b.total || 0) - bookingPaid(b)));
/** What the customer has actually paid for a visit so far, after any refund. */
export function paidSoFar(b: Booking) {
  if (b.status === "done") return grandTotal(b);
  if (b.status === "cancelled") return b.bookRefunded ? 0 : bookingPaid(b);
  return bookingPaid(b);
}
/** Pre-tax revenue for a visit: service charge plus booking charge. */
export const revenue = (b: Booking) => b.subtotal || 0; // the booking charge is part of the service charge, not extra

export function econ(b: Booking) {
  const svc = by(SERVICES, b.service);
  if (!svc || !b.subtotal) return null;
  const hours = b.away ? (by(AWAY_LEVELS, b.away.level)?.hours || 0.5) * (b.away.days?.length || 1) : svc.hours[b.size] || 1;
  const rev = revenue(b);
  const margin = rev - hours * LABOUR - (b.km != null ? 2 * b.km * TRAVEL_COST_PER_KM : LEGACY_ZONE_COST[b.zone || "A"] || 12) - b.subtotal * SUPPLY;
  return { margin, pct: margin / rev };
}

export function tasksFor(b: Pick<Booking, "service" | "type"> & { away?: Booking["away"] }) {
  let t = [...(TASKS[b.service] || [])];
  if (chemOf(b.type) === "salt" && (b.service === "clean" || b.service === "setup")) t = t.concat(SALT_TASKS);
  if (b.service === "away" && (b as Booking).away) {
    const a = (b as Booking).away!;
    if (a.level !== "feed") t.splice(3, 0, "Water test and top-up", "Wipe the glass, clear the filter intake");
    if (a.level === "full") t.splice(5, 0, "Partial water change");
    if (a.addons.includes("plants")) t.push("Water the houseplants");
  }
  return t;
}

/* ---------- water chemistry: [optimal lo, optimal hi, watch lo, watch hi] ---------- */
export type Metric = { id: string; label: string; unit: string; dec: number; fresh?: number[]; salt?: number[] };
export const METRICS: Metric[] = [
  { id: "temp", label: "Temp", unit: "°C", dec: 1, fresh: [24, 27, 22, 29], salt: [24.5, 26.5, 23.5, 27.5] },
  { id: "ph", label: "pH level", unit: "", dec: 2, fresh: [6.5, 7.8, 6, 8.2], salt: [8, 8.4, 7.8, 8.5] },
  { id: "sal", label: "Salinity", unit: "SG", dec: 3, salt: [1.024, 1.026, 1.022, 1.027] },
  { id: "alk", label: "Alkalinity", unit: "dKH", dec: 1, salt: [7, 11, 6, 12] },
  { id: "ca", label: "Calcium", unit: "ppm", dec: 0, salt: [400, 450, 380, 480] },
  { id: "nh3", label: "Ammonia", unit: "ppm", dec: 2, fresh: [0, 0.02, 0, 0.25], salt: [0, 0.02, 0, 0.1] },
  { id: "no2", label: "Nitrite", unit: "ppm", dec: 2, fresh: [0, 0.02, 0, 0.25], salt: [0, 0.05, 0, 0.2] },
  { id: "no3", label: "Nitrate", unit: "ppm", dec: 0, fresh: [0, 40, 0, 80], salt: [1, 15, 0, 30] },
];
export const chemOf = (type: TankType) => (by(TYPES, type) || TYPES[0]).chem;
export const metricsFor = (type: TankType) => METRICS.filter((m) => m[chemOf(type)]);
export type Level = "ok" | "warn" | "crit";
export function judge(m: Metric, v: number, type: TankType): { level: Level; label: string; range: number[] } {
  const r = m[chemOf(type)]!;
  if (v >= r[0] && v <= r[1]) return { level: "ok", label: "Optimal", range: r };
  if (v >= r[2] && v <= r[3]) return { level: "warn", label: "Watch", range: r };
  return { level: "crit", label: "Act now", range: r };
}
export const SAMPLE_READINGS: Record<"fresh" | "salt", Record<string, number>> = {
  salt: { temp: 25.6, ph: 8.21, sal: 1.025, alk: 8.6, ca: 430, nh3: 0, no2: 0, no3: 6 },
  fresh: { temp: 25.2, ph: 7.2, nh3: 0, no2: 0, no3: 22 },
};

/* ---------- livestock ---------- */
/** `wiki`: Wikipedia page titles to try, in order, for the species photo (see src/speciesPhoto.ts).
 *  The record fields describe the customer's own animals (sample values until technicians keep them):
 *  `ageAtAdd` estimated age in months when it joined the tank, `addedMonthsAgo`, `health` and `healthNote`. */
export type Health = "good" | "watch" | "sick";
export type Critter = {
  name: string; kind: "fish" | "inv"; qty: number; role: string; color: string; art: string; wiki: string[];
  ageAtAdd: number; addedMonthsAgo: number; health: Health; healthNote: string;
  /** Customer changes, shown to the technician: `byCustomer` added by the customer, `addedAt` when (replaces
   *  addedMonthsAgo), `was` the quantity before the customer first changed it, `changedAt` the last change. */
  byCustomer?: boolean; addedAt?: number; was?: number; changedAt?: number;
};
export const STOCK: Record<"fresh" | "salt", Critter[]> = {
  salt: [
    { name: "Ocellaris clownfish", kind: "fish", qty: 2, role: "Hosts near the rockwork", color: "#F97316", art: "clown", wiki: ["Ocellaris clownfish"], ageAtAdd: 6, addedMonthsAgo: 14, health: "good", healthNote: "Bright colour, eating well and hosting the anemone." },
    { name: "Yellow watchman goby", kind: "fish", qty: 1, role: "Sand dweller", color: "#FACC15", art: "goby", wiki: ["Yellow prawn-goby", "Cryptocentrus cinctus"], ageAtAdd: 8, addedMonthsAgo: 11, health: "good", healthNote: "Keeps its burrow tidy and comes out at feeding time." },
    { name: "Banggai cardinalfish", kind: "fish", qty: 3, role: "Hovers mid-water", color: "#CBD5E1", art: "cardinal", wiki: ["Banggai cardinalfish"], ageAtAdd: 5, addedMonthsAgo: 4, health: "watch", healthNote: "One of the three is hiding more than usual. Watch that it eats at each feeding." },
    { name: "Skunk cleaner shrimp", kind: "inv", qty: 1, role: "Cleaner", color: "#F43F5E", art: "cleaner", wiki: ["Lysmata amboinensis"], ageAtAdd: 4, addedMonthsAgo: 9, health: "good", healthNote: "Moulted last month, which is a healthy sign." },
    { name: "Turbo snails", kind: "inv", qty: 5, role: "Algae grazers", color: "#A3A380", art: "turbo", wiki: ["Turbo fluctuosus", "Turbo (gastropod)"], ageAtAdd: 6, addedMonthsAgo: 9, health: "good", healthNote: "All five active on the glass and rock." },
  ],
  fresh: [
    { name: "Neon tetra", kind: "fish", qty: 10, role: "Schooling, mid-water", color: "#38BDF8", art: "neon", wiki: ["Neon tetra"], ageAtAdd: 4, addedMonthsAgo: 10, health: "good", healthNote: "Schooling tightly with strong colour." },
    { name: "Panda corydoras", kind: "fish", qty: 6, role: "Bottom forager", color: "#E2E8F0", art: "panda", wiki: ["Corydoras panda", "Corydoras"], ageAtAdd: 6, addedMonthsAgo: 10, health: "good", healthNote: "Busy on the sand with full barbels." },
    { name: "Bristlenose pleco", kind: "fish", qty: 1, role: "Algae grazer", color: "#78716C", art: "pleco", wiki: ["Ancistrus", "Ancistrus cirrhosus"], ageAtAdd: 7, addedMonthsAgo: 18, health: "watch", healthNote: "Fin edges slightly ragged. Your technician will check the water flow next visit." },
    { name: "Amano shrimp", kind: "inv", qty: 4, role: "Clean-up crew", color: "#94A3B8", art: "amano", wiki: ["Caridina multidentata"], ageAtAdd: 3, addedMonthsAgo: 8, health: "good", healthNote: "All four grazing and moulting normally." },
    { name: "Nerite snails", kind: "inv", qty: 3, role: "Glass and rock grazers", color: "#B45309", art: "nerite", wiki: ["Vittina natalensis", "Zebra nerite", "Neritidae"], ageAtAdd: 5, addedMonthsAgo: 8, health: "good", healthNote: "Active, with no shell damage." },
  ],
};
/** The livestock list for a tank: the customer's own list once edited, the sample list before that. A tank whose
 *  water type changed after editing starts with an empty list for the new water. */
export const stockOf = (t: Tank): Critter[] => {
  const chem = chemOf(t.type);
  if (!t.stock) return STOCK[chem];
  return t.stockChem === chem ? t.stock : [];
};
/** Species the customer can add from the list, for the tank's water: the ones in the sample lists and the suggestions. */
export function stockChoices(chem: "fresh" | "salt"): Critter[] {
  const ideas: Critter[] = IDEAS[chem].map((f) => ({
    name: f.name, kind: "fish", qty: 1, role: f.tags.join(", "), color: f.color, art: f.id, wiki: f.wiki,
    ageAtAdd: 3, addedMonthsAgo: 0, health: "good", healthNote: "",
  }));
  return [...STOCK[chem].map((c) => ({ ...c })), ...ideas];
}
/** A species the customer just added: their record starts today, in good health until a technician checks. */
export function newCritter(from: Critter | { name: string; kind: "fish" | "inv" }, qty: number): Critter {
  const base: Critter = "art" in from ? from : { name: from.name, kind: from.kind, qty, role: from.kind === "fish" ? "Fish" : "Invertebrate", color: "#94A3B8", art: from.kind === "fish" ? "fish" : "inv", wiki: [from.name], ageAtAdd: 3, addedMonthsAgo: 0, health: "good", healthNote: "" };
  const now = Date.now();
  return { ...base, qty, ageAtAdd: 3, addedMonthsAgo: 0, addedAt: now, changedAt: now, byCustomer: true, was: undefined, health: "good", healthNote: "Added by you. Your technician will check on them at the next visit." };
}
/** The tank with a new livestock list (saved for its current water type). */
export const withStock = (t: Tank, stock: Critter[]): Tank => ({ ...t, stock, stockChem: chemOf(t.type) });
/** Add animals to a list: more of a species already there, or a new row. `who` marks who made the change. */
export function addToStock(stock: Critter[], c: Critter, qty: number): Critter[] {
  const have = stock.find((x) => x.name.toLowerCase() === c.name.toLowerCase());
  if (have) return stock.map((x) => (x === have ? changeQty(x, x.qty + qty) : x));
  return [...stock, newCritter(c, qty)];
}
/** A customer's change of quantity, remembering what it was so the technician can see it. */
export const changeQty = (c: Critter, qty: number): Critter =>
  ({ ...c, qty, was: c.byCustomer ? undefined : c.was ?? c.qty, changedAt: Date.now() });
/** Months since a customer change, rounded down. */
const monthsSince = (t: number) => Math.max(0, Math.floor((Date.now() - t) / (30.44 * 864e5)));

/** The customer's own animals of one species, as shown when they tap one: estimated age, time in the tank, health. */
export function fishRecord(c: Critter) {
  const months = (n: number) => {
    const y = Math.floor(n / 12), m = n % 12;
    return [y ? `${y} year${y > 1 ? "s" : ""}` : "", m ? `${m} month${m > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ") || "Under a month";
  };
  const inMonths = c.addedAt ? monthsSince(c.addedAt) : c.addedMonthsAgo;
  const since = c.addedAt ? new Date(c.addedAt) : new Date(); if (!c.addedAt) since.setMonth(since.getMonth() - c.addedMonthsAgo);
  return {
    age: "About " + months(c.ageAtAdd + inMonths).toLowerCase().replace(/^under/, "under"),
    since: `${MON[since.getMonth()]} ${since.getFullYear()}`,
    inTank: months(inMonths),
    health: c.health,
    note: c.healthNote,
    qty: c.qty,
  };
}
export type FishRecord = ReturnType<typeof fishRecord>;

/* ---------- buying fish ---------- */
/** Starter shop prices (CAD, before HST) and how many to buy: schooling fish come in groups. */
export const SHOP: Record<string, { price: number; min: number; max: number; unit: string }> = {
  firefish: { price: 39.99, min: 1, max: 2, unit: "fish" },
  gramma: { price: 44.99, min: 1, max: 1, unit: "fish" },
  mandarin: { price: 59.99, min: 1, max: 1, unit: "fish" },
  coralbeauty: { price: 79.99, min: 1, max: 1, unit: "fish" },
  rasbora: { price: 4.99, min: 8, max: 20, unit: "fish" },
  gourami: { price: 9.99, min: 1, max: 4, unit: "fish" },
  otocinclus: { price: 6.99, min: 4, max: 10, unit: "fish" },
  kuhli: { price: 5.99, min: 3, max: 10, unit: "fish" },
};
/** Two-hour delivery windows. A window can be picked for today only if it starts at least 2 hours from now. */
export const DELIVERY_WINDOWS = [
  { id: "d9", name: "9 – 11 AM", start: 9 },
  { id: "d12", name: "12 – 2 PM", start: 12 },
  { id: "d15", name: "3 – 5 PM", start: 15 },
  { id: "d18", name: "6 – 8 PM", start: 18 },
  { id: "d20", name: "8 – 10 PM", start: 20 },
];
export const DELIVERY_FEE = 19; // separate delivery, includes acclimating the fish into the tank
export const SAME_DAY_FEE = 29; // delivery today
export type OrderMode = "visit" | "delivery";
export type Order = {
  id: string; ref: string; tankId: string; tankName: string; fishId: string; fishName: string; qty: number; unit: number;
  mode: OrderMode; bookingId?: string; date: string; win: string; // win: a DELIVERY_WINDOWS id, or the visit's window for "visit"
  subtotal: number; delivery: number; tax: number; total: number;
  status: "placed" | "delivered" | "cancelled"; createdAt: number;
};
export function quoteOrder(fishId: string, qty: number, mode: OrderMode, date: string) {
  const unit = SHOP[fishId]?.price || 0;
  const subtotal = round2(unit * qty);
  const delivery = mode === "visit" ? 0 : date === todayIso() ? SAME_DAY_FEE : DELIVERY_FEE;
  const tax = round2((subtotal + delivery) * HST);
  return { unit, subtotal, delivery, tax, total: round2(subtotal + delivery + tax) };
}
/** Windows still open on a given day (today: starting at least 2 hours from now). */
export function openWindows(date: string, now = new Date()) {
  if (date !== iso(now)) return DELIVERY_WINDOWS;
  return DELIVERY_WINDOWS.filter((w) => w.start >= now.getHours() + 2);
}
/** The next 7 delivery days, starting today if a window is still open today. */
export function deliveryDays(now = new Date()) {
  const out: { id: string; dw: string; dn: number; dm: string }[] = [];
  const d = new Date(now);
  if (!openWindows(iso(d), now).length) d.setDate(d.getDate() + 1);
  for (let i = 0; i < 7; i++, d.setDate(d.getDate() + 1)) out.push({ id: iso(d), ...dayParts(d) });
  return out;
}

export type Idea = { id: string; name: string; sci: string; minGal: number; fit: "good" | "caution"; color: string; note: string; tags: string[]; wiki: string[] };
export const IDEAS: Record<"fresh" | "salt", Idea[]> = {
  salt: [
    { id: "firefish", wiki: ["Nemateleotris magnifica"], name: "Firefish goby", sci: "Nemateleotris magnifica", minGal: 20, fit: "good", color: "#F43F5E", note: "Peaceful hoverer that stays near a bolt hole. Safe with corals and with clownfish.", tags: ["Reef safe", "Peaceful"] },
    { id: "gramma", wiki: ["Royal gramma", "Gramma loreto"], name: "Royal gramma", sci: "Gramma loreto", minGal: 30, fit: "good", color: "#A855F7", note: "Purple and yellow cave dweller. Hardy and calm, but keep only one per tank.", tags: ["Reef safe", "One per tank"] },
    { id: "mandarin", wiki: ["Mandarinfish", "Synchiropus splendidus"], name: "Mandarin dragonet", sci: "Synchiropus splendidus", minGal: 30, fit: "caution", color: "#22D3EE", note: "Eats live copepods almost all day. Only for mature tanks with plenty of live rock.", tags: ["Needs mature tank", "Slow feeder"] },
    { id: "coralbeauty", wiki: ["Centropyge bispinosa"], name: "Coral beauty angelfish", sci: "Centropyge bispinosa", minGal: 70, fit: "caution", color: "#6366F1", note: "Bright dwarf angel. May nip some soft and LPS corals, so watch it closely.", tags: ["Reef with caution", "Semi-aggressive"] },
  ],
  fresh: [
    { id: "rasbora", wiki: ["Harlequin rasbora"], name: "Harlequin rasbora", sci: "Trigonostigma heteromorpha", minGal: 10, fit: "good", color: "#FB923C", note: "Calm schooling fish. Keep in a group of eight or more for best colour.", tags: ["Peaceful", "School of 8+"] },
    { id: "gourami", wiki: ["Honey gourami", "Trichogaster chuna"], name: "Honey gourami", sci: "Trichogaster chuna", minGal: 10, fit: "good", color: "#F59E0B", note: "Gentle centrepiece fish that likes floating plants and slow flow.", tags: ["Peaceful", "Plant friendly"] },
    { id: "otocinclus", wiki: ["Otocinclus", "Otocinclus vittatus"], name: "Otocinclus", sci: "Otocinclus spp.", minGal: 20, fit: "caution", color: "#A3A380", note: "Excellent algae eater, but delicate when new. Add only to a stable, mature tank.", tags: ["Needs mature tank", "Group of 4+"] },
    { id: "kuhli", wiki: ["Kuhli loach", "Pangio kuhlii"], name: "Kuhli loach", sci: "Pangio kuhlii", minGal: 20, fit: "good", color: "#EAB308", note: "Shy, eel-like bottom dweller. Needs soft sand and hiding places.", tags: ["Peaceful", "Soft sand"] },
  ],
};
export const ALL_IDEAS = [...IDEAS.salt, ...IDEAS.fresh];

/* ---------- formatting ---------- */
const pad = (n: number) => (n < 10 ? "0" : "") + n;
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => iso(new Date());
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function parseIso(s: string) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); }
export function fmtDate(s: string, withDow = true) {
  if (!s) return "";
  const d = parseIso(s);
  return (withDow ? DOW[d.getDay()] + ", " : "") + MON[d.getMonth()] + " " + d.getDate();
}
export const dayParts = (d: Date) => ({ dw: DOW[d.getDay()], dn: d.getDate(), dm: MON[d.getMonth()] });
export function fmtDur(h: number) {
  const m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60;
  return (hh ? hh + " h" : "") + (hh && mm ? " " : "") + (mm ? mm + " min" : "");
}
export function money(n: number) {
  const neg = n < 0;
  const s = "$" + Math.abs(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return neg ? "−" + s : s;
}
export const money0 = (n: number) => "$" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const newRef = () => "PM-" + Math.random().toString(36).slice(2, 6).toUpperCase();
export const newId = () => "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function dateOptions(service: ServiceId) {
  const out: { id: string; dw: string; dn: number; dm: string }[] = [];
  const d = new Date();
  if (service !== "emergency") d.setDate(d.getDate() + 1);
  for (let i = 0; out.length < 12 && i < 21; i++, d.setDate(d.getDate() + 1)) {
    if (d.getDay() === 0 && service !== "emergency") continue;
    out.push({ id: iso(d), ...dayParts(d) });
  }
  return out;
}

export function makeBooking(
  s: { service: ServiceId; type: TankType; size: SizeId; recur: RecurId; city: string; date: string; win: string; tankName?: string; tankId?: string; away?: AwayPlan; postal?: string },
  contact: { name: string; phone: string; address?: string; notes?: string; sms?: boolean; wishlist?: string[] },
  extra: Partial<Booking> = {}
): Booking {
  const q = quote(s);
  return {
    id: newId(), ref: newRef(),
    service: s.service, type: s.type, size: s.size, tankName: s.tankName || "", tankId: s.tankId, city: s.city, km: q.km,
    recur: s.service === "clean" ? s.recur : "once", date: s.date, win: s.win,
    name: contact.name, phone: contact.phone, address: contact.address || "", notes: contact.notes || "", sms: !!contact.sms, wishlist: contact.wishlist || [],
    base: q.base, discAmt: q.discAmt, travel: q.travel, subtotal: q.subtotal, tax: q.tax, total: q.total, monthly: q.monthly,
    bookFee: q.bookFee, bookTax: q.bookTax, bookTotal: q.bookTotal,
    status: "new", example: false, createdAt: Date.now(),
    ...extra,
  };
}

export function exampleBookings(): Booking[] {
  const at = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return d; };
  const d0 = at(-6);
  const A = { name: "Sample customer A", phone: "416 555 0148", notes: "Clownfish pair. Dog at home." };
  const rows = [
    makeBooking({ service: "clean", type: "salt", size: "m", recur: "w2", city: "Toronto", date: iso(d0), win: "am", tankName: "Living room reef" }, A,
      { example: true, status: "done", completedAt: d0.getTime() + 2 * 3600e3, results: { temp: 25.4, ph: 8.18, sal: 1.025, alk: 8.2, ca: 425, nh3: 0, no2: 0, no3: 9 }, techNotes: "Water stable. Skimmer cup was full, cleaned it. Nitrate creeping up a little, so feed slightly less between visits." }),
    makeBooking({ service: "clean", type: "salt", size: "m", recur: "w2", city: "Toronto", date: iso(at(1)), win: "am", tankName: "Living room reef" }, A, { example: true, status: "confirmed" }),
    makeBooking({ service: "setup", type: "planted", size: "l", recur: "once", city: "Mississauga", date: iso(at(3)), win: "mid" }, { name: "Sample customer B", phone: "905 555 0172", notes: "New 120 gallon planted tank. Basement, one flight of stairs." }, { example: true }),
    makeBooking({ service: "move", type: "fresh", size: "s", recur: "once", city: "Oakville", date: iso(at(5)), win: "pm" }, { name: "Sample customer C", phone: "905 555 0119", notes: "Moving across town, 29 gallon with cichlids." }, { example: true }),
  ];
  rows.forEach((r, i) => { r.createdAt = Date.now() - (rows.length - i) * 1000; r.id = r.id + i; });
  return rows;
}
