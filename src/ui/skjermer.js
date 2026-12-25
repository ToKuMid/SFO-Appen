// Skjermene «I dag» og «Ikke inne» (adresse #andre) (K-12, K-13, K-16, K-20). Utseende og flyt som i mockupen.
import { h, visDialog } from '../dom.js';
import { hentDag } from '../dag.js';
import { aktiveInitialer, byttInitialer } from './las.js';
import { hentInnstilling } from '../db.js';
import { dagerMellom, klokkeFra, klokkeslett } from '../dato.js';
import { STATUS } from '../model/status.js';
import { elevRad, kortGruppe, skjermTopp, sokMedKryss, sorterElever } from './felles.js';
import { kanAngres, knappAngre, knappFravaer, knappSjekkInn, knappSjekkUt } from './handlinger.js';
import { delKopi, lagKopi } from './sikkerhetskopi.js';
import { hentAvslutning, registrerAvslutning } from './avslutning.js';

// Søketeksten huskes når skjermen tegnes på nytt etter en inn- eller utsjekk.
let sokTekst = '';

const lenkeTil = (r) => `#elev/${r.elev.id}`;
const sorter = (rader) => {
  const rekkefolge = new Map(sorterElever(rader.map((r) => r.elev)).map((e, i) => [e.id, i]));
  return [...rader].sort((a, b) => rekkefolge.get(a.elev.id) - rekkefolge.get(b.elev.id));
};

function varselIkon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'varsel-ikon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M12 3 2 20h20L12 3z', 'M12 10v4', 'M12 17h.01']) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

function filtrer(liste, tekst) {
  const ord = tekst.toLocaleLowerCase('nb').trim().split(/\s+/).filter(Boolean);
  for (const li of liste.querySelectorAll('li[data-sok]')) li.hidden = !ord.every((o) => li.dataset.sok.includes(o));
}

// ---------- I dag ----------

export async function visIdag() {
  const d = await hentDag();
  const { tall, etterStatus, avtaleFor } = d;
  const avsluttet = await hentAvslutning(d);
  const inne = sorter(etterStatus[STATUS.INNE]);
  const initialer = aktiveInitialer() ?? '';

  const inneListe = h('ul', { class: 'liste', id: 'inne-liste' }, inne.map((r) => elevRad(r.elev, {
    avtale: avtaleFor.get(r.elev.id),
    ekstraMeta: r.innSiden ? `inn ${klokkeFra(r.innSiden)}` : null,
    lenke: lenkeTil(r),
    handling: knappSjekkUt(r),
  })));

  const varselListe = d.uregistrert.length ? h('ul', { class: 'liste varsel-liste', id: 'varsel-liste' },
    sorter(d.uregistrert).map((r) => elevRad(r.elev, {
      avtale: avtaleFor.get(r.elev.id),
      meta: `${r.elev.trinn}. trinn · ${kortGruppe(r.elev.skolegruppe)} · forventet`,
      lenke: lenkeTil(r),
      handling: knappSjekkInn(r, { stil: 'knapp-varsel' }),
      klasse: 'rad-i-varsel',
    }))) : null;

  const sok = h('input', {
    id: 'sok', type: 'search', placeholder: 'Navn eller trinn', autocomplete: 'off', value: sokTekst,
    oninput: () => {
      sokTekst = sok.value;
      filtrer(inneListe, sokTekst);
      if (varselListe) filtrer(varselListe, sokTekst);
    },
  });
  if (sokTekst) {
    filtrer(inneListe, sokTekst);
    if (varselListe) filtrer(varselListe, sokTekst);
  }

  return h('div', { class: 'skjerm' },
    skjermTopp({ tittel: 'I dag', visKlokke: true }),

    h('div', { class: 'hovedtall' },
      h('div', {},
        h('p', { class: 'hovedtall-etikett' }, 'Inne nå'),
        h('p', { class: 'hovedtall-tall', id: 'antall-inne' }, tall.inne)),
      h('div', { class: 'hovedtall-side' },
        h('p', {}, `av ${tall.forventet} forventet`),
        h('p', {}, `${tall.sjekketUt} sjekket ut`),
        h('p', {}, `${tall.meldtFravaer} meldt fravær`),
        tall.ikkeMott ? h('p', {}, `${tall.ikkeMott} ikke møtt`) : null)),

    // K-16: varsel for forventede barn som ikke er registrert etter varseltidspunktet
    varselListe ? h('section', { class: 'varselboks', id: 'varsel', 'aria-label': 'Varsel' },
      h('div', { class: 'varsel-topp' }, varselIkon(),
        h('p', {}, `${d.uregistrert.length} ${d.uregistrert.length === 1 ? 'barn er' : 'barn er'} ikke registrert etter ${klokkeslett(d.varseltid)}`)),
      varselListe) : null,

    !varselListe && tall.ikkeRegistrert > 0 ? h('a', { class: 'infolinje', href: '#andre' },
      h('span', {}, `${tall.ikkeRegistrert} forventet er ikke registrert ennå`),
      h('span', { class: 'infolinje-handling' }, 'Sjekk inn under Ikke inne')) : null,

    h('div', { class: 'sokerad' },
      h('div', { class: 'felt sok-felt' }, h('label', { for: 'sok', class: 'feltnavn' }, 'Søk etter barn'), sokMedKryss(sok)),
      h('div', { class: 'felt init-felt' },
        h('span', { class: 'feltnavn' }, 'Initialer'),
        h('button', {
          type: 'button', class: 'knapp init-knapp', id: 'initialer', 'aria-label': `Initialer ${initialer}. Trykk for å bytte`,
          onclick: async () => { if (await byttInitialer()) window.dispatchEvent(new Event('sfo:endret')); },
        }, initialer || '–'))),

    h('p', { class: 'seksjonstittel' }, `Inne (${tall.inne})`),
    inne.length ? inneListe : h('p', { class: 'dempet' }, tall.forventet ? 'Ingen barn er sjekket inn ennå.' : 'Ingen barn er forventet i dag.'),

    avslutningsfelt(avsluttet),
  );
}

