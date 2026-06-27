/* ============================================================
   WORTH IT? — value model data (v3)
   ------------------------------------------------------------
   v3 changes:
   - Sensor size questions (main / ultrawide / telephoto) are now
     a single-tap list of real, recognisable sensor sizes rather
     than a chain of "bigger than X?" follow-ups — same precision,
     a third of the taps.
   - Chipset is now a direct AnTuTu number entry compared against
     the live tier baseline, not a vague bucket.
   - Battery and display are now precise inputs too.
   - "Not sure" has been removed everywhere. Every question is
     answerable from a spec sheet; if you don't know, look it up
     first — guessing produces a worse result than checking.
   ============================================================ */

const TIERS = [
  {
    id: 'ultra-budget',
    name: 'Ultra budget',
    min: 0,
    max: 200,
    color: '#FFB454',
    baseline: {
      sensorThreshold: 1/2.76, // realistic at this price — a 1/1.95" or bigger is a bonus, not the bar
      sensorLabel: '1/2.76"',
      antutu: 500000, // realistic floor: ~300k-500k with a bigger sensor, or ~600-800k with a smaller one, is fine here
      antutuLabel: '~500,000 (e.g. Helio G99, Snapdragon 4 Gen 2)',
      refreshHz: 90,
      resolution: 'fhd',
      battery: 6000,
      chargingW: 33,
      ois: false,
      hasTele: false,
      hasUW: false, // genuinely optional at this price — most ultra-budget phones skip it entirely
      oled: false
    }
  },
  {
    id: 'budget',
    name: 'Budget',
    min: 200,
    max: 250,
    color: '#FFB454',
    baseline: {
      sensorThreshold: 1/1.95, // 1/1.95" as decimal
      sensorLabel: '1/1.95"',
      antutu: 800000,
      antutuLabel: '~800,000 (e.g. Dimensity 7300, Snapdragon 6 Gen 3)',
      refreshHz: 120,
      resolution: 'fhd',
      battery: 6500,
      chargingW: 45,
      ois: false,
      hasTele: false,
      hasUW: true,
      oled: true
    }
  },
  {
    id: 'entry-mid',
    name: 'Entry mid-range',
    min: 250,
    max: 400,
    color: '#FFB454',
    baseline: {
      sensorThreshold: 1/1.56, // 1/1.56"
      sensorLabel: '1/1.56"',
      antutu: 1500000,
      antutuLabel: '~1,500,000 (e.g. Dimensity 8400 / Snapdragon 7 Gen 4)',
      refreshHz: 120,
      resolution: 'fhd',
      battery: 7000,
      chargingW: 67,
      ois: true,
      hasTele: false,
      hasUW: true,
      oled: true
    }
  },
  {
    id: 'upper-mid',
    name: 'Upper mid-range',
    min: 400,
    max: 550,
    color: '#5EE6A8',
    baseline: {
      sensorThreshold: 1/1.31, // 1/1.31"
      sensorLabel: '1/1.31"',
      antutu: 2000000,
      antutuLabel: '~2,000,000+ (flagship-class: Snapdragon 8 Elite Gen 5 / Dimensity 9500)',
      refreshHz: 120,
      resolution: 'fhd',
      battery: 7000,
      chargingW: 67,
      ois: true,
      hasTele: true,
      hasUW: true,
      oled: true
    }
  },
  {
    id: 'flagship-killer',
    name: 'Lower flagship / "flagship killer"',
    min: 550,
    max: 750,
    color: '#5EE6A8',
    baseline: {
      sensorThreshold: 1/1.3, // 1/1.3"
      sensorLabel: '1/1.3"',
      antutu: 2400000,
      antutuLabel: '~2,400,000+ (top-tier chipset, no excuses at this price)',
      refreshHz: 120,
      resolution: 'qhd',
      battery: 7000,
      chargingW: 80,
      ois: true,
      hasTele: true,
      hasUW: true,
      oled: true
    }
  },
  {
    id: 'flagship',
    name: 'Flagship',
    min: 750,
    max: 1100,
    color: '#5EE6A8',
    baseline: {
      sensorThreshold: 1/1.28, // 1/1.28"
      sensorLabel: '1/1.28"',
      antutu: 2600000,
      antutuLabel: '~2,600,000+ (and it had better be the latest generation)',
      refreshHz: 120,
      resolution: 'qhd',
      battery: 7000,
      chargingW: 80,
      ois: true,
      hasTele: true,
      hasUW: true,
      oled: true
    }
  },
  {
    id: 'ultra-flagship',
    name: 'Ultra-flagship',
    min: 1100,
    max: 100000,
    color: '#5EE6A8',
    baseline: {
      sensorThreshold: 1/1.3, // realistic top-end bar; true 1" sensors are rare even at this tier
      sensorLabel: '1/1.0" – 1/1.3"',
      antutu: 2800000,
      antutuLabel: '~2,800,000+, with two genuinely useful zoom lenses',
      refreshHz: 120,
      resolution: 'qhd',
      battery: 7000,
      chargingW: 80,
      ois: true,
      hasTele: true,
      hasUW: true,
      oled: true
    }
  }
];

