# PetMe — notes for Claude Code

## What this is
PetMe is an at-home aquarium service business in Toronto/GTA. This Expo React Native app is the customer + technician prototype the owner tests on their phone with Expo Go. First focus is fish tank services only (setup, maintenance, moves, chemistry, emergencies). Other pet services from the original pitch (pet taxi, grooming, live animal delivery) are deliberately out of scope for now.

## Commands
- `npm run setup` — first install (installs Expo-matched versions of every dependency)
- `npm start` / `npm run tunnel` — dev server, scan QR with Expo Go
- `npm run typecheck` — TypeScript check
- After adding any Expo or React Native package, use `npx expo install <pkg>`, never plain `npm install`, so versions match the SDK.

## Browser test link (artifact) — update it after every change
The owner tests in the browser at https://claude.ai/artifact/EYEiToAXDcHxjfgnFFbnXH (shared with anyone who has the link; viewers get updates live). After every change that is committed:
1. `npm run typecheck`
2. `node scripts/build-artifact.mjs <scratch folder>` (offline: prefix `EXPO_OFFLINE=1`). Keep the same scratch folder between builds so `files.json` removes the previous code file.
3. Publish with the Artifact tool: `file_path` `<scratch>/petme.html`, `root` `<scratch>/site`, `files` from `<scratch>/files.json`, and `url` set to the link above (from a new session, read the artifact first). Never pass `icon` or `capabilities` on these updates.
4. Tell the owner it is live and what to try. No `git pull` is needed for the browser link.
Web differences: no haptics; the camera opens through the phone's own camera app (file input), and saved media lives in the browser (`src/webMedia.ts`).

## Stack
Expo (managed, latest SDK, must keep working in Expo Go — no custom native modules), TypeScript (non-strict), react-native-reanimated for all motion, react-native-svg for icons and art, expo-linear-gradient, expo-blur, expo-haptics, AsyncStorage. No navigation library: `App.tsx` switches tabs and overlays the service report.

## Design system (follow it)
Source: `reference/stitch/DESIGN.md` and the four screen PNGs next to it. Tokens live in `src/theme.ts`; use them, never raw hex in screens.
- Light and dark themes, chosen in Profile → Appearance (System / Light / Dark, System is the default). Dark is the Stitch original: abyss background `#061426`, glass panels (`C.glass` + 1px `C.line` border, 8px radius), electric cyan `C.primary` for active state and primary buttons, `C.tertiary` blue for secondary data. Light (`LIGHT` in `theme.ts`) uses the same token names with a lagoon-white canvas, white glass panels and a deeper cyan for contrast.
- Theming rules: `C` and `T` always hold the active palette (`applyTheme` in `theme.ts`, called from `App.tsx`). Read colours from `C` at render time; module-level styles must use `themed(() => StyleSheet.create({...}))` so they rebuild after a switch. Never capture a colour in a module-level constant. The tank (`TankView`) stays dark in both themes.
- Logo: the orca in `assets/logo.png` is a white mask; show it with `tintColor` (header uses `C.logo`: white in dark mode, black in light mode). App icon, Android adaptive icon and splash are generated from the same artwork.
- Status colours (dark / light): ok `#10B981` / `#059669`, warn `#F59E0B` / `#B45309`, crit `#F43F5E` / `#E11D48`. Status always shows as a badge with a dot (pulsing when it needs attention).
- Type: Space Grotesk for headings and big numbers, Inter for body (Geist in the Stitch file; swap via `@expo-google-fonts/geist` if wanted), monospace for references and money ledgers. Uppercase 10px labels with letter spacing.
- Copy: plain, short, user-side wording. No "telemetry" jargon in UI text.

## Motion conventions
- Springs come from `SPRING` / `SPRING_SOFT` in `theme.ts` so everything feels like one system.
- Screen content enters with `enter(i)` (staggered FadeInDown spring); size changes use `layout` (LinearTransition spring).
- Every pressable uses `Press` (scale to ~0.97 + light haptic). Primary actions use soft impact; success/error use notification haptics.
- Selected states animate (sliding segmented pill, ZoomIn check marks). Numbers that change re-enter via a `key` change.
- Keep animations on the UI thread (Reanimated shared values), and keep loops cheap.

