// Postgres: Neon on Vercel (DATABASE_URL), PGlite over a local socket in dev (see scripts/dev.mjs).
// KYC photos are stored in the database too (bytea), so nothing is written to disk.
import postgres from 'postgres'

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url) throw new Error('DATABASE_URL is not set')
const local = /localhost|127\.0\.0\.1/.test(url)

export const sql = postgres(url, {
  max: local ? 1 : process.env.VERCEL ? 3 : 5, // PGlite serves one connection at a time
  idle_timeout: 20,
  prepare: false, // works through Neon's pgbouncer pooler
  ssl: local ? false : 'require',
  types: { bigint: { to: 20, from: [20], parse: x => Number(x), serialize: x => String(x) } }, // ms timestamps -> number
  onnotice: () => {},
})

const SCHEMA = `
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  city TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  bedrooms INT NOT NULL,
  bathrooms INT NOT NULL,
  max_guests INT NOT NULL,
  price_tzs BIGINT NOT NULL,
  price_usd INT NOT NULL,
  amenities JSONB NOT NULL,
  color TEXT NOT NULL,
  sort INT NOT NULL DEFAULT 0,
  active INT NOT NULL DEFAULT 1,
  -- private: only released to guests after payment
  address TEXT NOT NULL DEFAULT '',
  maps_url TEXT NOT NULL DEFAULT '',
  door_code TEXT NOT NULL DEFAULT '',
  wifi_ssid TEXT NOT NULL DEFAULT '',
  wifi_password TEXT NOT NULL DEFAULT '',
  checkin_time TEXT NOT NULL DEFAULT '14:00',
  checkout_time TEXT NOT NULL DEFAULT '11:00',
  checkin_notes TEXT NOT NULL DEFAULT '',
  host_name TEXT NOT NULL DEFAULT '',
  host_phone TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS bookings (
  ref TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  property_id TEXT NOT NULL REFERENCES properties(id),
  check_in TEXT NOT NULL,           -- YYYY-MM-DD
  check_out TEXT NOT NULL,
  nights INT NOT NULL,
  guests INT NOT NULL,
  amount_tzs BIGINT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  nationality TEXT NOT NULL,
  arrival_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'awaiting_payment',   -- awaiting_payment | paid | expired | cancelled
  hold_until BIGINT NOT NULL,
  door_code TEXT,
  created_at BIGINT NOT NULL,
  paid_at BIGINT
);
CREATE INDEX IF NOT EXISTS bookings_prop_dates ON bookings(property_id, check_in, check_out);

CREATE TABLE IF NOT EXISTS kyc (
  booking_ref TEXT PRIMARY KEY REFERENCES bookings(ref) ON DELETE CASCADE,
  id_type TEXT NOT NULL,
  id_number TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  id_front BYTEA NOT NULL,
  id_front_type TEXT NOT NULL,
  selfie BYTEA NOT NULL,
  selfie_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  reviewed_at BIGINT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  booking_ref TEXT NOT NULL REFERENCES bookings(ref),
  provider TEXT NOT NULL,
  provider_ref TEXT NOT NULL,
  amount_tzs BIGINT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | paid | failed
  provider_status TEXT,
  instructions TEXT,
  created_at BIGINT NOT NULL,
  paid_at BIGINT
);
CREATE INDEX IF NOT EXISTS payments_ref ON payments(provider, provider_ref);
CREATE INDEX IF NOT EXISTS payments_booking ON payments(booking_ref);

ALTER TABLE properties ADD COLUMN IF NOT EXISTS listed INT NOT NULL DEFAULT 1;      -- 0 = bookable by link only (e.g. the test stay)
ALTER TABLE properties ADD COLUMN IF NOT EXISTS photos JSONB NOT NULL DEFAULT '[]';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS nightly_tzs BIGINT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS discount_pct INT NOT NULL DEFAULT 0;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS offer_id TEXT;
-- public map pin for the building (the unit and door stay private)
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
-- ID photos are deleted after the stay (see the privacy notice), so they may be empty
ALTER TABLE kyc ALTER COLUMN id_front DROP NOT NULL;
ALTER TABLE kyc ALTER COLUMN selfie DROP NOT NULL;
ALTER TABLE kyc ADD COLUMN IF NOT EXISTS purged_at BIGINT;
-- "Make an offer": a guest proposes a nightly price, the host accepts, counters or declines
CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  property_id TEXT NOT NULL REFERENCES properties(id),
  check_in TEXT NOT NULL,
  check_out TEXT NOT NULL,
  nights INT NOT NULL,
  guests INT NOT NULL,
  list_nightly BIGINT NOT NULL,     -- what the site quoted (after any long-stay discount)
  offer_nightly BIGINT NOT NULL,    -- what the guest proposed
  final_nightly BIGINT,             -- accepted or countered price
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | accepted | countered | declined | booked
  admin_note TEXT NOT NULL DEFAULT '',
  expires_at BIGINT,
  booking_ref TEXT,
  created_at BIGINT NOT NULL,
  decided_at BIGINT
);
CREATE INDEX IF NOT EXISTS offers_created ON offers(created_at);
-- Swahili: stay texts shown when a guest picks Kiswahili, and each guest's language for their emails
ALTER TABLE properties ADD COLUMN IF NOT EXISTS tagline_sw TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS description_sw TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS checkin_notes_sw TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'en';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'en';

CREATE TABLE IF NOT EXISTS outbox (
  id BIGSERIAL PRIMARY KEY,
  booking_ref TEXT,
  channel TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,             -- sent | logged | failed
  error TEXT,
  created_at BIGINT NOT NULL
);
`