function getTier(price) {
  for (const t of TIERS) {
    if (price >= t.min && price < t.max) return t;
  }
  return TIERS[TIERS.length - 1];
}

/* ============================================================
   DISPLAY-ONLY PRICE BANDS
   These control only the label shown to the person while they
   type a price and on the result screen — they are intentionally
   separate from TIERS above, which drive the actual scoring
   baselines. Changing these names/boundaries never changes a
   score; it only changes what the price range is called.
   ============================================================ */
const DISPLAY_TIERS = [
  { min: 0, max: 150, name: 'Ultra budget' },
  { min: 150, max: 250, name: 'Budget' },
  { min: 250, max: 350, name: 'Midrange' },
  { min: 350, max: 400, name: 'Flagship killer' },
  { min: 400, max: 500, name: 'Base model flagship' },
  { min: 500, max: 700, name: 'Plus flagship' },
  { min: 700, max: 100000, name: 'Ultra flagship' }
];

function getDisplayTierName(price) {
  for (const t of DISPLAY_TIERS) {
    if (price >= t.min && price < t.max) return t.name;
  }
  return DISPLAY_TIERS[DISPLAY_TIERS.length - 1].name;
}

// Linear interpolation of numeric baselines between tier midpoints.
// Same approach as before: smooth scaling within the ladder, with a
// capped top anchor so ultra-flagship prices don't dilute the bar.
function getInterpolatedBaseline(price) {
  const idx = TIERS.findIndex(t => price >= t.min && price < t.max);
  const tier = TIERS[idx === -1 ? TIERS.length - 1 : idx];

  const anchors = TIERS.map(t => ({ tier: t, mid: (t.min + t.max) / 2 }));
  anchors[anchors.length - 1].mid = anchors[anchors.length - 1].tier.min + 250;

  let lowerA = anchors[0], upperA = anchors[anchors.length - 1];
  for (let i = 0; i < anchors.length - 1; i++) {
    if (price >= anchors[i].mid && price <= anchors[i + 1].mid) {
      lowerA = anchors[i];
      upperA = anchors[i + 1];
      break;
    }
  }
  if (price <= anchors[0].mid) { lowerA = upperA = anchors[0]; }
  if (price >= anchors[anchors.length - 1].mid) { lowerA = upperA = anchors[anchors.length - 1]; }

  const span = upperA.mid - lowerA.mid;
  const frac = span > 0 ? Math.max(0, Math.min(1, (price - lowerA.mid) / span)) : 0;

  const lower = lowerA.tier, upper = upperA.tier;
  const lerp = (a, b) => a + (b - a) * frac;

  return {
    tier,
    price,
    sensorThreshold: lerp(lower.baseline.sensorThreshold, upper.baseline.sensorThreshold),
    sensorLabel: tier.baseline.sensorLabel,
    antutu: Math.round(lerp(lower.baseline.antutu, upper.baseline.antutu)),
    antutuLabel: tier.baseline.antutuLabel,
    refreshHz: Math.round(lerp(lower.baseline.refreshHz, upper.baseline.refreshHz)),
    resolution: tier.baseline.resolution,
    battery: Math.round(lerp(lower.baseline.battery, upper.baseline.battery)),
    chargingW: Math.round(lerp(lower.baseline.chargingW, upper.baseline.chargingW)),
    ois: tier.baseline.ois,
    hasTele: tier.baseline.hasTele,
    hasUW: tier.baseline.hasUW,
    oled: tier.baseline.oled
  };
}

/* ============================================================
   SENSOR SIZE OPTIONS
   Real, recognisable sensor sizes used across current phones,
   largest to smallest, stored as decimal (1 divided by the
   printed fraction) so they can be compared numerically against
   a tier's sensorThreshold. Shared by main/ultrawide/telephoto
   sensor questions.
   ============================================================ */

