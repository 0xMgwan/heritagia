// Heritagia policies, shown at #/policies/<slug>. Edit the wording and numbers here.
// Keep CANCEL in step with the text: the stay page and checkout quote it too.
export const CANCEL = { fullRefundDays: 7, halfRefundDays: 2 }
export const UPDATED = '16 December 2026'

const S = (h, ...body) => ({ h, body }) // body: strings are paragraphs, arrays are bullet lists

export const POLICIES = {
  cancellation: {
    title: 'Cancellation & refunds',
    short: 'Cancellation',
    icon: 'cal',
    intro: `Plans change. Here's exactly what you get back if you cancel, and what happens if we have to.`,
    sections: [
      S('If you cancel', [
        `<b>${CANCEL.fullRefundDays}+ days before check-in:</b> full refund.`,
        `<b>${CANCEL.halfRefundDays}–${CANCEL.fullRefundDays - 1} days before check-in:</b> 50% refund.`,
        `<b>Less than ${CANCEL.halfRefundDays * 24} hours before check-in, or you don't arrive:</b> no refund.`,
      ], `Days are counted to 14:00 on your check-in date, East Africa Time.`),
      S('Leaving early', `If you check out before your booked check-out date, the unused nights aren't refunded. If something about the apartment is wrong, tell us straight away so we can fix it — that's different, and we'll make it right.`),
      S('If we cancel', `If we ever can't host you (for example, a serious fault in the apartment), you get a full refund, and we'll help you find somewhere comparable if we can.`),
      S('Breaking the house rules', `Smoking indoors, parties or events, or unregistered guests staying overnight can end your stay without a refund. See the <a href="#/policies/damage">damage terms</a> for any costs.`),
      S('How to cancel', `Call or WhatsApp {support} with your booking reference (it starts with HRT-). The time we receive your message is the time we use to work out your refund.`),
      S('How refunds are paid', `To the mobile money number you paid with, within 5 working days of your cancellation. Mobile money transfer fees aren't refundable. Bookings made at a discounted offer price follow the same rules.`),
    ],
  },

  privacy: {
    title: 'Privacy notice',
    short: 'Privacy',
    icon: 'lock',
    intro: `We ask for your ID to keep our homes, our guests and our neighbours safe. This is what we collect, why, who sees it and when we delete it.`,
    sections: [
      S('What we collect', [
        `Your name, email, phone number, nationality and anything you write in your arrival note.`,
        `Your ID type, ID number, date of birth, a photo of your ID and a selfie.`,
        `Your booking dates, the amount paid and the mobile money number you paid with.`,
      ]),
      S('Why we collect it', [
        `To confirm who is staying and that the lead guest is 18 or older.`,
        `To send your booking confirmation, door code and Wi-Fi details.`,
        `To take payment and handle refunds.`,
        `To deal with damage or safety incidents, and to answer lawful requests from authorities.`,
      ], `We don't sell your data, use it for advertising, or send you marketing.`),
      S('Who can see it', [
        `The Heritagia hosts, through a password-protected admin page.`,
        `nTZS, who process your mobile money payment (they receive your name, phone and booking reference).`,
        `The services that run this site: our database and hosting (in the EU, Frankfurt) and our email provider.`,
      ], `We share information with authorities only when the law requires it.`),
      S('How long we keep it', [
        `<b>ID photo and selfie:</b> deleted automatically 90 days after your check-out — long enough to deal with any damage claim. If you don't complete payment, they're deleted after 7 days.`,
        `<b>Booking and payment records</b> (name, dates, amount): kept for up to 5 years for accounting and tax.`,
      ]),
      S('Your rights', `Under Tanzania's Personal Data Protection Act, 2022 you can ask to see the data we hold about you, correct it, or have it deleted when we no longer need it. To ask, call or WhatsApp {support} with your booking reference. We'll reply within 7 days.`),
      S('Keeping it safe', `Your ID photos travel over encrypted connections, are never public, and open only for a host who is signed in. Your booking page and door code are reachable only through the private link we send you, so please don't share it.`),
    ],
  },

  damage: {
    title: 'Damage terms',
    short: 'Damage',
    icon: 'security',
    intro: `We don't take a security deposit. Instead, we trust you to treat the apartment like your own home, and these terms explain what happens if something gets damaged.`,
    sections: [
      S('Your responsibility', `The lead guest is responsible for the apartment and everything in it during the stay, including damage caused by anyone they let in. Normal wear and tear — a scuffed floor, a bulb that blows — is on us.`),
      S('Accidents happen', `If something breaks, tell us within 24 hours on {support}. Accidents reported honestly are usually fixed at cost, often at no charge for small things.`),
      S('Set charges', [
        `<b>Smoking indoors:</b> TZS 150,000 deep-clean fee.`,
        `<b>Party or event, or unregistered overnight guests:</b> the stay can be ended without a refund, plus any cleaning or repair costs.`,
        `<b>Extra cleaning</b> (beyond what a normal stay needs): TZS 50,000.`,
        `<b>Lost keys, gate cards or remotes:</b> the replacement cost.`,
      ]),
      S('Other damage', `Broken or missing items are charged at the fair repair or replacement cost, never more than we actually pay.`),
      S('How a claim works', [
        `We inspect the apartment after check-out.`,
        `If there's damage, we send you photos and an itemised cost within 48 hours, by email and WhatsApp.`,
        `You have 3 days to reply or dispute it, and we'll look again in good faith.`,
        `Agreed amounts are paid by mobile money within 7 days.`,
      ], `If a claim goes unpaid, we may refuse future bookings and recover the amount through the proper legal channels.`),
    ],
  },
}
