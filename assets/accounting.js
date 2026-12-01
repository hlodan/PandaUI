/* Passive record accounting. Purchases remain independent from recorded usage. */
const precise = n => Number(n).toLocaleString('cs-CZ', { maximumFractionDigits: 2 });
const accountingMoney = n => precise(n) + ' Kč';
function doseParts(d) { return Array.isArray(d.components) && d.components.length === 2 ? d.components : [d]; }
function partAccounting(p) {
  if (Number.isFinite(p.price) && (p.price > 0 || p.price === 0 && p.priceKnown === true)) return { price: p.price, source: 'snapshot' };
  const matches = S.strains.filter(s => p.strainId ? s.id === p.strainId : sl(s) === p.strain || s.name === p.strain);
  if (matches.length === 1 && Number.isFinite(matches[0].price) && matches[0].price > 0) return { price: matches[0].price, source: 'catalogue' };
  return { price: null, source: 'missing' };
}
function doseAccounting(d) {
  const result = { cost: 0, grams: 0, known: 0, missing: 0, catalogue: 0 };
  for (const p of doseParts(d)) { const a = partAccounting(p); result.grams += p.g; if (a.price == null) result.missing += p.g; else { result.known += p.g; result.cost += p.g * a.price; if (a.source === 'catalogue') result.catalogue += p.g; } }
  return result;
}
function trackedCost(d) { return doseAccounting(d).cost; }
function accountingSummary(rows) {
  const sum = { cost: 0, grams: 0, known: 0, missing: 0, catalogue: 0 };
  for (const d of rows) { const a = doseAccounting(d); for (const k of Object.keys(sum)) sum[k] += a[k]; }
  return sum;
}
function accountingNote(rows) {
  const a = accountingSummary(rows);
  return (a.missing > .000001 ? 'Částečná částka: chybí cena u ' + precise(a.missing) + ' g. ' : 'Cena je známá pro všechny zobrazené gramy. ') + (a.catalogue > 0 ? precise(a.catalogue) + ' g používá současnou cenu druhu jako odhad; původní cena u nich není uložená. ' : '') + 'Nákupy jsou samostatné výdaje a do této částky se nepřičítají.';
}
function accountingPeriod() {
  const now = new Date(), today = todayK(), from = new Date(now); from.setDate(from.getDate() - dr + 1); const key = iso(from).slice(0, 10);
  const all = S.doses.filter(d => Number.isFinite(d.g) && d.g > 0 && new Date(d.time) <= now).sort((a,b) => a.time.localeCompare(b.time));
  const first = all.length ? all[0].time.slice(0,10) : today, start = first > key ? first : key;
  const days = Math.max(1, Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 864e5) + 1);
  return { rows: all.filter(d => d.time.slice(0,10) >= key), days, from: start, until: today };
}
let automaticForecast = null;
forecastDefaults = function () {
  const period = accountingPeriod(), a = accountingSummary(period.rows);
  automaticForecast = { g: a.grams / period.days, p: a.grams && a.missing < .000001 ? a.cost / a.grams : null };
  if (!forecastManual) {
    $('forecastGrams').value = a.grams ? +automaticForecast.g.toFixed(4) : '';
    $('forecastPrice').value = automaticForecast.p == null ? '' : +automaticForecast.p.toFixed(4);
  }
  $('forecastBasis').textContent = forecastManual ? 'Vlastní scénář: obě hodnoty jsou zadané ručně. Měsíc = 30 dní, rok = 365 dní.' :
    'Základ: ' + period.days + ' kalendářních dní (' + period.from + ' až ' + period.until + '), včetně dní bez záznamu. Cena = součet nákladů ÷ gramy; dražší malý záznam nemá stejnou váhu jako velký levnější. ' + (a.missing > .000001 ? 'Automatický odhad nelze dopočítat: u ' + precise(a.missing) + ' g chybí cena. Oprav historii nebo zadej vlastní scénář.' : 'Počítá se z přesných hodnot bez předběžného zaokrouhlení.');
  renderPriceAudit(period.rows); renderForecast();
};
renderForecast = function () {
  $('forecastChartExplanation').textContent='Kumulované náklady v Kč · příštích 30 dní. Osa X: počet dní od dneška, osa Y: celková částka.';
  const gi = $('forecastGrams'), pi = $('forecastPrice');
  const g = !forecastManual && automaticForecast ? automaticForecast.g : gi.valueAsNumber;
  const p = !forecastManual && automaticForecast ? automaticForecast.p : pi.valueAsNumber;
  const h = $('forecastHero'), fin = $('dFin'), chart = $('forecastChart'); h.textContent = ''; fin.textContent = ''; chart.innerHTML = '';
  if (gi.value === '' || pi.value === '' || !Number.isFinite(g) || !Number.isFinite(p) || g < 0 || p < 0) {
    h.append(el('small', null, 'Výhled nákladů'), el('b', null, 'Doplň chybějící cenu'), el('p', null, 'Neznámá cena není nula. Zkontroluj níže rozpis druhů nebo vyplň vlastní cenu za gram.')); return;
  }
  const v = costForecast(g, p), money = n => Math.round(n).toLocaleString('cs-CZ') + ' Kč';
  h.append(el('small', null, forecastManual ? 'Vlastní scénář na 30 dní' : 'Odhad na příštích 30 dní'), el('b', null, '≈ ' + money(v.monthly)), el('p', null, precise(g) + ' g/den × ' + precise(p) + ' Kč/g · ' + precise(v.grams) + ' g za 30 dní'));
  for (const [label, amount] of [['1 den', v.daily], ['7 dní', v.daily * 7], ['365 dní · přepočet stejného tempa', v.yearly]]) {
    const row = el('div', 'cell'); row.style.cursor = 'default'; row.append(el('span', null, label), el('span', 'r', '≈ ' + money(amount))); fin.appendChild(row);
  }
  fin.appendChild(el('p', 'widget-note', 'Jde o přepočet zvoleného období při stejné spotřebě a ceně. Roční částka není skutečně utracená částka.'));
  const max = Math.max(1, v.monthly), x = d => 55 + d / 30 * 270, y = n => 140 - n / max * 115; let svg = '';
  for (let i = 0; i <= 4; i++) { const value = max * i / 4, yy = y(value); svg += '<line class="gl" x1="55" x2="325" y1="' + yy + '" y2="' + yy + '"/><text x="50" y="' + (yy+3) + '" text-anchor="end">' + Math.round(value).toLocaleString('cs-CZ') + '</text>'; }
  svg += '<path d="M55 140 L325 ' + y(v.monthly) + ' L325 140 Z" fill="var(--acc2)"/><path d="M55 140 L325 ' + y(v.monthly) + '" fill="none" stroke="var(--acc)" stroke-width="3"/>';
  for (const d of [0,7,14,21,30]) svg += '<text x="' + x(d) + '" y="160" text-anchor="middle">' + d + '. den</text>';
  chart.innerHTML = svg;
};
function priceGroupKey(p) { return p.strainId ? 'id:' + p.strainId : 'name:' + p.strain; }
function renderPriceAudit(rows) {
  const box = $('priceAudit'); box.textContent = ''; const a = accountingSummary(rows), groups = new Map();
  box.append(el('h3', null, 'Odkud se bere cena'), el('p', 'widget-note', precise(a.known) + ' z ' + precise(a.grams) + ' g má známou cenu. ' + (a.known ? 'Vážený průměr oceněné části: ' + accountingMoney(a.cost / a.known) + '/g.' : 'Zatím není z čeho cenu spočítat.')));
  for (const d of rows) for (const p of doseParts(d)) {
    const key = priceGroupKey(p), v = groups.get(key) || { name: p.strain || 'Bez druhu', grams: 0, known: 0, cost: 0, fallback: 0, prices: new Set() }, q = partAccounting(p);
    v.grams += p.g; if (q.price != null) { v.known += p.g; v.cost += p.g * q.price; v.prices.add(q.price); if (q.source === 'catalogue') v.fallback += p.g; } groups.set(key, v);
  }
  for (const v of [...groups.values()].sort((a,b) => b.grams - a.grams)) {
    const row = el('div', 'price-source'); row.append(el('strong', null, v.name), el('span', null, precise(v.grams) + ' g · ' + (v.known ? accountingMoney(v.cost / v.known) + '/g · ' + accountingMoney(v.cost) : 'Cena chybí')));
    row.appendChild(el('small', null, (v.grams - v.known > .000001 ? 'Chybí cena u ' + precise(v.grams - v.known) + ' g. ' : '') + (v.fallback ? precise(v.fallback) + ' g oceněno současnou cenou druhu. ' : '') + (v.prices.size > 1 ? 'Historie obsahuje více cen; uveden je vážený průměr.' : v.known && !v.fallback ? 'Cena uložená v historii.' : ''))); box.appendChild(row);
  }
  const edit = el('button', 'inline-link', 'Opravit cenu v historii'); edit.onclick = openPriceCorrection; box.append(edit, el('p', 'widget-note', 'Změna ceny v Nastavení se týká nových zápisů. Starší uložené ceny se samy nepřepisují.'));
  if (S.priceCorrectionUndo) { const undo = el('button', 'inline-link', 'Vrátit poslední opravu cen'); undo.onclick = undoPriceCorrection; box.appendChild(undo); }
}
function openPriceCorrection() {
  openWidgetSheet('Oprava historické ceny', 'Vyber druh a období. Nejdřív uvidíš dopad změny.', body => {
    const form = el('div', 'price-correction-form'), types = new Map();
    for (const d of S.doses) for (const p of doseParts(d)) types.set(priceGroupKey(p), p.strain || 'Bez druhu');
    if (!types.size) { body.appendChild(el('p', 'widget-note', 'Historie je zatím prázdná.')); return; }
    const field = (label, input) => { const l = el('label'); l.append(el('span', null, label), input); form.appendChild(l); return input; };
    const type = field('Druh v historii', el('select')); for (const [id, name] of types) { const o = el('option', null, name); o.value = id; type.appendChild(o); } type.value = types.keys().next().value;
    const dates = S.doses.map(d => d.time.slice(0,10)).sort();
    const from = field('Od', el('input')); from.type = 'date'; from.value = dates[0];
    const to = field('Do včetně', el('input')); to.type = 'date'; to.value = todayK();
    const price = field('Skutečná cena za gram (Kč)', el('input')); price.type = 'number'; price.min = '0'; price.step = '0.01'; price.setAttribute('inputmode', 'decimal'); price.placeholder = 'např. 3,38';
    const applyFuture = field('Použít tuto cenu i u druhu pro nové záznamy', el('input')); applyFuture.type = 'checkbox'; applyFuture.checked = false;
    const report = el('p', 'price-correction-preview', 'Zatím nebylo nic změněno.'), review = el('button', 'inline-link', 'Zkontrolovat dopad'), apply = el('button', 'primary-action', 'Potvrdit opravu'); apply.hidden = true; let plan = null;
    const invalidate = () => { plan = null; apply.hidden = true; report.textContent = 'Zkontroluj dopad před uložením.'; }; for (const n of [type,from,to,price,applyFuture]) { n.oninput = invalidate; n.onchange = invalidate; }
    review.onclick = () => {
      const p = Number(price.value.replace(',', '.'));
      if (!price.value.trim() || !Number.isFinite(p) || p < 0 || !validDateOnly(from.value) || !validDateOnly(to.value) || from.value > to.value || to.value > todayK()) { invalidate(); report.textContent = 'Zadej platnou nezápornou cenu a minulé období do dneška.'; return; }
      const rows = S.doses.filter(d => d.time.slice(0,10) >= from.value && d.time.slice(0,10) <= to.value && doseParts(d).some(c => priceGroupKey(c) === type.value));
      const grams = rows.reduce((a,d) => a + doseParts(d).filter(c => priceGroupKey(c) === type.value).reduce((b,c) => b+c.g,0),0);
      plan = { ids: rows.map(d => d.id), key: type.value, price: p, future: applyFuture.checked };
      report.textContent = rows.length + ' záznamů · ' + precise(grams) + ' g. Cena vybraného druhu bude ' + accountingMoney(p) + '/g, jeho náklady ' + accountingMoney(grams*p) + '. Ostatní druhy zůstanou beze změny.'; apply.hidden = !rows.length;
    };
    apply.onclick = () => { if (!plan) return; apply.disabled = true; applyPriceCorrection(plan); closeSh(); toast('Cena v historii opravena. Změnu lze vrátit v rozpisu cen.'); };
    form.append(report, review, apply); body.appendChild(form);
  });
}
function applyPriceCorrection(plan) {
  if (!plan || !Array.isArray(plan.ids) || !Number.isFinite(plan.price) || plan.price < 0 || typeof plan.key !== 'string') return false;
  const undo = { doses: [], strains: [] };
  for (const d of S.doses.filter(d => plan.ids.includes(d.id))) {
    undo.doses.push({ id: d.id, price: d.price, priceKnown: d.priceKnown, components: d.components ? JSON.parse(JSON.stringify(d.components)) : null });
    for (const p of doseParts(d)) if (priceGroupKey(p) === plan.key) { p.price = plan.price; p.priceKnown = true; }
    if (d.components) syncMixture(d);
    undo.doses[undo.doses.length-1].after = priceFingerprint(d);
  }
  if (plan.future && plan.key.startsWith('id:')) { const s = S.strains.find(s => s.id === plan.key.slice(3)); if (s) { undo.strains.push({ id:s.id, price:s.price, after:plan.price }); s.price = plan.price; } }
  S.priceCorrectionUndo = undo; save(); renderLog(); renderStrains(); chart(); dataPage();
}
function undoPriceCorrection() {
  const undo = S.priceCorrectionUndo; if (!undo || !Array.isArray(undo.doses)) return; let skipped=0;
  for (const saved of undo.doses) { const d = S.doses.find(d => d.id === saved.id); if (!d || saved.after !== priceFingerprint(d)) { skipped++; continue; } d.price = saved.price; if (saved.priceKnown == null) delete d.priceKnown; else d.priceKnown = saved.priceKnown; if (saved.components) d.components = saved.components; else delete d.components; }
  for (const saved of undo.strains || []) { const s = S.strains.find(s => s.id === saved.id); if (s && s.price === saved.after) s.price = saved.price; else skipped++; }
  delete S.priceCorrectionUndo; save(); renderLog(); renderStrains(); chart(); dataPage(); toast(skipped ? 'Oprava vrácena tam, kde od té doby nebyly další změny.' : 'Poslední oprava cen byla vrácena.');
}
function priceFingerprint(d) { return JSON.stringify(doseParts(d).map(p=>[p.strainId,p.strain,p.g,p.pct,p.price,p.priceKnown])); }
function validComponents(d) {
  if (d.components == null) return true;
  if (!Array.isArray(d.components) || d.components.length !== 2) return false;
  if (!d.components.every(p => p && typeof p.strain === 'string' && (p.strainId == null || typeof p.strainId === 'string') && Number.isFinite(p.g) && p.g > 0 && Number.isFinite(p.pct) && p.pct >= 0 && p.pct <= 100 && Number.isFinite(p.price) && p.price >= 0 && (p.priceKnown == null || typeof p.priceKnown === 'boolean'))) return false;
  return priceGroupKey(d.components[0]) !== priceGroupKey(d.components[1]) && Math.abs(d.components.reduce((s,p) => s+p.g,0)-d.g) < .000001 && Math.abs(d.components.reduce((s,p) => s+p.g*p.pct,0)/d.g-d.pct) < .000001 && Math.abs(d.components.reduce((s,p) => s+p.g*p.price,0)/d.g-d.price) < .000001;
}
function syncMixture(d) { d.g = d.components.reduce((a,p) => a+p.g,0); d.price = d.components.reduce((a,p) => a+p.g*p.price,0)/d.g; d.pct = d.components.reduce((a,p) => a+p.g*p.pct,0)/d.g; d.strainId = null; d.strain = d.components.map(p => p.strain).join(' + '); }
const accountingValidateBackup = validateBackup;
validateBackup = p => accountingValidateBackup(p) && p.doses.every(d => validComponents(d) && (d.priceKnown == null || typeof d.priceKnown === 'boolean'));
const accountingCommitDose=commitDose;
commitDose=function(rec,id){if(rec?.components&&(!id||!validComponents(rec)||new Date(rec.time)>new Date())){toast('Zkontroluj složky historického záznamu.');return false;}return accountingCommitDose(rec,id);};
const accountingOpenDose = openDose;
openDose = function(id, pg) {
  accountingOpenDose(id, pg); const d = S.doses.find(d => d.id === id), parts = d && d.components;
  $('historyMixture').hidden = !d; $('mixtureOn').checked = !!parts; $('g').disabled = false;
  const select = $('mixtureStrain'); select.textContent = ''; for (const s of S.strains) { const o = el('option', null, sl(s)); o.value=s.id; select.appendChild(o); }
  if (d) { for (const [selectId,p] of parts ? [['st',parts[0]],['mixtureStrain',parts[1]]] : [['st',d]]) { const sel = $(selectId); if (![...sel.querySelectorAll('option')].some(o=>o.value===(p.strainId||''))) { const o = el('option',null,p.strain); o.value=p.strainId||''; sel.appendChild(o); } sel.value=p.strainId||''; } }
  if (!parts) select.value = S.strains.find(s=>s.id!==$('st').value)?.id || '';
  $('mixtureFirst').value = parts ? parts[0].g : ''; $('mixtureSecond').value = parts ? parts[1].g : ''; updateMixtureForm();
};
function updateMixtureForm() {
  const active = $('mixtureOn').checked && !$('historyMixture').hidden; $('mixtureFields').hidden = !active; $('g').disabled=active;
  $('g').closest('.sheet-amount').hidden=active; $('calc').hidden=active;
  if (active) { const a=Number($('mixtureFirst').value), b=Number($('mixtureSecond').value); $('mixtureTotal').textContent='Zaznamenaný součet: '+precise(a+b)+' g'; if(a>0&&b>0)$('g').value=+(a+b).toFixed(8); }
}
$('mixtureOn').onchange = updateMixtureForm; $('mixtureFirst').oninput = updateMixtureForm; $('mixtureSecond').oninput = updateMixtureForm;
const accountingSaveDose = $('dSave').onclick;
$('dSave').onclick = () => {
  if (!editD) { accountingSaveDose(); return; } if (doseSaving) return;
  const old = S.doses.find(d => d.id===editD); if(!old)return;
  const g=Number($('g').value), dt=$('dt').value;
  if (!(g>0) || !Number.isFinite(new Date(dt).getTime()) || new Date(dt)>new Date()) { toast('Zkontroluj množství a čas historického záznamu.'); return; }
  const part = (id, grams, index) => { const previous=old.components?.[index] || (!old.components && index===0 ? old : null), s=S.strains.find(s=>s.id===id); if(previous && (previous.strainId||'')===id)return {strainId:previous.strainId||null,strain:previous.strain,g:grams,price:previous.price||0,pct:previous.pct,priceKnown:previous.priceKnown}; return s ? {strainId:s.id,strain:sl(s),g:grams,price:s.price||0,pct:s.pct} : null; };
  const rec={time:dt,g,tags:[...curTags],method:$('me').value.trim(),note:$('no').value.trim()};
  if ($('mixtureOn').checked) {
    const first=part($('st').value, Number($('mixtureFirst').value),0), second=part($('mixtureStrain').value,Number($('mixtureSecond').value),1);
    if(!first||!second||!(first.g>0)||!(second.g>0)||priceGroupKey(first)===priceGroupKey(second)){toast('Vyplň dva odlišné druhy a skutečná množství.');return;}
    rec.components=[first,second]; syncMixture(rec); if(!validComponents(rec))return;
  } else { const p=part($('st').value,g,0); if(!p){toast('Vyber druh záznamu.');return;}Object.assign(rec,{strainId:p.strainId,strain:p.strain,price:p.price,pct:p.pct,priceKnown:p.priceKnown}); }
  doseSaving=true; if(commitDose(rec,editD)){closeSh();toast('Historický záznam uložen.');}else doseSaving=false;
};
function updateAccountingCaptions() {
  const period=accountingPeriod(), rangeText=period.from+' až '+period.until;
  $('dWkExplanation').textContent='Osa Y: gramy (g). Sloupce sčítají všechny pondělky, úterky… v období '+rangeText+'. Nejde o denní průměr.';
  $('dHrExplanation').textContent='Osa Y: gramy (g). Osa X: hodina zápisu (0–23). Součty za '+rangeText+'.';
  $('dPieExplanation').textContent='Podíl ze zaznamenaných gramů · '+rangeText+'. U dvou druhů se každý započítá zvlášť.';
  $('dLvExplanation').textContent='Osa Y: modelované mg mitragyninu, nikoli gramy prášku ani naměřená hodnota v krvi. Osa X: −24 až +48 hodin. Číslo 80 tedy znamená 80 mg v modelu. Model neurčuje bezpečný čas dalšího užití.';
  if($('periodAccountingNote'))$('periodAccountingNote').textContent=accountingNote(period.rows);
  const start=new Date(); start.setDate(start.getDate()-range+1); const trendRows=S.doses.filter(d=>d.time.slice(0,10)>=iso(start).slice(0,10)&&new Date(d.time)<=new Date());
  $('chartExplanation').textContent='Osa Y: '+(metric==='kc'?'náklady na záznamy (Kč)':metric==='mg'?'mitragynin podle zapsaného složení (mg)':'zaznamenané množství (g)')+'. Každý sloupec = jeden den, posledních '+range+' dní včetně dneška.'+(metric==='kc'?' '+accountingNote(trendRows):'');
}
const accountingDataPage=dataPage; dataPage=function(){accountingDataPage();updateAccountingCaptions();};
const accountingDrawChart=drawChart; drawChart=function(){accountingDrawChart();updateAccountingCaptions();};
