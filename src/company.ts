// Company content for the Help & PetMe page: contact details, about, testimonials, careers, FAQ,
// and the answers the 24/7 support chat gives. Edit this file to change any of it.
//
// BEFORE LAUNCH, replace:
// - CONTACT: the phone number and emails below are placeholders (555 numbers are fictional and
//   .example addresses never deliver), so nobody calls or emails a stranger by mistake.
// - TESTIMONIALS: these are samples written for the prototype and are labelled "Sample review" in
//   the app. Replace them with real reviews (with the customer's permission) and set `sample: false`.

export const CONTACT = {
  phone: "(416) 555-0199", // 24/7 line, emergencies included
  phoneDial: "+14165550199",
  email: "help@petme.example",
  careersEmail: "careers@petme.example",
  hours: "Phone and emergency visits 24/7. Booking help 8 AM – 10 PM.",
  area: "Toronto and the GTA, from Bramalea to Oshawa",
};

export const ABOUT = {
  lead: "PetMe looks after home aquariums across Toronto and the GTA, so you get the calm of a healthy tank without the weekend of buckets and test kits.",
  points: [
    { icon: "drop", title: "Tank care, at your door", text: "Water changes, glass and filter cleaning, water testing and a written report after every visit." },
    { icon: "fish", title: "Fish-first technicians", text: "Every technician keeps tanks themselves, and is trained in freshwater, planted and reef care." },
    { icon: "bolt", title: "Here when it goes wrong", text: "Leaks, cloudy water and failed heaters get a same-day emergency visit, any day of the year." },
    { icon: "truck", title: "Moves and new setups", text: "We move tanks with your fish kept safe the whole way, and set up new tanks from empty to cycled." },
  ],
};

export type Testimonial = { name: string; area: string; tank: string; stars: number; text: string; sample: boolean };
export const TESTIMONIALS: Testimonial[] = [
  { name: "Priya S.", area: "Mississauga", tank: "75 gal reef", stars: 5, text: "Our reef went from cloudy to crystal clear in two visits. The water report after each visit makes it easy to see what changed.", sample: true },
  { name: "Daniel K.", area: "Toronto", tank: "40 gal planted", stars: 5, text: "Booked a tank move across the city. Every fish made it, and the tank was running again the same evening.", sample: true },
  { name: "Aisha M.", area: "Brampton", tank: "29 gal freshwater", stars: 5, text: "Heater died on a Sunday night in January. Someone was here within two hours. Can't recommend them enough.", sample: true },
  { name: "Marco R.", area: "Vaughan", tank: "120 gal freshwater", stars: 4, text: "Fortnightly maintenance means I just enjoy the tank now. Technicians are friendly and explain everything.", sample: true },
];

export type Job = { title: string; type: string; where: string; pay: string; about: string };
export const JOBS: Job[] = [
  { title: "Aquarium technician", type: "Full time", where: "GTA, own vehicle", pay: "$24 – $30 an hour", about: "Run maintenance visits, water tests and small repairs across the GTA. You keep tanks yourself and love explaining what's going on in one." },
  { title: "Reef specialist", type: "Part time", where: "Toronto and Mississauga", pay: "$30 – $38 an hour", about: "Look after our saltwater and reef customers: dosing, coral care, and the tricky fish." },
  { title: "Customer care (evenings)", type: "Part time, remote", where: "Ontario", pay: "$20 – $23 an hour", about: "Answer chats, calls and emails, help customers book, and make sure emergencies reach a technician fast." },
];

