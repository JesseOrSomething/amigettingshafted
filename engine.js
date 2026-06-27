/* ============================================================
   WORTH IT? — scoring engine (v3)
   ------------------------------------------------------------
   Scoring is now continuous rather than bucketed: AnTuTu score,
   sensor sizes, and battery capacity are compared directly
   against the live tier baseline as a ratio, rather than mapped
   to a handful of preset option values. This is both more
   accurate (no "close enough" guessing) and removes the need
   for a "not sure" fallback — every answer is a real number or
   a real, GSMArena-checkable selection.

   The same core principles from v2 carry over: each category
   scored independently against its tier baseline, a glaring
   weakness drags the score down harder than a plain average,
   an elite-sweep bonus rewards clearing every bar comfortably,
   and ultra-flagship pricing faces a diminishing-returns penalty.
   ============================================================ */

// Convert a raw value compared to a baseline into a 0–1 score,
// with smooth scaling above/below 1.0x rather than hard buckets.
// ratio = actual / baseline. 1.0 ratio = exactly meets the bar.
//
// leniency stretches the curve for tiers where "meeting the bar"
// should already read as a strong result, because there's little
// realistic headroom above it (a £150 phone clearing its own
// realistic floor IS the good outcome — there's no flagship-style
// "comfortably exceeds" to reserve top marks for). Higher tiers
// pass leniency = 1 (no change to existing calibration).
function ratioToScore(ratio, leniency = 1) {
  if (ratio >= 1.5) return 1.0;
  if (ratio >= 1.0) {
    const base = 0.75 + (ratio - 1.0) * 0.5;
    return Math.min(1, base + (1 - base) * (leniency - 1) * 0.6);
  }
  if (ratio >= 0.85) {
    const base = 0.45 + (ratio - 0.85) * 2.0;
    return Math.min(1, base * leniency);
  }
  if (ratio >= 0.6) {
    const base = 0.15 + (ratio - 0.6) * 1.2;
    return Math.min(1, base * leniency);
  }
  return Math.max(0, ratio * 0.25 * leniency);
}

