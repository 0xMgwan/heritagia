// SQLite via Node's built-in node:sqlite (Node >= 22.13). One file: data/heritagia.db
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

export const DATA_DIR = path.resolve(process.env.DATA_DIR || 'data')
export const KYC_DIR = path.join(DATA_DIR, 'kyc')
fs.mkdirSync(KYC_DIR, { recursive: true })

export const db = new DatabaseSync(path.join(DATA_DIR, 'heritagia.db'))
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`)

db.exec(`
CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area TEXT NOT NULL,
  city TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  bedrooms INTEGER NOT NULL,
  bathrooms INTEGER NOT NULL,
  max_guests INTEGER NOT NULL,
  price_tzs INTEGER NOT NULL,
  price_usd INTEGER NOT NULL,
  amenities TEXT NOT NULL,          -- JSON array of amenity keys
  color TEXT NOT NULL,              -- card colour
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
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
  ref TEXT PRIMARY KEY,             -- HRT-XXXXXX, shown to the guest
  token TEXT NOT NULL,              -- secret; required to view the booking
  property_id TEXT NOT NULL REFERENCES properties(id),
  check_in TEXT NOT NULL,           -- YYYY-MM-DD
  check_out TEXT NOT NULL,
  nights INTEGER NOT NULL,
  guests INTEGER NOT NULL,
  amount_tzs INTEGER NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  nationality TEXT NOT NULL,
  arrival_note TEXT NOT NULL DEFAULT '',
  -- awaiting_payment -> paid | expired | cancelled
  status TEXT NOT NULL DEFAULT 'awaiting_payment',
  hold_until INTEGER NOT NULL,      -- dates are held until this time (ms) while unpaid
  door_code TEXT,                   -- per-booking override of the property code
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS bookings_prop_dates ON bookings(property_id, check_in, check_out);

CREATE TABLE IF NOT EXISTS kyc (
  booking_ref TEXT PRIMARY KEY REFERENCES bookings(ref) ON DELETE CASCADE,
  id_type TEXT NOT NULL,            -- nida | passport | driving_licence | voter_id
  id_number TEXT NOT NULL,
  date_of_birth TEXT NOT NULL,
  id_front TEXT NOT NULL,           -- file name in data/kyc
  selfie TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
  reviewed_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  booking_ref TEXT NOT NULL REFERENCES bookings(ref),
  provider TEXT NOT NULL,           -- ntzs | demo
  provider_ref TEXT NOT NULL,       -- nTZS deposit id
  amount_tzs INTEGER NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | paid | failed
  provider_status TEXT,
  instructions TEXT,
  created_at INTEGER NOT NULL,
  paid_at INTEGER
);
CREATE INDEX IF NOT EXISTS payments_ref ON payments(provider, provider_ref);

CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  booking_ref TEXT,
  channel TEXT NOT NULL,            -- email
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL,             -- sent | logged | failed
  error TEXT,
  created_at INTEGER NOT NULL
);
`)

const AMEN_COMMON = ['ac', 'heater', 'wifi', 'parking', 'security', 'hot_water']
const SEED = [
  {
    id: 'kawe', name: 'Mama Samia Apartments', area: 'Kawe', city: 'Dar es Salaam', sort: 1,
    tagline: 'A calm one-bedroom minutes from the Kawe shoreline.',
    description: 'A bright, fully serviced one-bedroom apartment in Kawe. Cool off with air conditioning, take a hot shower, park inside the gated compound and stay connected on fast Wi-Fi. Ideal for business trips, couples and solo travellers.',
    bedrooms: 1, bathrooms: 1, max_guests: 2, price_tzs: 100000, price_usd: 40, color: '#f5b800',
    amenities: [...AMEN_COMMON, 'workspace', 'linen'],
    address: 'Mama Samia Apartments, Kawe, Dar es Salaam', door_code: '482916', wifi_ssid: 'Heritagia-Kawe', wifi_password: 'karibu-kawe-2026',
    checkin_notes: 'Show your booking reference to the guard at the gate. Your unit number is on the key box by the door; enter the door code and press the lock button.',
    host_name: 'Heritagia Host', host_phone: '+255 700 000 000',
  },
  {
    id: 'dodoma', name: 'Heritagia Dodoma', area: 'Dodoma', city: 'Dodoma', sort: 2,
    tagline: 'Three bedrooms of space in the capital, for family and teams.',
    description: 'A spacious three-bedroom apartment with a full kitchen, a sitting room with TV and room for the whole group. Air conditioning and heaters in every room, private parking and round-the-clock security.',
    bedrooms: 3, bathrooms: 2, max_guests: 6, price_tzs: 250000, price_usd: 100, color: '#7ed6a8',
    amenities: [...AMEN_COMMON, 'kitchen', 'sitting_room', 'tv', 'linen'],
    address: 'Heritagia Dodoma, Dodoma', door_code: '735204', wifi_ssid: 'Heritagia-Dodoma', wifi_password: 'karibu-dodoma-2026',
    checkin_notes: 'Show your booking reference to security on arrival. Enter the door code on the keypad and press the lock button.',
    host_name: 'Heritagia Host', host_phone: '+255 700 000 000',
  },
]

const count = db.prepare('SELECT COUNT(*) n FROM properties').get().n
if (!count) {
  const ins = db.prepare(`INSERT INTO properties (id, name, area, city, tagline, description, bedrooms, bathrooms, max_guests, price_tzs, price_usd, amenities, color, sort,
    address, door_code, wifi_ssid, wifi_password, checkin_notes, host_name, host_phone)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  for (const p of SEED) ins.run(p.id, p.name, p.area, p.city, p.tagline, p.description, p.bedrooms, p.bathrooms, p.max_guests, p.price_tzs, p.price_usd,
    JSON.stringify(p.amenities), p.color, p.sort, p.address, p.door_code, p.wifi_ssid, p.wifi_password, p.checkin_notes, p.host_name, p.host_phone)
}

/** Run fn inside a transaction (node:sqlite is synchronous, so this is atomic per process). */
export function tx(fn) {
  db.exec('BEGIN IMMEDIATE')
  try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
}