const SENSOR_SIZES = [
  { label: '1" or bigger', decimal: 1.0 },
  { label: '1/1.12"', decimal: 1/1.12 },
  { label: '1/1.28"', decimal: 1/1.28 },
  { label: '1/1.3"', decimal: 1/1.3 },
  { label: '1/1.31"', decimal: 1/1.31 },
  { label: '1/1.4"', decimal: 1/1.4 },
  { label: '1/1.56"', decimal: 1/1.56 },
  { label: '1/1.95"', decimal: 1/1.95 },
  { label: '1/2.0"', decimal: 1/2.0 },
  { label: '1/2.76"', decimal: 1/2.76 },
  { label: 'Smaller than 1/2.76", or not listed', decimal: 1/3.2 }
];

function sensorDecimalToLabel(decimal) {
  let closest = SENSOR_SIZES[0];
  let closestDiff = Infinity;
  for (const s of SENSOR_SIZES) {
    const diff = Math.abs(s.decimal - decimal);
    if (diff < closestDiff) { closestDiff = diff; closest = s; }
  }
  return closest.label;
}

/* ============================================================
   QUESTION BANK
   Every question is answerable directly from a spec sheet —
   GSMArena, the manufacturer's site, or a quick AI lookup. No
   "not sure" options: if a spec is unknown, the responsibility
   is on the person taking the test to check it first, since a
   guess produces a worse (less honest) result than a real answer.
   ============================================================ */