## Accessibility (motor)
For people with limited hand movement, tremors or limited reach. Keep these when adding screens:
- Every `Press` has an invisible touch margin (`hitSlop`), and buttons are at least 48pt tall (36pt for small ones, plus the margin).
- Profile → Accessibility: "Larger buttons and touch areas" (`A.big`) makes buttons, chips, checkboxes, segmented controls, tabs and the avatar physically bigger; "Ask me to tap twice before cancelling or removing anything" (`A.confirm`, on by default). Settings live in `access` in the store and are applied like the theme (`applyAccess` in `theme.ts`); read `A.big` inside `themed()` styles so they rebuild.
- Anything that cancels, declines or removes uses `<Btn confirm="Tap again to …">`: the first tap only arms it (resets after 4 seconds).
- Never make a gesture the only way to do something: the fish viewer has + / − zoom buttons and a close button alongside pinch, double-tap and swipe.
- Give icon-only buttons an `accessibilityLabel` (Voice Control and screen readers use it). Motion follows the phone's Reduce Motion setting through Reanimated's default (`ReduceMotion.System`).

## Tank video
The top of the Tanks screen is `TankView` (`src/components/TankView.tsx`): a drawn open-top aquarium (no lid: clear glass edges, reflections, base trim) that loops the customer's real tank video, muted, with expo-video. A photo shows with a slow drift. Over a video or photo, and in the empty tank, `WaterLife` keeps the tank alive: a rippling surface, two light bands drifting at different speeds, the hood light breathing, three bubbles rising up the glass and five floating specks (keep it to that budget). TankScene draws one animal for every animal on the tank's livestock list (up to 12 per species and 24 swimmers; `placeFor` copies a species' `PLACES` with shifted depth, timing and range for extra animals, and gives species without places a mid-water lane or a spot on the bottom), each swimmer on one looping value that also gives a smooth turn at each end, a tail-beat wiggle and nose-up/nose-down tilt; bottom dwellers (gobies, plecos, shrimp, snails) wander slowly back and forth and turn round smoothly (`ROAM`: range and speed per species, speeds in multiples of 0.1 so they loop seamlessly), starting in different directions, while idling (gobies hop, plecos breathe, shrimp rock), all on one shared clock, with soft shadows that follow them on the substrate. Small tank pictures in lists (the "Your tanks" row, Book) use `TankThumb`: the tank's photo, a tiny muted loop of its video, or the tank icon. With neither, `TankScene` (`src/components/TankScene.tsx`) draws the customer's own tank: scenery for its type (reef: rock, a toadstool leather coral, branching coral, anemone, sea fan, a brain coral on the sand; freshwater (non-planted, decor only, no live plants: `decorLayers`): a stacked slate rock tower with a cave, a resin castle with a flag, bright artificial plants (green, pink, red), an air stone with a bubble curtain (`BubbleCurtain`, 8 bubbles on one looping value) and mixed aquarium gravel; planted: a rotala bush fading green to pink at the tips, eelgrass, a stone, crypts and dark soil; no moss blobs or green dots on the gravel, the owner didn't like them; floating plants with trailing roots at the surface in planted), plants bending in the current (`Layer.sway` with `bend` skews from the base) and corals swaying, each clump on its own timing (`delay`) so nothing moves in lockstep, and their livestock (`stockOf(tank)`, drawn with `CritterArt`; fish the customer typed in use the plain `fish` / `inv` drawings) placed where each species lives (`PLACES`: clownfish in the anemone, neons schooling and weaving, cories along the bottom; bottom dwellers each get their own spot so they never bunch up: freshwater snails spread along the left of the gravel, shrimp along the right, the pleco patrolling the middle; on the reef the cleaner shrimp on the left rock with the goby on the sand in front, turbo snails spread over the sand to the right). A small "Film your tank" pill sits top-right in open water. Once a real video or photo is added it replaces the drawing.
- Customers add one from the empty tank itself or from Tanks → "Tank video" (record with the camera or choose from the phone). Technicians can attach one in Pro → "Complete with report"; it is saved on the booking (`Booking.media`) and shows in that visit's report.
- The tank shows the newest of the customer's own video (`Tank.media`) and any technician video from a finished visit (`latestTankMedia` in `src/media.ts`).
- Files are copied into the app's document folder (`tank-media/`) with expo-file-system so they survive cache clearing; `forgetMedia` deletes replaced copies.
- "Record a video" opens the rear camera in video mode (`cameraType: back`, videos only). On the web (browser / artifact) the camera opens through a file input with `capture`, and picked files are kept in the browser's IndexedDB (`src/webMedia.ts`, uri `idb:<key>`, shown via `useMediaUri`) so they survive a reload; show saved media through `useMediaUri` everywhere.
- Until there is a shared backend, a technician's video only exists on the phone that recorded it. With the backend, upload to storage and save the URL in `media.uri`.