const KAWE_PIN = {
  lat: -6.7403576, lng: 39.2334652,
  url: 'https://www.google.com/maps/place/Samia+apartments/@-6.7403576,39.2334652,17z/data=!3m1!4b1!4m6!3m5!1s0x185c4f003d903763:0xe59d732a2cbcc806!8m2!3d-6.7403576!4d39.2334652!16s%2Fg%2F11m_36s8g1',
}
export const SUPPORT_PHONE = process.env.SUPPORT_PHONE || '+255 693 758 590'

// Swahili versions of the seeded texts, filled in once; edit them in /admin
const SEED_SW = {
  kawe: {
    tagline_sw: 'Chumba kimoja tulivu, dakika chache kutoka ufukwe wa Kawe.',
    description_sw: 'Apartment angavu ya chumba kimoja cha kulala huko Kawe, yenye huduma kamili. Pumzika kwenye kiyoyozi, oga maji ya moto, egesha gari ndani ya eneo lenye geti na ulinzi, na endelea kuwasiliana kupitia Wi-Fi ya kasi. Inafaa kwa safari za kikazi, wanandoa na wanaosafiri peke yao.',
    checkin_notes_sw: 'Onyesha namba yako ya uhifadhi kwa mlinzi getini. Namba ya chumba chako iko kwenye kisanduku cha funguo karibu na mlango; ingiza namba ya siri ya mlango kisha bonyeza kitufe cha kufuli.',
  },
  dodoma: {
    tagline_sw: 'Vyumba vitatu vya kulala makao makuu — nafasi tele kwa familia na timu.',
    description_sw: 'Apartment kubwa ya vyumba vitatu vya kulala yenye jiko kamili, sebule yenye TV na nafasi kwa kundi zima. Kiyoyozi na hita kila chumba, maegesho binafsi na ulinzi saa 24.',
    checkin_notes_sw: 'Onyesha namba yako ya uhifadhi kwa walinzi unapowasili. Ingiza namba ya siri ya mlango kwenye kibodi kisha bonyeza kitufe cha kufuli.',
  },
  test: {
    tagline_sw: 'Tangazo lililofichwa la kujaribu malipo halisi kwa kiasi kidogo.',
    description_sw: 'Malazi haya hayaonyeshwi kwenye tovuti na si apartment halisi. Yahifadhi ili kujaribu mchakato mzima: uhakiki wa kitambulisho, malipo halisi ya TZS 1,000 kwa simu, na maelezo ya kuingia yanayofuata.',
    checkin_notes_sw: 'Huu ulikuwa uhifadhi wa majaribio. Katika malazi halisi, maelekezo yako ya kuingia yanaonekana hapa.',
  },
}

