// Swahili versions of the messages guests can see. The site sends `x-lang: sw` when a guest picks Kiswahili;
// the error handler passes each message through toSwahili(). Unknown messages (admin, provider errors) stay in English.
const N = '([\\d,]+)', ANY = '(.+)'
const RULES = [
  ['Booking not found.', 'Uhifadhi haukupatikana.'],
  ['Stay not found.', 'Malazi hayakupatikana.'],
  ['Offer not found.', 'Ofa haikupatikana.'],
  [/^Please attach a photo \(JPG or PNG\).*$/, 'Tafadhali ambatisha picha (JPG au PNG).'],
  [/^That photo is too large \(max 2 MB\).*$/, 'Picha hiyo ni kubwa mno (isizidi MB 2). Jaribu picha nyingine.'],
  ['Please attach your ID as a photo (JPG or PNG) or a PDF.', 'Tafadhali ambatisha kitambulisho kama picha (JPG au PNG) au PDF.'],
  ['That PDF is too large (max 2 MB).', 'PDF hiyo ni kubwa mno (isizidi MB 2).'],
  ['That file isn’t a valid PDF.', 'Faili hilo si PDF halali.'],
  ['Choose a stay.', 'Chagua malazi.'],
  ['Choose your check-in and check-out dates.', 'Chagua tarehe za kuingia na kutoka.'],
  ['Choose your dates first.', 'Chagua tarehe kwanza.'],
  ['Check-in cannot be in the past.', 'Tarehe ya kuingia haiwezi kuwa iliyopita.'],
  ['Check-out must be after check-in.', 'Tarehe ya kutoka lazima iwe baada ya tarehe ya kuingia.'],
  [new RegExp(`^Online bookings are up to ${N} nights\\. For a monthly rate, WhatsApp us on ${ANY}\\.$`), 'Uhifadhi mtandaoni ni hadi usiku $1. Kwa bei ya mwezi, tuandikie WhatsApp $2.'],
  [new RegExp(`^Offers are for 1 to ${N} nights\\. For longer stays, WhatsApp us on ${ANY}\\.$`), 'Ofa ni kwa usiku 1 hadi $1. Kwa kukaa muda mrefu zaidi, tuandikie WhatsApp $2.'],
  [new RegExp(`^This stay sleeps up to ${N}\\.$`), 'Malazi haya yanatosha hadi wageni $1.'],
  ['Enter your full name as it appears on your ID.', 'Andika jina lako kamili kama lilivyo kwenye kitambulisho.'],
  ['Enter a valid email address — your access details are sent there.', 'Andika barua pepe sahihi — maelezo ya kuingia yatatumwa huko.'],
  ['Enter a valid email address so we can reply.', 'Andika barua pepe sahihi ili tukujibu.'],
  ['Select your nationality.', 'Chagua uraia wako.'],
  ['Select an ID type.', 'Chagua aina ya kitambulisho.'],
  ['Enter your ID number.', 'Andika namba ya kitambulisho chako.'],
  ['The lead guest must be 18 or older.', 'Mgeni mkuu lazima awe na miaka 18 au zaidi.'],
  ['Please confirm the ID consent.', 'Tafadhali thibitisha ridhaa ya kitambulisho.'],
  ['Please agree to the house rules: no smoking and no parties.', 'Tafadhali kubali sheria za nyumba: hakuna kuvuta sigara wala sherehe.'],
  ['That offer is not open for booking.', 'Ofa hiyo haiko wazi kwa uhifadhi.'],
  [new RegExp(`^That offer has expired\\. WhatsApp us on ${ANY} and we'll take a look\\.$`), 'Ofa hiyo imeisha muda. Tuandikie WhatsApp $1 tutaiangalia.'],
  ['The offer is for different dates. Open the link in your offer email.', 'Ofa ni ya tarehe tofauti. Fungua kiungo kilicho kwenye barua pepe ya ofa yako.'],
  ['This offer already has a booking in progress. Check your email for the booking link.', 'Ofa hii tayari ina uhifadhi unaoendelea. Angalia barua pepe yako kwa kiungo cha uhifadhi.'],
  ['Sorry — those dates were just taken. Please pick different dates.', 'Samahani — tarehe hizo zimechukuliwa sasa hivi. Tafadhali chagua tarehe nyingine.'],
  ['Those dates are already booked. Please pick different dates.', 'Tarehe hizo tayari zimehifadhiwa. Tafadhali chagua tarehe nyingine.'],
  ['Your hold expired and those dates were taken. Please start a new booking.', 'Muda wa kushikiliwa umeisha na tarehe hizo zimechukuliwa. Tafadhali anza uhifadhi mpya.'],
  ['Enter the price per night you would like to pay.', 'Andika bei ya usiku mmoja ungependa kulipa.'],
  [new RegExp(`^That's not below our price of (?:TZS )?${N}.*$`), 'Hiyo si chini ya bei yetu ya TZS $1 — unaweza kuhifadhi moja kwa moja.'],
  [new RegExp(`^The lowest offer we can consider for this stay is TZS ${N}.*$`), 'Ofa ya chini kabisa tunayoweza kuzingatia kwa malazi haya ni TZS $1 kwa usiku.'],
  ['Enter your name.', 'Andika jina lako.'],
  [new RegExp(`^You've sent a few offers today\\. We'll reply to those first, or WhatsApp us on ${ANY}\\.$`), 'Umetuma ofa kadhaa leo. Tutazijibu hizo kwanza, au tuandikie WhatsApp $1.'],
  ['This booking is already paid.', 'Uhifadhi huu tayari umelipiwa.'],
  ['This booking was cancelled.', 'Uhifadhi huu ulighairiwa.'],
  ['No booking matches that reference and email.', 'Hakuna uhifadhi unaolingana na namba hiyo na barua pepe.'],
  ['Enter a Tanzanian mobile money number, e.g. 0712 345 678.', 'Andika namba ya pesa ya simu ya Tanzania, mfano 0712 345 678.'],
  ['Online payments are not switched on yet.', 'Malipo ya mtandaoni bado hayajawashwa.'],
  ['A payment request was just sent to your phone. Approve it, or wait a minute before trying again.', 'Ombi la malipo limetumwa kwenye simu yako sasa hivi. Liidhinishe, au subiri dakika moja kabla ya kujaribu tena.'],
  ['Request too large', 'Ombi ni kubwa mno. Jaribu picha ndogo zaidi.'],
  ['Not found', 'Haikupatikana'],
]

export function toSwahili(msg) {
  for (const [from, to] of RULES) {
    if (typeof from === 'string') { if (msg === from) return to }
    else if (from.test(msg)) return msg.replace(from, to)
  }
  return msg
}