## Species photos
Current livestock and the Livestock tab suggestions show real photos (`SpeciesThumb` in `src/components/SpeciesThumb.tsx`). Every species in the app has two bundled photos: `assets/species/<art>.jpg` (360 x 360 tile framed around the whole animal, so no fin, tail or leg is cut off; where a long fish needs more room than the photo has, the photo's own edges are extended and softly blurred) and `assets/species-large/<art>.jpg` (the whole photo up to 1200px, for the full-screen viewer), both with light levels and sharpening, listed in `src/speciesPhotos.ts` with photographer, licence and a link to the original on iNaturalist, so photos show instantly and offline. Only licences that allow commercial use are allowed (CC0, CC BY, CC BY-SA; never NC or ND). A species without a bundled photo falls back to a Wikipedia lookup (`src/speciesPhoto.ts`, using each `Critter`/`Idea` `wiki` titles), then to the drawn `CritterArt`. Customers can replace a stock photo with a photo of their own fish (camera button on each Current livestock row, saved in `Tank.fishPhotos` by species name). Fish named on a booking (the "to discuss" wishlist on Book, the visit report and Pro jobs) show as `FishChips` with a small round photo. Credits are listed under each section ("Photos from iNaturalist · Credits"); keep them visible wherever these photos appear, because CC BY and CC BY-SA require the credit.

## Fish viewer
Tapping a fish photo (Current livestock rows, Livestock tab cards, fish chips on bookings) opens `FishViewer` (`src/components/FishViewer.tsx`, provider wraps the shell in `App.tsx`; open it with `useFishViewer()`, or pass `zoom` to `SpeciesThumb`). It is a scroll-driven page, like a car maker's model page:
- First screen: only the fish, full screen, with its name, scientific name and a bouncing "Scroll for details" cue (tap it to jump down).
- Scrolling up: the photo moves at half speed, zooms in slightly and dims (parallax), while a sheet at least a screen tall rises over it. Each block on the sheet (`Section`) and each item in it (`Pop`, with `step` to stagger) rises, fades and scales in as it reaches the screen. A slim name bar fades in at the top once the sheet covers the photo. "Back to the photo" scrolls back up.
- Sheet content: name, badges, the customer's own fish record, "At a glance" tiles (size, origin, care, water), "About" (`SPECIES_INFO`), "What it needs" (tank size, temperature, food, group, temperament from `SPECIES_NEEDS` in `src/speciesInfo.ts`; every species needs an entry in both), and the photo credit.
- Zoom: pinch, double-tap or + / − on the photo. The photo only takes a touch when two fingers are down or it is already zoomed, so one-finger swipes scroll the page; scrolling pauses while zoomed. × and Android Back close.
- The bundled sharp photo is used when present, otherwise the 1024px iNaturalist version fades in over the 360px crop (`src/zoomPhoto.ts`).

## Fish records
Each `Critter` carries the customer's own animals' record: `ageAtAdd` (estimated months old when added), `addedMonthsAgo`, `health` (`good` / `watch` / `sick`) and `healthNote` (sample values for now; technicians will edit them, roadmap item 5). `fishRecord(c)` turns that into estimated age, time in the tank and health. Tapping a drawn animal in the home tank (`TankScene` `onFish`) or anywhere on a Current livestock row (photo, name, description or quantity; the camera button stays separate) opens the fish viewer with a "Your fish" card (age, in your tank since, health badge and note) above the species facts.

## Livestock list
Each tank has its own list (`Tank.stock`, saved for its water in `stockChem`; `stockOf(tank)` shows the sample `STOCK` until the first edit, an empty list for new tanks and after a water-type change). In Tanks → Current livestock the customer taps the small "Edit" under a row's "Qty" badge to get − / + (`Stepper`, "None left" removes with a confirm tap), or + in the header to add fish they bought (`AddFish`: the sample and suggested species for their water, or "Something else" typed in). Changes go through `changeQty` / `addToStock` in `data.ts`, which keep `was`, `byCustomer` and `changedAt`; the drawn tank updates straight away, and Pro jobs show the tank's livestock with "Updated by customer" and each change (`TankStock` in `ProScreen.tsx`). Marking a fish order delivered adds the fish to that tank's list.

## Buying fish
Each card in Livestock → "Fish that suit your tank" has "Buy now" (hidden when the tank is too small). It opens an order panel in the card (`BuyPanel` in `LivestockScreen.tsx`): quantity (schooling fish start at their group size, `SHOP` in `data.ts` has price, min and max), then "With my next visit" (the next booked visit for this tank brings it, no delivery fee) or "Schedule a delivery" (a day from `deliveryDays()` and a 2-hour window from `DELIVERY_WINDOWS`; today only offers windows starting 2+ hours away), a ledger with HST, and "Place order". Orders (`Order`, `orders` in the store) show on the card ("Ordered 8 · Sun, Dec 6, 3 – 5 PM") and in Pro jobs → "Fish orders" (Mark delivered / Cancel order). Prices and fees (`DELIVERY_FEE`, `SAME_DAY_FEE`) are starter numbers; payment is recorded, not charged, until Stripe (roadmap 3).

## Help & PetMe
The help button in the header (next to the avatar) and Profile → "Help & support" open `HelpScreen` (`src/screens/HelpScreen.tsx`), a full page drawn above the tab bar: Contact us (24/7 badge, "Chat with us now", Call and Email through `tel:` / `mailto:` with a toast showing the number or address if the phone can't open them), About PetMe, What customers say, Questions (accordion) and Careers ("Apply by email"). All the words live in `src/company.ts`.
- Before launch, replace the placeholders in `CONTACT` (555 number, `.example` emails) and the `TESTIMONIALS`. Testimonials are samples and show a "Sample review" badge; never present them as real reviews. Real ones need the customer's permission, then set `sample: false`.
- The support chat gives instant automatic answers (`chatReply`): emergency words first (reply with "Call now" and "Book an emergency visit"), then the best FAQ match, then a fallback pointing to phone and email. It says it is automatic. A live agent needs the backend (roadmap 1).

## Tank play
On the drawn tank (no video or photo yet), two small frosted icon buttons (feed, light) sit in the open water just under "Film your tank" (`s.play` in `TankView`). The owner did not like controls along the bottom (they hide the fish) or a row under the tank (clutter). The first feed on a touch device mentions that shaking the phone feeds too. Feeding drops 12 flakes that sink from the surface; swimmers turn and swim up to them (tail beats faster), bottom dwellers walk over once the food reaches the gravel, and the flakes fade as they are eaten (`feedAt` on `TankScene`). Shaking the phone feeds too (`useShake` in `src/shake.ts`: two big jumps between readings within a second, at most once every 2.5 s, so tilting or walking doesn't feed). The app uses the expo-sensors accelerometer; the web uses `devicemotion` directly, because expo-sensors' web accelerometer reports tilt angles, not acceleration. iPhone Safari only sends motion after `askMotion()` runs straight inside a tap (the Feed button). A browser page inside a frame may not get motion at all if the frame doesn't allow it. Each feed is saved in `Tank.fedAt` (last 40): a streak toast ("3 days in a row") and a gentle note when they were fed in the last 3 hours. Tapping the glass makes nearby fish dart away. The light switch dims the tank to moonlight (`night`), and it starts in moonlight between 9 PM and 6 AM.

## Vacation care
Service `away` ("Vacation care") on Book: choose a level (`AWAY_LEVELS`: Feeding visit, Feed and check, Full holiday care, priced per visit by tank size), nights away (`Stepper`, 2 to 30), how often (`AWAY_EVERY`: every 1, 2 or 3 days), add-ons (`AWAY_ADDONS`: meet before you leave with key pickup and return, automatic feeder setup, houseplants), then the day you leave. "Your visit plan" lists each date (`awayDays`). Pricing in `quote()`: visits × per-visit price + add-ons, travel at `AWAY_TRAVEL_SHARE` of the usual charge per visit (visits are routed together), 10% off with 7+ visits. The booking keeps `away` (plan + `leave`, `back`, `days`); the booking date is the key pickup day or the first visit. Shown in History (report: "While you're away", visit chips), Pro jobs (visit chips, add-ons) and Tanks → Next visit. Tanks has a "Going away?" card that opens Book with the service chosen (`preset` / `setPreset` in the store, not saved).

## Winter, trust and extras
- Tanks → "Winter care" (December to March): the power outage plan (`OUTAGE_STEPS` in `data.ts`, also in Help's FAQ), "Book an emergency visit" and "Book a heater check" (Book opens with the service and a note).
- Book → "How you'll pay" (`PAY_METHODS`: Interac e-Transfer, Apple Pay / Google Pay, card); saved on the booking (`pay`) and as the profile's preference; recorded, not charged. A trust row under the confirm button: insured visits, background-checked technicians, support 24/7 (owner to confirm these are true before launch).
- Profile → "Building": house, condo or townhouse; for condos, service elevator booking, parking or loading, concierge and the building manager's email. Bookings copy it (`building`, `buildingLine`) and Book offers "Send PetMe's certificate of insurance to my building" (`coi`). Pro jobs show both.
- Pro → "On my way" on confirmed jobs sets `enRouteAt`; the customer sees "Your technician is on the way, about N minutes" (`etaMinutes`) on Tanks → Next visit and in the visit report.
- Pro → Complete with report has before and after photos (`before` / `after`), shown in the report (`Snap` in `HistoryScreen.tsx`).
- Profile → "Care plan" (`PLANS`: Basic care, Reef care, Everything included; monthly from `planMonthly`), with pause, skip next visit and end; saved in `profile.plan`. Nothing is billed.
- Profile → "Give $20, get $20" referral code (`referralCode`), shared with the phone's share sheet (web: copied). Terms are placeholders for the owner to confirm.
- Profile ends with "Your details stay on this phone" (true until the backend exists; update it then).

## Buttons, chips and sign-in
- Invitations to book ("Book a service", "Book your first visit", "Plan care while I'm away", "Continue" on sign-in) use `Btn kind="soft"` (tinted, no glow): the owner found the solid cyan too bright. Keep solid `primary` for the final action of a flow (e.g. "Confirm and pay").
- Selected chips are tinted (`C.sel` with a `C.primary` border and text), like selected cards.
- Book → "Tank for this visit" has "Add tank" (name, water, size); the new tank becomes the tank for this visit. Existing tanks are still edited only on Tanks.
- Book → Your details (typed) has name, phone number, optional email and address.
- Profile opens with "Sign in to PetMe": "Continue with Google" (shows "Soon" until the backend and Google sign-in are set up), "Sign in with phone or email" (name, phone, email; saved on this phone as `profile.account = "phone"`; SMS codes need the server), or "Continue as a guest" (`"guest"`). Afterwards a compact row shows the account with Sign in / Sign out.

## Data model
Customers can have several tanks: `tanks` + the active `tank` in the store (`selectTank`, `addTank`, `removeTank`; `setTank` updates the active one). The Tanks screen opens with a "Your tanks" row (tap to switch, "Add tank"); everything on Tanks, Livestock and Book follows the active tank. Bookings carry `tankId` (older ones match by `tankName`, see `forTank`). Water type and size are changed only in Tanks → Edit tank, never from Book.
`Booking` in `src/data.ts` is the core record: service, tank type/size, city + estimated km from the base, date + window, contact, price breakdown, status (`new → confirmed → done`, or `cancelled`), and on completion `results` (water readings) + `techNotes`. Pricing is `quote()`; margins are `econ()`. The $25 booking charge (`BOOKING_FEE`, no HST) is paid when booking and counts toward the service charge: after the visit the customer pays `dueAfter(b)` (service total less the booking charge), and the visit costs `grandTotal(b)` = the service total. Cancelling more than 24 hours ahead refunds it (`cancelPatch`, `REFUND_HOURS`); within 24 hours it is kept. Travel is charged by distance from the base at Bramalea City Centre (`BASE`, `roadKm()`, `travelFee()` in `data.ts`) and is folded into the service price, never shown as its own line. All numbers are starter assumptions.

## Known gaps / roadmap
1. Shared backend (Supabase suggested: Postgres + auth + realtime) so customers and technicians see the same bookings; split technician screens behind a role.
2. Phone-number sign-in (OTP), multiple saved addresses. (One profile with one address is saved on the phone today: `Profile` in `src/data.ts`, opened from the header avatar.)
3. Payments after the visit (Stripe), plan billing.
4. Push notifications: booking confirmed, tech 15 minutes away, report ready, a photo after each vacation-care visit, cold-weather alerts.
7. French (Quebec and bilingual customers), Canadian data residency for the backend, real referral credits and care-plan billing.
5. Real livestock records per tank, editable by the technician.
6. Splash screen in light mode (the splash is always abyss blue; it shows before the theme is known).

## Checking work
Run `npm run typecheck`, then open in Expo Go on a real phone: every tab, booking flow (including the validation shake), example jobs in Pro, completing a job with readings, and the report it produces.