function scoreTest(price, answers) {
  const baseline = getInterpolatedBaseline(price);
  const activeQuestions = QUESTIONS.filter(q => !q.showIf || q.showIf(baseline));

  // Ultra-budget has little realistic headroom above its own baseline,
  // so "meeting the bar" there should read as a genuinely strong
  // result, not merely adequate. Budget gets a smaller version of the
  // same treatment; every tier from entry-mid up uses the original,
  // already-calibrated curve.
  let leniency = 1;
  if (baseline.tier.id === 'ultra-budget') leniency = 1.55;
  else if (baseline.tier.id === 'budget') leniency = 1.2;

  let weightedSum = 0;
  let totalWeight = 0;
  const categoryResults = [];

  for (const q of activeQuestions) {
    const ans = answers[q.id];
    if (ans === undefined) continue;

    let value, raw, ratio;

    if (q.id === 'antutu') {
      raw = ans;
      ratio = baseline.antutu > 0 ? ans / baseline.antutu : 1;
      value = ratioToScore(ratio, leniency);
    } else if (q.id === 'battery') {
      raw = ans;
      ratio = baseline.battery > 0 ? ans / baseline.battery : 1;
      value = ratioToScore(ratio, leniency);
    } else if (q.id === 'refreshRate') {
      raw = ans;
      ratio = baseline.refreshHz > 0 ? ans / baseline.refreshHz : 1;
      value = ratioToScore(ratio, leniency);
    } else if (q.id === 'ram') {
      raw = ans;
      // realistic minimum by price: <£150 -> 4-6GB normal, £200+ -> 8GB,
      // £350+ -> 12GB. Above the bar, extra RAM (16/24GB) gives only a
      // small extra nudge rather than a proportional reward, since it
      // makes little practical difference day to day.
      let minRam;
      if (price < 150) minRam = 5; // midpoint of the normal 4-6GB range
      else if (price < 350) minRam = 8;
      else minRam = 12;
      ratio = ans / minRam;
      if (ans >= minRam) {
        // meeting the bar is already strong; extra capacity beyond it
        // is heavily compressed so 16GB/24GB don't run away with the score
        const overage = Math.min(1, (ans - minRam) / minRam);
        value = Math.min(1, 0.82 + overage * 0.18);
      } else {
        value = ratioToScore(ratio, leniency);
      }
    } else if (q.id === 'storage') {
      raw = ans;
      // realistic minimum by price: £100+ -> 128GB, £200+ -> 256GB,
      // £350+ -> 256GB strictly (same floor — no extra credit implied
      // for going past it, just don't penalise phones that do).
      let minStorage;
      if (price < 200) minStorage = 128;
      else minStorage = 256;
      ratio = ans / minStorage;
      if (ans >= minStorage) {
        const overage = Math.min(1, (ans - minStorage) / minStorage);
        value = Math.min(1, 0.85 + overage * 0.15);
      } else {
        value = ratioToScore(ratio, leniency);
      }
    } else if (q.sensorQuestion) {
      // ans is a decimal sensor value, or null/0 for "no lens"
      if (q.id === 'sensorMain') {
        raw = ans;
        ratio = baseline.sensorThreshold > 0 ? ans / baseline.sensorThreshold : 1;
        value = ratioToScore(ratio, leniency);
      } else {
        // ultrawide / telephoto: presence matters first, sensor size second
        const required = q.id === 'hasTelephoto' ? baseline.hasTele : baseline.hasUW;
        if (ans === null || ans === 0) {
          // no lens present
          raw = null;
          value = required ? 0.05 : 0.78; // missing-when-expected is bad; missing-when-optional barely moves the needle
        } else {
          raw = ans;
          // having the lens at all is worth most of the credit; sensor
          // size on a secondary lens is a smaller secondary factor
          const sizeBonus = Math.min(0.25, (ans / (1/2.76)) * 0.25);
          value = required ? Math.min(1, 0.75 + sizeBonus) : Math.min(1, 0.85 + sizeBonus);
        }
      }
    } else {
      // choice-type (display, ois)
      raw = ans;
      value = Math.min(1, ans * Math.max(1, leniency * 0.85));
    }

    categoryResults.push({ id: q.id, category: q.category, value, weight: q.weight, raw, ratio });
    weightedSum += value * q.weight;
    totalWeight += q.weight;
  }

  const baseRaw = totalWeight > 0 ? weightedSum / totalWeight : 0.5;

  // ---- Ultra-budget trade-off recognition ----
  // At this price, a phone deliberately leaning into chipset OR camera
  // (rather than mediocre at both) is a legitimate design choice, not
  // a shortfall. If one of the two is genuinely strong while the other
  // is weak, credit the strong one more heavily here specifically,
  // rather than letting a plain average punish the "sacrificed" side
  // as if it were an unintentional deficiency.
  let tradeoffAdjustedRaw = baseRaw;
  if (baseline.tier.id === 'ultra-budget') {
    const antutuR = categoryResults.find(r => r.id === 'antutu');
    const sensorR = categoryResults.find(r => r.id === 'sensorMain');
    if (antutuR && sensorR) {
      const strongOne = Math.max(antutuR.value, sensorR.value);
      const weakOne = Math.min(antutuR.value, sensorR.value);
      if (strongOne >= 0.75 && weakOne < 0.5) {
        // recompute the weighted average using the stronger of the two
        // for both their weights, since the trade-off was deliberate
        const otherWeightedSum = weightedSum - (antutuR.value * antutuR.weight) - (sensorR.value * sensorR.weight);
        const combinedWeight = antutuR.weight + sensorR.weight;
        const adjustedSum = otherWeightedSum + strongOne * combinedWeight * 0.85; // 85% credit, not full double-counting
        tradeoffAdjustedRaw = totalWeight > 0 ? adjustedSum / totalWeight : baseRaw;
      }
    }
  }

  // ---- Glaring-weakness penalty ----
  let penalty = 0;
  for (const r of categoryResults) {
    // skip the penalty for whichever side of an ultra-budget chipset/
    // camera trade-off was deliberately sacrificed
    if (baseline.tier.id === 'ultra-budget' && (r.id === 'antutu' || r.id === 'sensorMain') && tradeoffAdjustedRaw !== baseRaw) {
      continue;
    }
    if (r.value <= 0.3) {
      const deficit = 0.3 - r.value;
      penalty += deficit * r.weight * 2.6;
    }
  }

  let afterPenalty = Math.max(0, tradeoffAdjustedRaw - penalty);

  // ---- Elite-value bonus ----
  let bonus = 0;
  const answeredCount = categoryResults.length;
  const excellentCount = categoryResults.filter(r => r.value >= 0.95).length;
  if (answeredCount >= 3 && excellentCount === answeredCount) {
    bonus = 0.12;
  } else if (answeredCount >= 3 && excellentCount / answeredCount >= 0.75) {
    bonus = 0.05;
  }

  // ---- Diminishing-returns penalty (top of the market) ----
  let escalationPenalty = 0;
  if (baseline.tier.id === 'ultra-flagship') {
    const overage = Math.max(0, price - (baseline.tier.min + 50));
    escalationPenalty = Math.min(3.2, (overage / 100) * 1.85);
  }

  const rawScore = Math.max(0, Math.min(1, afterPenalty + bonus));
  let score10 = Math.round(rawScore * 1000) / 100;
  score10 = Math.max(0, score10 - escalationPenalty);

  // ---- Elite ceiling at the top of the market ----
  const tierSpan = baseline.tier.max - baseline.tier.min;
  const posInTier = tierSpan > 0 && tierSpan < 100000
    ? (price - baseline.tier.min) / tierSpan
    : 0;
  const expensiveForTier = (baseline.tier.id === 'flagship' || baseline.tier.id === 'ultra-flagship') && posInTier > 0.4;
  if (expensiveForTier) {
    score10 = Math.min(score10, 8.9);
  }

  score10 = Math.round(score10 * 10) / 10;

  return {
    baseline,
    price,
    score10,
    categoryResults,
    verdict: getVerdict(score10),
    notes: buildNotes(categoryResults, baseline, price)
  };
}