export type Faq = { q: string; a: string; keys: string[] };
export const FAQ: Faq[] = [
  { q: "Which areas do you cover?", a: "Toronto and the GTA, from Bramalea and Halton Hills to Oshawa. Travel is included in the price you see when you book, and it depends on your distance from our base in Brampton.", keys: ["area", "where", "city", "cover", "travel", "distance"] },
  { q: "How much does a visit cost?", a: "It depends on the service and your tank's size and type. The Book tab shows the exact price for your tank before you confirm. You pay a $25 booking charge when you book. It comes off your service charge, so after the visit you pay only the rest.", keys: ["cost", "price", "how much", "charge", "pay", "fee"] },
  { q: "Can I cancel or move a visit?", a: "Yes. Cancel more than 24 hours before your visit and the $25 booking charge is refunded. Within 24 hours, it covers the time reserved for your visit. Open the visit in History to cancel it.", keys: ["cancel", "reschedule", "move my", "change my", "refund"] },
  { q: "Do I need to be home?", a: "Not always. Leave access notes in your profile (buzzer, parking, keys) and tick \"I may not be home\" when you book.", keys: ["home", "access", "key", "buzzer", "away"] },
  { q: "Can you look after my fish while I'm on vacation?", a: "Yes. Vacation care is a set of visits while you're away: measured feeding, a check on every fish and the equipment, and a photo and a note after each visit. Choose a feeding visit, feed and check, or full holiday care with a weekly water change, and how often we come. We can meet you before you leave to pick up the key. Book it on the Book tab or from \"Going away?\" on Tanks.", keys: ["vacation", "holiday", "travel", "trip", "away", "feeding", "feed my", "sitter", "cottage"] },
  { q: "What should I do if the power goes out?", a: "Wrap the tank in blankets and cover the top, don't feed, and stir the water or run a battery air pump every 30 minutes. If the water drops below 22 °C, float sealed bottles of warm tap water. Out for more than 6 hours? Call us. The full plan is in Winter care on the Tanks tab.", keys: ["power", "outage", "blackout", "ice storm", "cold", "winter", "freezing"] },
  { q: "How can I pay?", a: "Interac e-Transfer, Apple Pay or Google Pay, or a credit or debit card. You choose when you book.", keys: ["interac", "e-transfer", "etransfer", "apple pay", "google pay", "card", "credit", "debit"] },
  { q: "What happens in an emergency?", a: "Call us any time, day or night. Leaks, power or heater failures and sudden fish deaths get a same-day emergency visit.", keys: ["emergency", "leak", "urgent", "dying", "dead", "broken", "heater", "power", "flood"] },
  { q: "Can you deliver fish?", a: "Yes. In Livestock, tap Buy now on any fish that suits your tank. It can come with your next visit at no delivery fee, or be delivered on a day and 2-hour window you choose.", keys: ["deliver", "buy", "order", "fish", "livestock"] },
  { q: "Do you do saltwater and reef tanks?", a: "Yes: freshwater, planted and saltwater reef tanks, from 10 gallons to over 150.", keys: ["salt", "reef", "coral", "marine", "planted"] },
  { q: "Are your technicians insured?", a: "Yes. Every technician is background-checked and insured, and we can send a certificate of insurance to your condo's management before a visit.", keys: ["insur", "condo", "safe", "background", "certificate"] },
];

export type ChatReply = { text: string; emergency?: boolean };
const EMERGENCY = ["leak", "flood", "dying", "dead", "emergency", "urgent", "heater", "power out", "cracked", "broken", "help!"];
/** The support chat's instant answer: emergencies first, then the best FAQ match, then a friendly fallback. */
export function chatReply(message: string): ChatReply {
  const m = message.toLowerCase();
  if (EMERGENCY.some((k) => m.includes(k))) {
    return { emergency: true, text: `That sounds urgent. Call our 24/7 line at ${CONTACT.phone} and a technician will talk you through it now, or book an emergency visit for today. If water is leaking, unplug the tank equipment first if it's safe to do so.` };
  }
  let best: Faq | null = null, score = 0;
  for (const f of FAQ) {
    const s = f.keys.filter((k) => m.includes(k)).length;
    if (s > score) { best = f; score = s; }
  }
  if (best) return { text: best.a };
  return { text: `Thanks for your message. I can answer questions about prices, areas, cancelling, deliveries and emergencies. For anything else, call ${CONTACT.phone} any time or email ${CONTACT.email}, and a person will get back to you.` };
}