// K-21: etter avslutning står det et grønt felt i stedet for «Avslutt dagen». Er noe registrert etterpå,
// ber feltet om å avslutte på nytt.
function avslutningsfelt(avsluttet) {
  const knapp = (tekst) => h('button', { type: 'button', class: 'knapp knapp-lenke', id: 'avslutt-dagen', onclick: () => dagsavslutning() }, tekst);
  if (!avsluttet) return knapp('Avslutt dagen');
  if (avsluttet.endretEtter) {
    return h('div', { class: 'avsluttet-felt avsluttet-endret', id: 'dag-avsluttet' },
      h('p', {}, 'Endret etter avslutning.'),
      knapp('Avslutt dagen på nytt'));
  }
  return h('a', { class: 'avsluttet-felt', href: '#ferdig', id: 'dag-avsluttet' },
    h('span', {}, `✓ Dagen er avsluttet kl. ${klokkeFra(avsluttet.tid)}`),
    h('span', { class: 'avsluttet-lenke' }, 'Vis oppsummering'));
}

// ---------- Ikke inne (#andre) ----------

export async function visAndre() {
  const d = await hentDag();
  const { etterStatus, avtaleFor, naa } = d;
  const forventet = sorter(etterStatus[STATUS.FORVENTET]);
  const ute = sorter(etterStatus[STATUS.UT]);
  const fravaer = sorter([...etterStatus[STATUS.MELDT_FRAVAER], ...etterStatus[STATUS.IKKE_MOTT]]);
  const ikkeSfo = sorter(etterStatus[STATUS.IKKE_SFO]);

  const seksjon = (tittel, rader, lagRad, { varsel = false, id } = {}) => (rader.length ? h('section', { class: 'seksjon', id },
    h('h2', { class: `seksjonstittel ${varsel ? 'varsel' : ''}` }, `${tittel} (${rader.length})`),
    h('ul', { class: 'liste' }, rader.map(lagRad))) : null);

  const tom = !forventet.length && !ute.length && !fravaer.length;

  return h('div', { class: 'skjerm' },
    skjermTopp({ tittel: 'Ikke inne', undertittel: 'Forventet, sjekket ut og fravær' }),

    seksjon(d.varselAktivt ? 'Forventet, ikke registrert' : 'Forventet', forventet, (r) => elevRad(r.elev, {
      avtale: avtaleFor.get(r.elev.id),
      lenke: lenkeTil(r),
      klasse: d.varselAktivt ? 'rad-varsel' : '',
      handling: h('div', { class: 'radknapper' }, knappSjekkInn(r), knappFravaer(r)),
    }), { varsel: d.varselAktivt, id: 'forventet' }),

    seksjon('Sjekket ut', ute, (r) => elevRad(r.elev, {
      meta: [`${r.elev.trinn}. trinn`, `ut ${klokkeFra(r.siste.tid)}`, r.siste.initialer].filter(Boolean).join(' · '),
      lenke: lenkeTil(r),
      handling: kanAngres(r, naa) ? knappAngre(r) : knappSjekkInn(r, { tekst: 'Sjekk inn igjen', stil: '' }),
    }), { id: 'sjekket-ut' }),

    seksjon('Fravær', fravaer, (r) => elevRad(r.elev, {
      meta: [`${r.elev.trinn}. trinn`, r.status === STATUS.IKKE_MOTT ? 'ikke møtt' : 'meldt fravær', r.siste.initialer].filter(Boolean).join(' · '),
      lenke: lenkeTil(r),
      handling: kanAngres(r, naa) ? knappAngre(r) : knappSjekkInn(r, { stil: '' }),
    }), { id: 'fravaer' }),

    tom ? h('section', { class: 'kort' }, h('p', { class: 'dempet' }, 'Alle forventede barn er inne.')) : null,

    // Åpen liste med overskrift, som de andre seksjonene (ønske fra SFO-leder, versjon 1.0.1).
    ikkeSfo.length ? h('section', { class: 'seksjon', id: 'ikke-sfo' },
      h('h2', { class: 'seksjonstittel' }, `Ikke SFO i dag (${ikkeSfo.length})`),
      h('p', { class: 'dempet liten ikke-sfo-hjelp' }, 'Kommer et av disse barna likevel, sjekk det inn her. Det lagres som ekstra SFO-dag.'),
      h('ul', { class: 'liste' }, ikkeSfo.map((r) => elevRad(r.elev, {
        lenke: lenkeTil(r),
        handling: knappSjekkInn(r, { stil: '' }),
      })))) : null,
  );
}