// Recalibrated against real reference points:
//   9.0+  Elite value      — Realme Neo 8, Xiaomi 17 Ultra, Redmi K90 Pro Max, Poco X8 Pro
//   7.5+  Very good value  — Xiaomi 17, Oppo Find X9 Pro
//   6.0+  Okay value       — OnePlus 15, Oppo Find X9 Ultra (diminishing returns at the top)
//   4.0+  Poor value       — Pixel 10, Honor 600 Pro
//   3.0+  Abysmal value    — Pixel 10a, Pixel 9a, Oppo Reno 16 Pro
//   <3.0  Scam             — iPhone 17e, iPhone Air, iPhone 17
function getVerdict(score10) {
  if (score10 >= 9.0) return { label: 'Elite value', tone: 'good', summary: "This is the kind of spec sheet people screenshot to prove a point. Near the top of what your money can buy right now." };
  if (score10 >= 7.5) return { label: 'Very good value', tone: 'good', summary: 'Strong spec sheet for the price, with at most one minor compromise. A safe recommendation.' };
  if (score10 >= 6.0) return { label: 'Okay value', tone: 'mixed', summary: "Not a rip-off, but not a standout either — you're paying close to fair price for what's actually inside." };
  if (score10 >= 4.0) return { label: 'Poor value', tone: 'bad', summary: 'The price has outrun the hardware. Several specs trail what competitors offer for similar money.' };
  if (score10 >= 3.0) return { label: 'Abysmal value', tone: 'bad', summary: "Multiple core specs are genuinely behind where this price should land. Hard to justify next to the competition." };
  return { label: 'Scam', tone: 'bad', summary: "You're paying a premium for a brand name on hardware that doesn't back it up. This is the gap people get burned by." };
}

/* ============================================================
   TIPS / NOTES
   Generates specific, concrete callouts per category — both
   weaknesses ("the sensor is tiny for this price") and genuine
   strengths ("this is an exceptionally large sensor at this
   price point"), rather than just a couple of generic lines.
   ============================================================ */

function formatAntutu(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(2).replace(/\.?0+$/, '') + 'M';
  return n.toLocaleString();
}

