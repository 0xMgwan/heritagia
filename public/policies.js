// Heritagia policies, shown at #/policies/<slug>. Edit the wording and numbers here.
// POLICIES_SW below is the Kiswahili version: change both when you change one.
// Keep CANCEL in step with the text: the stay page and checkout quote it too.
export const CANCEL = { fullRefundDays: 7, halfRefundDays: 2 }
export const UPDATED = '16 December 2026'
export const UPDATED_SW = '16 Desemba 2026'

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

// ---------------------------------------------------------------- Kiswahili
export const POLICIES_SW = {
  cancellation: {
    title: 'Kughairi na kurejeshewa pesa',
    short: 'Kughairi',
    icon: 'cal',
    intro: `Mipango hubadilika. Hiki ndicho hasa utakachorejeshewa ukighairi, na kinachotokea ikiwa sisi tutalazimika kughairi.`,
    sections: [
      S('Ukighairi wewe', [
        `<b>Siku ${CANCEL.fullRefundDays} au zaidi kabla ya kuingia:</b> unarejeshewa pesa yote.`,
        `<b>Siku ${CANCEL.halfRefundDays}–${CANCEL.fullRefundDays - 1} kabla ya kuingia:</b> unarejeshewa 50%.`,
        `<b>Chini ya saa ${CANCEL.halfRefundDays * 24} kabla ya kuingia, au usipofika:</b> hakuna kurejeshewa.`,
      ], `Siku zinahesabiwa hadi saa 8 mchana (14:00) siku ya kuingia, kwa saa za Afrika Mashariki.`),
      S('Kuondoka mapema', `Ukitoka kabla ya tarehe uliyohifadhi, usiku ambao haujatumika haurejeshwi. Ikiwa kuna tatizo kwenye apartment, tuambie mara moja tulirekebishe — hilo ni tofauti, na tutalishughulikia ipasavyo.`),
      S('Tukighairi sisi', `Ikitokea hatuwezi kukupokea (kwa mfano, hitilafu kubwa kwenye apartment), unarejeshewa pesa yote, na tutakusaidia kupata mahali pengine panapolingana kama tunaweza.`),
      S('Kuvunja sheria za nyumba', `Kuvuta sigara ndani, sherehe au hafla, au wageni wasiosajiliwa kulala kunaweza kusitisha malazi yako bila kurejeshewa pesa. Soma <a href="#/policies/damage">masharti ya uharibifu</a> kuhusu gharama zozote.`),
      S('Jinsi ya kughairi', `Piga simu au tuandikie WhatsApp {support} ukitaja namba ya uhifadhi (inaanza na HRT-). Muda tunaopokea ujumbe wako ndio tunaoutumia kukokotoa kiasi cha kurejeshewa.`),
      S('Jinsi pesa inavyorejeshwa', `Kwenye namba ya pesa ya simu uliyolipia, ndani ya siku 5 za kazi tangu ughairi. Ada za kutuma pesa kwa simu hazirejeshwi. Uhifadhi uliofanywa kwa bei ya ofa unafuata sheria hizi hizi.`),
    ],
  },

  privacy: {
    title: 'Taarifa ya faragha',
    short: 'Faragha',
    icon: 'lock',
    intro: `Tunaomba kitambulisho chako ili kulinda nyumba zetu, wageni wetu na majirani zetu. Hiki ndicho tunachokusanya, kwa nini, nani anakiona na lini tunakifuta.`,
    sections: [
      S('Tunachokusanya', [
        `Jina lako, barua pepe, namba ya simu, uraia na chochote unachoandika kwenye ujumbe wa kuwasili.`,
        `Aina ya kitambulisho, namba yake, tarehe ya kuzaliwa, picha ya kitambulisho na selfie.`,
        `Tarehe za uhifadhi, kiasi ulicholipa na namba ya pesa ya simu uliyolipia.`,
      ]),
      S('Kwa nini tunakusanya', [
        `Kuthibitisha nani anakaa na kwamba mgeni mkuu ana miaka 18 au zaidi.`,
        `Kukutumia uthibitisho wa uhifadhi, namba ya mlango na maelezo ya Wi-Fi.`,
        `Kupokea malipo na kushughulikia marejesho.`,
        `Kushughulikia uharibifu au matukio ya usalama, na kujibu maombi halali ya mamlaka.`,
      ], `Hatuuzi taarifa zako, hatuzitumii kwa matangazo, wala hatukutumii jumbe za masoko.`),
      S('Nani anaweza kuziona', [
        `Wenyeji wa Heritagia, kupitia ukurasa wa usimamizi unaolindwa kwa nenosiri.`,
        `nTZS, wanaoshughulikia malipo yako ya simu (wanapokea jina lako, simu na namba ya uhifadhi).`,
        `Huduma zinazoendesha tovuti hii: hifadhidata na seva zetu (Umoja wa Ulaya, Frankfurt) na mtoa huduma wa barua pepe.`,
      ], `Tunatoa taarifa kwa mamlaka pale tu sheria inapotaka.`),
      S('Tunazihifadhi kwa muda gani', [
        `<b>Picha ya kitambulisho na selfie:</b> zinafutwa zenyewe siku 90 baada ya kutoka — muda wa kutosha kushughulikia madai yoyote ya uharibifu. Usipokamilisha malipo, zinafutwa baada ya siku 7.`,
        `<b>Kumbukumbu za uhifadhi na malipo</b> (jina, tarehe, kiasi): zinahifadhiwa hadi miaka 5 kwa ajili ya hesabu na kodi.`,
      ]),
      S('Haki zako', `Chini ya Sheria ya Ulinzi wa Taarifa Binafsi ya Tanzania, 2022 unaweza kuomba kuona taarifa tulizonazo kukuhusu, kuzirekebisha, au kuzifuta pale tusipozihitaji tena. Kuomba, piga simu au tuandikie WhatsApp {support} ukitaja namba ya uhifadhi. Tutakujibu ndani ya siku 7.`),
      S('Usalama wa taarifa', `Picha za kitambulisho zinasafirishwa kwa njia iliyosimbwa, hazionekani hadharani, na hufunguka tu kwa mwenyeji aliyeingia. Ukurasa wa uhifadhi wako na namba ya mlango vinafikiwa tu kupitia kiungo binafsi tunachokutumia, hivyo tafadhali usikishiriki.`),
    ],
  },

  damage: {
    title: 'Masharti ya uharibifu',
    short: 'Uharibifu',
    icon: 'security',
    intro: `Hatuchukui amana. Badala yake, tunakuamini utaitunza apartment kama nyumba yako, na masharti haya yanaeleza kinachotokea kitu kikiharibika.`,
    sections: [
      S('Wajibu wako', `Mgeni mkuu anawajibika kwa apartment na kila kilichomo wakati wa malazi, ikiwemo uharibifu unaosababishwa na mtu yeyote aliyemruhusu kuingia. Uchakavu wa kawaida — sakafu kuchubuka, balbu kuungua — ni juu yetu.`),
      S('Ajali hutokea', `Kitu kikivunjika, tuambie ndani ya saa 24 kupitia {support}. Ajali zinazoripotiwa kwa uwazi kwa kawaida hurekebishwa kwa gharama halisi, na mara nyingi bila malipo kwa vitu vidogo.`),
      S('Gharama zilizopangwa', [
        `<b>Kuvuta sigara ndani:</b> TZS 150,000 ada ya usafi wa kina.`,
        `<b>Sherehe au hafla, au wageni wasiosajiliwa kulala:</b> malazi yanaweza kusitishwa bila kurejeshewa pesa, pamoja na gharama za usafi au matengenezo.`,
        `<b>Usafi wa ziada</b> (zaidi ya unaohitajika kwa malazi ya kawaida): TZS 50,000.`,
        `<b>Funguo, kadi za geti au rimoti zilizopotea:</b> gharama ya kununua mpya.`,
      ]),
      S('Uharibifu mwingine', `Vitu vilivyovunjika au kupotea vinatozwa kwa gharama halali ya kurekebisha au kununua mpya, kamwe si zaidi ya tunacholipa kwa kweli.`),
      S('Jinsi madai yanavyoshughulikiwa', [
        `Tunakagua apartment baada ya kutoka.`,
        `Kukiwa na uharibifu, tunakutumia picha na orodha ya gharama ndani ya saa 48, kwa barua pepe na WhatsApp.`,
        `Una siku 3 kujibu au kupinga, nasi tutaangalia upya kwa nia njema.`,
        `Kiasi mlichokubaliana kinalipwa kwa pesa ya simu ndani ya siku 7.`,
      ], `Dai lisipolipwa, tunaweza kukataa uhifadhi wa baadaye na kudai kiasi hicho kupitia njia halali za kisheria.`),
    ],
  },
}