// ---------- Dagsavslutning (K-20) ----------

async function dagsavslutning() {
  // Sikkerhetskopien lages før dialogen vises, så delingsarket åpnes med en gang det trykkes.
  const [d, siste, kopi] = await Promise.all([hentDag(), hentInnstilling('sisteSikkerhetskopi'), lagKopi()]);
  const inne = sorter(d.etterStatus[STATUS.INNE]);
  const uregistrert = sorter(d.etterStatus[STATUS.FORVENTET]);
  const kopiIDag = siste && dagerMellom(siste) === 0;
  const dagerSiden = siste ? dagerMellom(siste) : null;
  const navneliste = (rader) => h('ul', { class: 'importliste' }, rader.map((r) => h('li', {}, `${r.elev.fornavn} ${r.elev.etternavn}`)));
  let deling = null;
  const delMedTrykk = () => { deling = delKopi(kopi, { forTekst: 'Dagen er avsluttet. ' }); };

  const svar = await visDialog({
    tittel: 'Avslutte dagen',
    innhold: [
      inne.length
        ? [h('p', { class: 'advarsel' }, `${inne.length} barn står fortsatt som inne. Sjekk ut eller rett før du går.`), navneliste(inne)]
        : h('p', {}, 'Ingen barn står som inne.'),
      uregistrert.length
        ? [h('p', {}, `${uregistrert.length} forventet ble aldri registrert. Marker fravær eller sjekk inn under Ikke inne.`), navneliste(uregistrert)]
        : null,
      kopiIDag
        ? h('p', { class: 'ok-linje', id: 'kopi-status' }, `✓ Sikkerhetskopi er tatt i dag kl. ${klokkeFra(siste)}.`)
        : h('p', { class: 'advarsel', id: 'kopi-status' }, 'Sikkerhetskopi er ikke tatt i dag. Velg «Arkiver i Filer» og SFO-mappen i OneDrive.'),
    ],
    knapper: kopiIDag
      ? [
        { tekst: 'Tilbake', verdi: 'lukk' },
        { tekst: 'Ta ny kopi', verdi: 'kopi', id: 'ny-kopi', vedTrykk: delMedTrykk },
        { tekst: 'Avslutt dagen', verdi: 'avslutt', type: 'primar', id: 'avslutt-ok' },
      ]
      : [
        { tekst: 'Tilbake', verdi: 'lukk' },
        { tekst: 'Avslutt uten kopi', verdi: 'uten', id: 'avslutt-uten-kopi' },
        { tekst: 'Ta sikkerhetskopi og avslutt', verdi: 'kopi', type: 'primar', id: 'kopi-og-avslutt', vedTrykk: delMedTrykk },
      ],
  });

  if (svar === 'kopi' && deling) {
    await deling;
  } else if (svar === 'uten') {
    // Mer enn en uke uten sikkerhetskopi: be om en ekstra bekreftelse.
    if (dagerSiden === null || dagerSiden > 7) {
      const bekreft = await visDialog({
        tittel: 'Avslutte uten sikkerhetskopi?',
        innhold: [h('p', { class: 'advarsel' }, dagerSiden === null
          ? 'Det er aldri tatt sikkerhetskopi. Blir telefonen borte, er alle data tapt.'
          : `Det er ${dagerSiden} dager siden siste sikkerhetskopi. Blir telefonen borte, er alt siden da tapt.`)],
        knapper: [{ tekst: 'Tilbake', verdi: 'nei' }, { tekst: 'Avslutt uten kopi', verdi: 'ja', type: 'fare' }],
      });
      if (bekreft !== 'ja') return;
    }
  }
  if (['kopi', 'avslutt', 'uten'].includes(svar)) {
    // K-21: lagre avslutningen, slett dagens merknader og vis «Takk for i dag».
    await registrerAvslutning();
    location.hash = 'ferdig';
    return;
  }
  window.dispatchEvent(new Event('sfo:endret'));
}