const AMEN_COMMON = ['ac', 'heater', 'wifi', 'parking', 'security', 'hot_water']
const SEED = [
  {
    id: 'kawe', name: 'Samia Apartments', area: 'Kawe', city: 'Dar es Salaam', sort: 1,
    tagline: 'A calm one-bedroom minutes from the Kawe shoreline.',
    description: 'A bright, fully serviced one-bedroom apartment in Kawe. Cool off with air conditioning, take a hot shower, park inside the gated compound and stay connected on fast Wi-Fi. Ideal for business trips, couples and solo travellers.',
    bedrooms: 1, bathrooms: 1, max_guests: 2, price_tzs: 100000, price_usd: 40, color: '#f5b800',
    amenities: [...AMEN_COMMON, 'workspace', 'linen'],
    address: 'Samia Apartments, Kawe, Dar es Salaam', door_code: '482916', wifi_ssid: 'Heritagia-Kawe', wifi_password: 'karibu-kawe-2026',
    checkin_notes: 'Show your booking reference to the guard at the gate. Your unit number is on the key box by the door; enter the door code and press the lock button.',
    host_name: 'Heritagia Support', host_phone: SUPPORT_PHONE,
    photos: [
      { src: '/img/kawe/building.jpg', alt: 'Samia Apartments in Kawe, with private parking out front' },
      { src: '/img/kawe/room.jpg', alt: 'The bedroom with a double bed, air conditioning and a kitchenette' },
    ],
  },
  {
    id: 'dodoma', name: 'Heritagia Dodoma', area: 'Dodoma', city: 'Dodoma', sort: 2,
    tagline: 'Three bedrooms of space in the capital, for family and teams.',
    description: 'A spacious three-bedroom apartment with a full kitchen, a sitting room with TV and room for the whole group. Air conditioning and heaters in every room, private parking and round-the-clock security.',
    bedrooms: 3, bathrooms: 2, max_guests: 6, price_tzs: 250000, price_usd: 100, color: '#7ed6a8',
    amenities: [...AMEN_COMMON, 'kitchen', 'sitting_room', 'tv', 'linen'],
    address: 'Heritagia Dodoma, Dodoma', door_code: '735204', wifi_ssid: 'Heritagia-Dodoma', wifi_password: 'karibu-dodoma-2026',
    checkin_notes: 'Show your booking reference to security on arrival. Enter the door code on the keypad and press the lock button.',
    host_name: 'Heritagia Support', host_phone: SUPPORT_PHONE,
    photos: [],
  },
  {
    // Hidden listing for testing real payments end to end: open /#/stay/test. Not shown on the site.
    id: 'test', name: 'Heritagia Test Stay', area: 'Test', city: 'Online', sort: 99, listed: 0,
    tagline: 'A hidden listing for testing real payments with a small amount.',
    description: 'This stay is not shown on the site and is not a real apartment. Book it to test the full flow: ID check, a real TZS 1,000 mobile money payment, and the access details that follow.',
    bedrooms: 1, bathrooms: 1, max_guests: 2, price_tzs: 1000, price_usd: 0, color: '#8ec1ff',
    amenities: ['wifi'],
    address: 'TEST ONLY — not a real address', door_code: '000000', wifi_ssid: 'Heritagia-Test', wifi_password: 'test-only',
    checkin_notes: 'This was a test booking. In a real stay, your check-in instructions appear here.',
    host_name: 'Heritagia Support', host_phone: SUPPORT_PHONE, photos: [],
  },
]

let readyP = null
/** Create tables and seed the stays once per process (cold start). */
export function ready() {
  return readyP ||= (async () => {
    await sql.unsafe(SCHEMA)
    for (const p of SEED) {
      // Photos ship with the code (public/img), so the code owns them; everything else is edited in /admin.
      await sql`INSERT INTO properties ${sql({ ...p, amenities: sql.json(p.amenities), photos: sql.json(p.photos) })}
        ON CONFLICT (id) DO UPDATE SET photos = EXCLUDED.photos`
    }
    await sql`UPDATE properties SET host_phone = ${SUPPORT_PHONE}, host_name = 'Heritagia Support' WHERE host_phone = '+255 700 000 000'`
    // Kawe's pin, set once; edit or clear it in /admin
    // the Kawe building is called Samia Apartments (it was seeded as "Mama Samia Apartments")
    await sql`UPDATE properties SET name = 'Samia Apartments', address = replace(address, 'Mama Samia Apartments', 'Samia Apartments') WHERE id = 'kawe' AND name = 'Mama Samia Apartments'`
    for (const [id, t] of Object.entries(SEED_SW))
      await sql`UPDATE properties SET tagline_sw = ${t.tagline_sw}, description_sw = ${t.description_sw}, checkin_notes_sw = ${t.checkin_notes_sw} WHERE id = ${id} AND tagline_sw IS NULL`
    await sql`UPDATE properties SET lat = ${KAWE_PIN.lat}, lng = ${KAWE_PIN.lng}, maps_url = ${KAWE_PIN.url} WHERE id = 'kawe' AND lat IS NULL`
  })().catch(e => { readyP = null; throw e })
}