function buildNotes(results, baseline, price) {
  const notes = [];

  const byId = {};
  results.forEach(r => { byId[r.id] = r; });

  // ---- Chipset ----
  const ant = byId['antutu'];
  if (ant) {
    if (ant.ratio >= 1.4) {
      notes.push({ tone: 'good', text: `The chipset benchmarks at roughly ${ant.ratio.toFixed(1)}x the score this price normally buys — that's a genuinely above-average, sometimes flagship-tier processor for the money.` });
    } else if (ant.ratio >= 1.05) {
      notes.push({ tone: 'good', text: `Performance is appropriate, even slightly above average, for what £${price} should buy.` });
    } else if (ant.ratio < 0.55) {
      notes.push({ tone: 'bad', text: `The chipset is significantly underpowered for this price — benchmarking at only around ${Math.round(ant.ratio * 100)}% of what a fairly-priced phone at £${price} should offer. This is the kind of gap that shows up in everyday smoothness, not just gaming.` });
    } else if (ant.ratio < 0.85) {
      notes.push({ tone: 'bad', text: `The chipset is noticeably behind for this price — you're getting meaningfully less processing power than competitors offer at £${price}.` });
    }
  }

  // ---- Main sensor ----
  const sm = byId['sensorMain'];
  if (sm) {
    if (sm.ratio >= 1.4) {
      notes.push({ tone: 'good', text: `The main sensor is exceptionally large for this price point — well beyond what £${price} typically buys, which usually means better low-light shots and more natural background blur.` });
    } else if (sm.ratio >= 1.05) {
      notes.push({ tone: 'good', text: `The main sensor is a bit bigger than the going rate at this price — a genuine, if modest, point in its favour.` });
    } else if (sm.ratio < 0.6) {
      notes.push({ tone: 'bad', text: `The main camera sensor is tiny for this price — meaningfully smaller than what competitors offer at £${price}, which will show up most in low light and indoor shots.` });
    } else if (sm.ratio < 0.85) {
      notes.push({ tone: 'bad', text: `The main sensor is undersized for what £${price} should buy — not catastrophic, but a real step down from the competition.` });
    }
  }

  // ---- Ultrawide ----
  const uw = byId['hasUltrawide'];
  if (uw) {
    if (uw.raw === null && baseline.hasUW) {
      notes.push({ tone: 'bad', text: `There's no ultrawide lens at all, despite this being a price point where one is genuinely expected — that's a missing feature, not just a smaller one.` });
    } else if (uw.raw && uw.value >= 0.95) {
      notes.push({ tone: 'good', text: `The ultrawide lens punches above its weight for this price, rather than being the usual afterthought low-res unit.` });
    }
  }

  // ---- Telephoto ----
  const tele = byId['hasTelephoto'];
  if (tele) {
    if (tele.raw === null && baseline.hasTele) {
      notes.push({ tone: 'bad', text: `No telephoto lens at all, even though a dedicated zoom lens is standard at this price now — that's a real gap versus the competition, not a minor omission.` });
    } else if (tele.raw && !baseline.hasTele) {
      notes.push({ tone: 'good', text: `A telephoto lens isn't even expected at this price, so having one at all is a genuine bonus most competitors skip.` });
    } else if (tele.raw && tele.value >= 0.95) {
      notes.push({ tone: 'good', text: `The telephoto lens is well specified for this price, not just a token zoom camera.` });
    }
  }

  // ---- Battery ----
  const bat = byId['battery'];
  if (bat) {
    if (bat.ratio < 0.86) {
      notes.push({ tone: 'bad', text: `A sub-6,000mAh battery in 2026 is a genuine red flag — silicon-carbon tech means there's no longer a good engineering excuse for a small cell, at any price.` });
    } else if (bat.ratio < 1.0) {
      notes.push({ tone: 'bad', text: `The battery is a little under the 7,000mAh standard buyers should expect now — not disastrous, but a real shortfall versus the competition.` });
    } else if (bat.ratio >= 1.1) {
      notes.push({ tone: 'good', text: `The battery comfortably clears the 7,000mAh standard — genuinely strong, multi-day-capable territory.` });
    }
  }

  // ---- Display panel ----
  const panel = byId['panelType'];
  if (panel) {
    if (panel.value <= 0.5 && baseline.oled) {
      notes.push({ tone: 'bad', text: `It's still LCD at a price where OLED is genuinely the expectation now — that means weaker contrast and viewing angles than most competitors at £${price}.` });
    } else if (panel.value >= 0.95 && !baseline.oled) {
      notes.push({ tone: 'good', text: `OLED at this price is a genuine bonus — most competitors at £${price} are still using LCD.` });
    }
  }

  // ---- Refresh rate ----
  const refresh = byId['refreshRate'];
  if (refresh) {
    if (refresh.ratio >= 1.3) {
      notes.push({ tone: 'good', text: `The refresh rate is above what £${price} normally buys — a genuinely above-average screen for the money, even if anything past 120Hz is mostly a spec-sheet number on Android.` });
    } else if (refresh.ratio < 0.85) {
      notes.push({ tone: 'bad', text: `The refresh rate is below what £${price} should buy — scrolling and general feel will be noticeably less smooth than the competition.` });
    }
  }

  // ---- Resolution ----
  const res = byId['resolution'];
  if (res && res.value <= 0.3) {
    notes.push({ tone: 'bad', text: `Sub-1080p resolution is genuinely behind at this price — most competitors offer at least Full HD, and many now ship 1.5K as standard.` });
  }

  // ---- OIS (budget tier only) ----
  const ois = byId['ois'];
  if (ois && ois.value <= 0.3) {
    notes.push({ tone: 'bad', text: `No optical image stabilisation — at this price that's forgivable, but it will show up as blur in low light and handheld video.` });
  }

  // ---- Build quality / frame ----
  const frame = byId['frame'];
  if (frame) {
    const metalExpected = baseline.tier.id === 'flagship-killer' || baseline.tier.id === 'flagship' || baseline.tier.id === 'ultra-flagship';
    if (frame.value < 0.9 && metalExpected) {
      notes.push({ tone: 'mixed', text: `A plastic frame is a bit unusual above £350 — it nudges the score down slightly, though it's a minor factor either way. Keep in mind, if you plan to use a phone case, you won't notice the frame material day to day anyway.` });
    } else if (frame.value >= 0.95 && !metalExpected) {
      notes.push({ tone: 'good', text: `A metal frame below £350 is a small but genuine bonus, ahead of most competitors at this price. That said, if you plan to use a case, you likely won't notice the difference either way.` });
    }
  }

  // ---- RAM ----
  const ram = byId['ram'];
  if (ram) {
    const minRam = price < 150 ? 5 : price < 350 ? 8 : 12;
    if (ram.raw < minRam * 0.7) {
      notes.push({ tone: 'bad', text: `${ram.raw}GB of RAM is genuinely tight for this price — likely to show up as apps reloading more often and a phone that ages less gracefully.` });
    } else if (ram.raw >= minRam * 2) {
      notes.push({ tone: 'mixed', text: `${ram.raw}GB of RAM is generous, but it's worth knowing this makes little practical difference day to day beyond the realistic minimum — it's a spec-sheet number more than a felt upgrade.` });
    }
  }

  // ---- Storage ----
  const storage = byId['storage'];
  if (storage) {
    const minStorage = price < 200 ? 128 : 256;
    if (storage.raw < minStorage) {
      notes.push({ tone: 'bad', text: `${storage.raw}GB of storage is below what £${price} should buy — a genuine shortfall, especially with how large apps and photos have gotten.` });
    }
  }

  // ---- Chipset vs camera mismatch (cross-category insight) ----
  if (ant && sm) {
    if (ant.value >= 0.9 && sm.value <= 0.3) {
      notes.push({ tone: 'mixed', text: `The chipset is doing a lot of the work here, but it doesn't fully cover for how small the main sensor is — performance and photo quality are different things, and this phone leans hard on one of them.` });
    } else if (ant.value <= 0.3 && sm.value >= 0.9) {
      notes.push({ tone: 'mixed', text: `A strong sensor on a weak chipset is a backwards trade-off for most people — you'll feel sluggish performance every day, far more often than you'll notice excellent camera hardware.` });
    }
  }

  return notes;
}