const QUESTIONS = [
  {
    id: 'antutu',
    category: 'Chipset',
    weight: 0.30,
    type: 'number',
    text: (b) => `What's the phone's AnTuTu v11 score?`,
    help: (b) => `Look up the exact chipset name (not just "Snapdragon" — the full model, e.g. "Snapdragon 8 Elite Gen 5") on AnTuTu's official ranking list or nanoreview.net, and enter its typical score. At this price, ${b.antutuLabel} is the bar.`,
    placeholder: 'e.g. 2400000',
    unit: ''
  },
  {
    id: 'sensorMain',
    category: 'Main camera',
    weight: 0.18,
    type: 'select',
    text: (b) => `What's the main camera's sensor size?`,
    help: (b) => `Listed on GSMArena under "Main Camera" — look for the fraction (e.g. "1/1.31""). At this price, ${b.sensorLabel} is the bar. Smaller fraction means a bigger sensor.`,
    sensorQuestion: true
  },
  {
    id: 'hasUltrawide',
    category: 'Ultrawide lens',
    weight: 0.10,
    type: 'select-with-none',
    text: () => `Does it have a separate ultrawide lens, and what's its sensor size?`,
    help: () => `Check the rear camera list on GSMArena for a second lens described as "ultrawide." If there's no separate ultrawide lens at all, pick "No ultrawide lens."`,
    sensorQuestion: true,
    noneLabel: 'No ultrawide lens'
  },
  {
    id: 'hasTelephoto',
    category: 'Telephoto lens',
    weight: 0.12,
    type: 'select-with-none',
    text: (b) => b.hasTele
      ? `Does it have a telephoto lens, and what's its sensor size?`
      : `Does it have a telephoto lens? (Not required at this price, but counts in your favour if present.)`,
    help: (b) => b.hasTele
      ? `At this price a dedicated telephoto/zoom lens is expected, not a luxury. Check GSMArena's camera list for a lens described as "telephoto" or "periscope," and note its sensor size.`
      : `A telephoto lens isn't expected at this price, but if the phone has one anyway, that's a genuine bonus worth crediting.`,
    sensorQuestion: true,
    noneLabel: 'No telephoto lens'
  },
  {
    id: 'battery',
    category: 'Battery',
    weight: 0.16,
    type: 'number',
    text: () => `What's the battery capacity, in mAh?`,
    help: () => `Printed on the spec sheet, almost always in the first few lines. Silicon-carbon battery tech means 7,000mAh is now the realistic floor at every price point — there's no longer a good excuse for a small cell.`,
    placeholder: 'e.g. 7000',
    unit: 'mAh'
  },
  {
    id: 'panelType',
    category: 'Display panel',
    weight: 0.06,
    type: 'choice',
    text: (b) => b.oled
      ? `Is the display OLED/AMOLED (not LCD)?`
      : `Is the display OLED/AMOLED, or LCD?`,
    help: (b) => b.oled
      ? `Above roughly £200, OLED is the expected standard — look for "AMOLED" or "OLED" specifically on the spec sheet. "IPS LCD" doesn't count, even if the rest of the screen specs look fine.`
      : `At this price LCD is still common and not a dealbreaker, but OLED is a genuine bonus if present.`,
    options: [
      { label: 'OLED/AMOLED', value: 1.0 },
      { label: 'LCD', value: 0.45 }
    ]
  },
  {
    id: 'refreshRate',
    category: 'Refresh rate',
    weight: 0.05,
    type: 'choice',
    text: () => `What's the screen's refresh rate?`,
    help: (b) => `Printed on the spec sheet, almost always alongside the screen size. At this price, ${b.refreshHz}Hz is the bar. Anything above 120Hz scores the same as 120Hz here — Android only actually supports up to 120Hz, so 144Hz/165Hz/185Hz panels are a spec-sheet number rather than a felt difference.`,
    options: [
      { label: '60Hz', value: 60 },
      { label: '90Hz', value: 90 },
      { label: '120Hz', value: 120 },
      { label: '144Hz', value: 120 },
      { label: '165Hz', value: 120 },
      { label: '185Hz', value: 120 }
    ]
  },
  {
    id: 'resolution',
    category: 'Resolution',
    weight: 0.03,
    type: 'choice',
    text: () => `Is the resolution at least 1080p (Full HD)?`,
    help: () => `Most phones now actually ship at 1.5K ("1220p"), which clears this comfortably — this question is really only catching genuinely low-res panels.`,
    options: [
      { label: 'Yes, 1080p or sharper', value: 1.0 },
      { label: 'No, below 1080p', value: 0.1 }
    ]
  },
  {
    id: 'frame',
    category: 'Build quality',
    weight: 0.04,
    type: 'choice',
    text: () => `Does the phone have a metal frame, or plastic?`,
    help: (b) => b.tier.id === 'flagship-killer' || b.tier.id === 'flagship' || b.tier.id === 'ultra-flagship'
      ? `Above roughly £350, a metal frame is the standard — plastic here is the exception, not the norm. (The back panel being glass or plastic doesn't matter; that's a durability choice, not a quality one — plenty of modern flagships use fibreglass-reinforced plastic backs deliberately.) Check the spec sheet's "Build" section.`
      : `Below £350, a plastic frame is normal and not a red flag — metal here is a nice bonus, not an expectation. (The back panel material doesn't matter either way; that's about durability preference, not cost-cutting.)`,
    options: [
      { label: 'Metal frame', value: 1.0 },
      { label: 'Plastic frame', value: 0.75 }
    ]
  },
  {
    id: 'ram',
    category: 'RAM',
    weight: 0.06,
    type: 'choice',
    text: () => `How much RAM does the base configuration have?`,
    help: (b) => `Listed on the spec sheet alongside storage, usually as "RAM" or "Memory." ${b.price < 150 ? 'At this price, 4-6GB is normal.' : b.price < 350 ? 'At this price, 8GB is the realistic minimum.' : '12GB is the realistic minimum at this price — 16GB or 24GB is nice but barely moves the needle day to day.'}`,
    options: [
      { label: '4GB', value: 4 },
      { label: '6GB', value: 6 },
      { label: '8GB', value: 8 },
      { label: '12GB', value: 12 },
      { label: '16GB', value: 16 },
      { label: '24GB or more', value: 24 }
    ]
  },
  {
    id: 'storage',
    category: 'Storage',
    weight: 0.05,
    type: 'choice',
    text: () => `How much storage does the base configuration have?`,
    help: (b) => `Listed right next to RAM on the spec sheet. ${b.price < 200 ? 'At this price, 128GB is the realistic minimum.' : '256GB is the realistic minimum at this price — anything less is a genuine shortfall.'}`,
    options: [
      { label: '64GB', value: 64 },
      { label: '128GB', value: 128 },
      { label: '256GB', value: 256 },
      { label: '512GB', value: 512 },
      { label: '1TB or more', value: 1024 }
    ]
  },
  {
    id: 'ois',
    category: 'Stabilisation',
    weight: 0.10,
    type: 'choice',
    text: () => `Does the main camera have optical image stabilisation (OIS)?`,
    help: () => `OIS is genuinely standard above the very cheapest phones now, so this only moves the needle at the bottom of the market — but at this price it's a fair ask.`,
    options: [
      { label: 'Yes', value: 1.0 },
      { label: 'No', value: 0.55 }
    ],
    // Only asked below £250 — table stakes everywhere else.
    showIf: (b) => b.tier.id === 'ultra-budget' || b.tier.id === 'budget'
  }
];
