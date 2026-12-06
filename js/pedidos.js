// copia de respaldo del catálogo: se usa solo si Supabase no responde (el catálogo real se edita en /admin)
import RESPALDO from '/js/catalogo-respaldo.js?v=105ce950';
let DATA = RESPALDO;
const WA = '5493434052237';
const KEY = 'donroy-pedido-v1';
// Supabase: pedidos guardados y cuentas de clientes (la tienda funciona igual si no carga)
const SUPA_URL = 'https://egjhfipqzwvizqnodggw.supabase.co';
const SUPA_KEY = 'sb_publishable_1kO0JyJzuksMIU31_v8qag__C4eiRtJ';
const SUPA_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
try {
  const r = await fetch(SUPA_URL + '/rest/v1/rpc/catalogo_publico', {method: 'POST', headers: {apikey: SUPA_KEY, 'Content-Type': 'application/json'}, body: '{}', signal: AbortSignal.timeout(5000)});
  const c = r.ok ? await r.json() : null;
  if (c && c.sections && c.sections.length && c.blocks && c.blocks.length) DATA = c;
} catch (e) {}
const keyOf = (r, bi, ri) => r.k || bi + '.' + ri;
const IMG = x => x.includes('/') ? x : `img/img_${x}.webp`;  // id de foto vieja o URL de Supabase Storage
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ACC_KEY = 'donroy-cuenta';
const CODE_KEY = 'donroy-codigo';
// Condición de DonRoy frente al IVA: 'RI' (Responsable Inscripto) o 'MONO' (Monotributo). Define la letra de la factura.
const EMISOR_IVA = 'RI';
const letraFactura = iva => EMISOR_IVA === 'MONO' ? 'C' : (iva === 'Responsable inscripto' || iva === 'Monotributista' ? 'A' : 'B');
// Funciones que DonRoy todavía no usa: pedir factura o remito, y ver el estado del pedido
const COMPROBANTES = false, ESTADOS = false;
// el cliente puede modificar o cancelar su pedido durante estas horas
const EDIT_H = 6, EDIT_KEY = 'donroy-edicion';
const editOpen = p => Date.now() - new Date(p.created_at).getTime() < EDIT_H * 3600e3;
const fmtHora = d => new Date(d).toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit', hourCycle: 'h23'});
const fmtDia = d => new Date(d).toLocaleDateString('es-AR', {day: '2-digit', month: '2-digit'});
let sb = null, user = null, isAdmin = false;
const newCode = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; crypto.getRandomValues(new Uint8Array(6)).forEach(x => { s += a[x % a.length]; }); return 'DR-' + s; };
let orderCode = ''; try { orderCode = localStorage.getItem(CODE_KEY) || ''; } catch (e) {}
if (!/^DR-[A-Z0-9]{6}$/.test(orderCode)) { orderCode = newCode(); try { localStorage.setItem(CODE_KEY, orderCode); } catch (e) {} }
const $ = s => document.querySelector(s);
const PLUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const MINUS = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>';
const CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const TAGI = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12V4h8l10 10-8 8L3 12zM7.5 8h.01"/></svg>';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DARK_BRANDS = new Set(['Braco','Brogas']);

// item index: id = clave estable del producto (o block.row en la copia de respaldo)
const ITEMS = {};
let ORD = 0;
DATA.blocks.forEach((b, bi) => b.rows.forEach((r, ri) => { ITEMS[keyOf(r, bi, ri)] = {b: bi, o: ORD++, c: r.c, d: r.d, sw: r.sw, t: b.t, s: b.s, st: r.st, p: r.p || 1, bx: r.bx || 0, nw: !!r.nw, stk: r.q ?? null}; }));
const noStock = id => ITEMS[id].st === 'sin_stock' || (ITEMS[id].stk != null && ITEMS[id].stk < ITEMS[id].p);
// venta por múltiplos (ej. mechas: de a 4 u., caja de 12): redondea a un múltiplo del paso, mínimo un paso
const snap = (id, q) => { const p = ITEMS[id].p; return q <= 0 ? 0 : Math.max(p, Math.round(q / p) * p); };
const cajas = (id, q) => { const bx = ITEMS[id].bx; if (!bx || q < bx) return ''; const c = Math.floor(q / bx), r = q % bx; return `${c} caja${c === 1 ? '' : 's'}${r ? ` + ${r} u.` : ''}`; };
// stock de liquidación: no deja pedir más de lo que hay (múltiplo del paso)
const cap = (id, q) => { const {stk, p} = ITEMS[id]; return stk != null && q > stk ? Math.floor(stk / p) * p : q; };
const lastHint = id => { const k = ITEMS[id].stk; return k == null || k > 5 || noStock(id) ? '' : k === 1 ? 'Última unidad' : `Últimas ${k} unidades`; };
const packHint = id => ITEMS[id].p > 1 ? `Se vende de a ${ITEMS[id].p} u.${ITEMS[id].bx ? ` · ${ITEMS[id].bx} u. = 1 caja` : ''}` : '';
const SECNAME = Object.fromEntries(DATA.sections.map(s => [s.k, s]));
// precios: solo llegan con la clave del mes (clave del producto → [neto, iva, final]).
// Se muestran SIN IVA (neto de lista): DonRoy define el IVA al facturar (21% o 10,5% según el producto).
let PRECIOS = {}, LISTA = '';
const CLAVE_KEY = 'donroy-clave';
// horas que dura la clave ingresada en este dispositivo (después la vuelve a pedir)
const CLAVE_H = 4;
const fmtPrecio = n => '$ ' + Number(n).toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
// precio por unidad: en lo que viene en caja (mechas) la lista trae el precio de la caja → se divide por las unidades de la caja
const precio = id => PRECIOS[id] ? Number(PRECIOS[id][0]) / (ITEMS[id].bx || 1) : null;
// se muestra por grupo de venta (de a 4, de a 3): caja ÷ (unidades de la caja ÷ grupo)
const priceTag = id => precio(id) == null ? '' : `<small class="pr">${fmtPrecio(precio(id) * ITEMS[id].p)}${ITEMS[id].p > 1 ? `<span>x ${ITEMS[id].p} u.</span>` : ''}</small>`;
const totalPedido = () => Object.keys(cart).reduce((a, id) => a + (precio(id) || 0) * cart[id], 0);
const sinPrecio = () => Object.keys(cart).filter(id => precio(id) == null).length;

let cart = {};
try { cart = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cart = {}; }
Object.keys(cart).forEach(k => { if (!ITEMS[k] || noStock(k) || !(cart[k] > 0)) delete cart[k]; else cart[k] = cap(k, snap(k, cart[k])); });
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cart)); } catch (e) {} };
// pedido que se está modificando (sobrevive a recargar la página mientras dure el plazo)
let edit = null; try { edit = JSON.parse(localStorage.getItem(EDIT_KEY) || 'null'); } catch (e) { edit = null; }
if (edit && !(edit.id && edit.codigo && Array.isArray(edit.items) && editOpen(edit))) {
  if (edit && edit.prev) { cart = edit.prev; Object.keys(cart).forEach(k => { if (!ITEMS[k] || noStock(k) || !(cart[k] > 0)) delete cart[k]; }); save(); }
  edit = null; try { localStorage.removeItem(EDIT_KEY); } catch (e) {}
}

function stepper(id, q, small) {
  if (noStock(id)) return `<span class="nost">Sin stock</span>`;
  const p = ITEMS[id].p, cx = cajas(id, q);
  if (!q) return `<button class="add" type="button" data-act="inc" data-id="${id}" aria-label="Agregar ${p > 1 ? p + ' de ' : ''}${esc(ITEMS[id].c)}">${PLUS}</button>`;
  return `<span class="step"><button type="button" data-act="dec" data-id="${id}" aria-label="Restar ${p} de ${esc(ITEMS[id].c)}">${MINUS}</button>` +
    `<input id="q-${small ? 'c' : 'p'}-${id.replace('.', '-')}" type="number" inputmode="numeric" min="0" max="9999" step="${p}" value="${q}" data-id="${id}" aria-label="Cantidad de ${esc(ITEMS[id].c)}">` +
    `<button type="button" data-act="inc" data-id="${id}" aria-label="Sumar ${p} de ${esc(ITEMS[id].c)}">${PLUS}</button></span>` +
    (cx ? `<small class="cx">= ${cx}</small>` : '');
}

// render catalog
function setOpen(k, open) {
  const btn = document.querySelector(`[data-tog="${k}"]`), body = document.getElementById('b-' + k);
  if (!btn || !body) return;
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  body.hidden = !open;
}
function updateSecCounts() {
  const per = {};
  Object.keys(cart).forEach(id => { const s = ITEMS[id].s; per[s] = (per[s] || 0) + 1; });
  DATA.sections.forEach(s => { const el = document.getElementById('sc-' + s.k); if (!el) return; const n = per[s.k] || 0; el.textContent = n ? `${n} en tu pedido` : ''; el.classList.toggle('on', n > 0); });
}
function renderCatalog() {
  const bySec = {};
  DATA.blocks.forEach((b, bi) => (bySec[b.s] = bySec[b.s] || []).push(bi));
  let html = '', rail = '';
  DATA.sections.forEach(s => {
    const list = bySec[s.k] || [];
    const n = list.reduce((a, bi) => a + DATA.blocks[bi].rows.length, 0);
    rail += `<button class="chip${s.k === 'liquidacion' ? ' liq' : ''}" type="button" data-go="${s.k}">${esc(s.short)}</button>`;
    const open = false;   // todas las secciones arrancan cerradas
    html += `<section class="sec${s.k === 'liquidacion' ? ' liq' : ''}" id="s-${s.k}" data-sec="${s.k}"><h2 class="sech"><button type="button" data-tog="${s.k}" aria-expanded="${open}" aria-controls="b-${s.k}"><span class="nm full">${esc(s.name.replace(/\s*\(.*\)\s*$/, ''))}</span><span class="nm short">${esc(s.short)}</span><small>${n} artículos</small><span class="selc" id="sc-${s.k}"></span><span class="chev" aria-hidden="true">${CHEV}</span></button></h2><div class="secb" id="b-${s.k}"${open ? '' : ' hidden'}>`;
    list.forEach(bi => {
      const b = DATA.blocks[bi];
      const brands = b.br.map(([alt, im]) => `<span class="brand${DARK_BRANDS.has(alt) ? ' dk' : ''}"><img src="${IMG(im)}" alt="${esc(alt)}" loading="lazy"></span>`).join('');
      const img = b.img ? `<button type="button" class="ph" data-zoom="${bi}" aria-label="Ver imagen de ${esc(b.t)} en grande"><img src="${IMG(b.img)}" alt="${esc(b.t)}" loading="lazy"><span class="zm" aria-hidden="true">${ZOOMI}</span></button>` : '';
      html += `<article class="card${b.img ? ' hasimg' : ''}${b.liq ? ' liq' : ''}" data-b="${bi}">${img}<div class="body"><div class="ct"><h3>${esc(b.t)}</h3>${b.nw ? '<span class="tag nw">Nuevo !</span>' : ''}${b.liq ? `<span class="tag">${TAGI}Hasta agotar stock</span>` : ''}${brands}</div><div class="thd"><span>Código</span><span>Detalle</span><span>Cantidad</span></div><div class="rows">` +
        b.rows.map((r, ri) => {
          const id = keyOf(r, bi, ri);
          const ph = packHint(id), lh = lastHint(id);
          return `<div class="row${r.nw ? ' nwrow' : ''}" data-id="${id}"><span class="code">${esc(r.c)}</span><span class="det">${r.sw ? `<span class="sw" style="background:${/^#[0-9a-f]{3,8}$|^[a-z]{3,20}$/i.test(r.sw) ? r.sw : 'transparent'}"></span>` : ''}${ph || lh || r.nw || precio(id) != null ? `<span>${r.nw ? '<span class="nwr">Nuevo</span>' : ''}${esc(r.d)}${ph ? `<small class="pk">${ph}</small>` : ''}${lh ? `<small class="lst">${lh}</small>` : ''}${priceTag(id)}</span>` : esc(r.d)}</span><span class="ctl">${stepper(id, cart[id] || 0)}</span></div>`;
        }).join('') + `</div></div></article>`;
    });
    html += `</div></section>`;
  });
  $('#cat').innerHTML = html;
  const total = Object.keys(ITEMS).length;
  $('#count').textContent = `${total} artículos en ${DATA.sections.length} secciones. Elegí cantidades y enviá tu pedido por WhatsApp.`;
  Object.keys(cart).forEach(markRow);
}

function markRow(id) {
  const row = document.querySelector(`.row[data-id="${id}"]`);
  if (!row) return;
  row.classList.toggle('inc', (cart[id] || 0) > 0);
  row.querySelector('.ctl').innerHTML = stepper(id, cart[id] || 0);
}

function setQty(id, q, focusSel) {
  const asked = Math.max(0, Math.min(9999, Math.floor(Number(q) || 0)));
  const sn = snap(id, asked);
  q = cap(id, sn);
  if (q && noStock(id)) return;
  if (q < sn) toast(`Quedan solo ${ITEMS[id].stk} u.: quedó en ${q}`);
  else if (q !== asked && q) toast(`Se vende de a ${ITEMS[id].p} u.: quedó en ${q}`);
  if (q) cart[id] = q; else delete cart[id];
  save(); markRow(id); renderCart();
  if (focusSel) { const el = document.querySelector(focusSel); if (el) el.focus(); }
}

const ZOOMI = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5M11 8v6M8 11h6"/></svg>';
// order panel
function units() { return Object.values(cart).reduce((a, b) => a + b, 0); }
function orderedIds() {
  return Object.keys(cart).sort((a, b) => ITEMS[a].o - ITEMS[b].o);
}
function itemLine(id) {
  const it = ITEMS[id], cx = cajas(id, cart[id]);
  return `• ${cart[id]} × ${it.c} · ${it.d}${it.p > 1 ? ` (${cart[id]} u.${cx ? ' = ' + cx : ''})` : ''}${precio(id) != null ? ` — ${fmtPrecio(precio(id) * cart[id])}` : ''}`;
}
function listText(ids) {
  let m = '', lastSec = '';
  ids.forEach(id => {
    const it = ITEMS[id];
    if (it.s !== lastSec) { m += `\n*${SECNAME[it.s].short.toUpperCase()}*\n`; lastSec = it.s; }
    m += itemLine(id) + '\n';
  });
  m += `\nTotal: ${ids.length} artículo${ids.length === 1 ? '' : 's'} · ${units()} unidad${units() === 1 ? '' : 'es'}\n`;
  if (ids.length && Object.keys(PRECIOS).length) m += `Total estimado: ${fmtPrecio(totalPedido())} (lista ${LISTA})\n`;
  return m;
}
function clientText() {
  const name = $('#nombre').value.trim(), loc = $('#loc').value.trim(), nota = $('#nota').value.trim(), mail = $('#email').value.trim();
  let m = '';
  if (name) m += `Nombre / comercio: ${name}\n`;
  if (loc) m += `Localidad: ${loc}\n`;
  if (mail) m += `Correo: ${mail}\n`;
  if (nota) m += `Nota: ${nota}\n`;
  return m;
}
// qué cambió respecto del pedido original, comparando por código
function editDiff() {
  const now = {}, before = {}, add = [], rem = [], chg = [];
  orderedIds().forEach(id => { now[ITEMS[id].c] = {q: cart[id], d: ITEMS[id].d}; });
  edit.items.forEach(i => { before[i.c] = {q: Number(i.q) || 0, d: i.d}; });
  Object.keys(now).forEach(c => { if (!before[c]) add.push(`• ${now[c].q} × ${c} · ${now[c].d}`); else if (before[c].q !== now[c].q) chg.push(`• ${c} · ${now[c].d}: de ${before[c].q} a ${now[c].q}`); });
  Object.keys(before).forEach(c => { if (!now[c]) rem.push(`• ${c} · ${before[c].d}`); });
  return {add, rem, chg};
}
function message() {
  const ids = orderedIds();
  if (edit) {
    const {add, rem, chg} = editDiff();
    let m = `Hola Don Roy, quiero *MODIFICAR* mi pedido ${edit.codigo} (enviado el ${fmtDia(edit.created_at)} a las ${fmtHora(edit.created_at)}):\n`;
    if (add.length) m += `\n➕ *Agregué*\n${add.join('\n')}\n`;
    if (rem.length) m += `\n➖ *Saqué*\n${rem.join('\n')}\n`;
    if (chg.length) m += `\n🔁 *Cambié la cantidad*\n${chg.join('\n')}\n`;
    if (!add.length && !rem.length && !chg.length) m += '\n(Sin cambios en los artículos)\n';
    m += `\n*PEDIDO ACTUALIZADO*\n${listText(ids)}${clientText()}`;
    return m + '\nSi el pedido ya estaba preparado, ¿me confirman si se puede hacer el cambio? Gracias.';
  }
  return `Hola Don Roy, quiero hacer este pedido desde el catálogo web (Pedido ${orderCode}):\n${listText(ids)}${clientText()}\n¿Me confirman precio y disponibilidad? Gracias.`;
}
function renderCart() {
  const ids = orderedIds(), u = units();
  updateSecCounts();
  $('#badge').textContent = u;
  $('#tot').textContent = `${ids.length} artículo${ids.length === 1 ? '' : 's'} · ${u} u.`;
  $('#barTxt').textContent = ids.length ? `Ver pedido · ${ids.length} artículo${ids.length === 1 ? '' : 's'} · ${u} u.` : 'Ver pedido';
  $('#items').innerHTML = ids.length ? ids.map(id => {
    const it = ITEMS[id];
    return `<div class="it"><div class="nm"><b>${esc(it.c)}</b>${esc(it.d)}<span class="fam">${esc(SECNAME[it.s].short)} · ${esc(it.t)}${it.p > 1 ? ' · ' + packHint(id) : ''}</span>${precio(id) != null ? `<span class="ltot">${it.p > 1 ? `${cart[id] / it.p} × ${fmtPrecio(precio(id) * it.p)} (x ${it.p} u.)` : `${cart[id]} × ${fmtPrecio(precio(id))}`} = <b>${fmtPrecio(precio(id) * cart[id])}</b></span>` : ''}</div><div>${stepper(id, cart[id], true)}</div></div>`;
  }).join('') : `<div class="empty"><div class="ill">${PLUS}</div><div>Tu pedido está vacío.<br>Tocá + junto a cualquier artículo para sumarlo.</div></div>`;
  const ct = $('#ctot');
  ct.hidden = !ids.length || !Object.keys(PRECIOS).length;
  if (!ct.hidden) { const sp = sinPrecio(); $('#ctotN').textContent = fmtPrecio(totalPedido()); $('#ctotS').textContent = `Lista ${LISTA}${sp ? ` · ${sp} artículo${sp === 1 ? '' : 's'} sin precio` : ''} · Sujeto a confirmación de DonRoy`; }
  const eb = $('#editbar');
  eb.hidden = !edit;
  if (edit) eb.innerHTML = `<b>Estás modificando el pedido ${esc(edit.codigo)}</b><span>Sumá, sacá o cambiá cantidades y enviá los cambios. Podés hacerlo hasta las ${fmtHora(new Date(edit.created_at).getTime() + EDIT_H * 3600e3)}.</span><button type="button" class="lnk" data-editx="1">Descartar cambios</button>`;
  $('#sendTxt').textContent = edit ? 'Enviar cambios por WhatsApp' : 'Enviar pedido por WhatsApp';
  const send = $('#send'), ok = clientOk();
  $('#need').hidden = !ids.length || ok;
  send.classList.toggle('wait', !!ids.length && !ok);
  if (ids.length) { send.href = ok ? `https://wa.me/${WA}?text=${encodeURIComponent(message())}` : '#'; send.setAttribute('aria-disabled', 'false'); }
  else { send.href = '#'; send.setAttribute('aria-disabled', 'true'); }
}

function clientOk() { return !!($('#nombre').value.trim() && $('#loc').value.trim() && EMAIL_RE.test($('#email').value.trim())); }
function markBad() {
  let first = null;
  ['email', 'nombre', 'loc'].forEach(id => {
    const inp = $('#' + id), bad = id === 'email' ? !EMAIL_RE.test(inp.value.trim()) : !inp.value.trim();
    inp.closest('label').classList.toggle('bad', bad); inp.setAttribute('aria-invalid', bad ? 'true' : 'false');
    if (bad && !first) first = inp;
  });
  return first;
}
$('#send').addEventListener('click', e => {
  if (!Object.keys(cart).length) { e.preventDefault(); return; }
  const first = markBad();
  if (first) { e.preventDefault(); toast(first.id === 'email' ? 'Revisá tu correo electrónico' : 'Completá nombre y localidad para enviar'); first.scrollIntoView({block: 'center', behavior: 'smooth'}); first.focus({preventScroll: true}); return; }
  if (edit) submitEdit(); else submitOrder();
});
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('show'), 1800); }

// events
document.addEventListener('click', e => {
  const zb = e.target.closest('[data-zoom]');
  if (zb) { openZoom(Number(zb.dataset.zoom), zb); return; }
  const btn = e.target.closest('[data-act]');
  if (btn) {
    const id = btn.dataset.id, q = cart[id] || 0;
    const inCart = !!btn.closest('.items');
    const next = btn.dataset.act === 'inc' ? q + ITEMS[id].p : q - ITEMS[id].p;
    const sel = next > 0 ? `${inCart ? '.items' : '.rows'} [data-act="${btn.dataset.act}"][data-id="${id}"]` : (inCart ? null : `.rows [data-act="inc"][data-id="${id}"]`);
    setQty(id, next, sel);
    if (q === 0 && next > 0) toast(ITEMS[id].p > 1 ? `Agregado: ${ITEMS[id].c} (${next} u.)` : `Agregado: ${ITEMS[id].c}`);
    return;
  }
  const tg = e.target.closest('[data-tog]');
  if (tg) {
    const opening = tg.getAttribute('aria-expanded') !== 'true';
    setOpen(tg.dataset.tog, opening);
    if (!opening) { const sec = document.getElementById('s-' + tg.dataset.tog); if (sec.getBoundingClientRect().top < 70) sec.scrollIntoView({block: 'start'}); }
    return;
  }
  const go = e.target.closest('[data-go]');
  if (go) { setOpen(go.dataset.go, true); const el = document.getElementById('s-' + go.dataset.go); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }
});
document.addEventListener('change', e => { if (e.target.matches('.step input')) setQty(e.target.dataset.id, e.target.value); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.step input')) { e.preventDefault(); e.target.blur(); } });
const CKEY = 'donroy-cliente-v1';
try { const c = JSON.parse(localStorage.getItem(CKEY) || '{}') || {}; if (c.nombre) $('#nombre').value = c.nombre; if (c.loc) $('#loc').value = c.loc; if (c.email) $('#email').value = c.email; } catch (e) {}
['email', 'nombre', 'loc', 'nota'].forEach(id => $('#' + id).addEventListener('input', e => {
  const l = e.target.closest('label'); if (l.classList.contains('bad') && (id === 'email' ? EMAIL_RE.test(e.target.value.trim()) : e.target.value.trim())) { l.classList.remove('bad'); e.target.setAttribute('aria-invalid', 'false'); }
  if (id !== 'nota') { try { localStorage.setItem(CKEY, JSON.stringify({nombre: $('#nombre').value.trim(), loc: $('#loc').value.trim(), email: $('#email').readOnly ? '' : $('#email').value.trim()})); } catch (err) {} }
  renderCart();
}));
renderCart();
$('#form').addEventListener('submit', e => e.preventDefault());

const side = $('#side');
const openCart = () => { side.classList.add('open'); };
const closeCart = () => { side.classList.remove('open'); };
$('#openCart').addEventListener('click', () => { if (matchMedia('(min-width:1080px)').matches) $('#pt').scrollIntoView({behavior: 'smooth'}); else openCart(); });
$('#barBtn').addEventListener('click', openCart);
$('#closeCart').addEventListener('click', closeCart);
side.addEventListener('click', e => { if (e.target === side) closeCart(); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#lb').hidden) { closeZoom(); return; } closeCart(); });

// image zoom
let zoomFrom = null;
function openZoom(bi, from) {
  const b = DATA.blocks[bi], img = $('#lbimg');
  img.style.width = '';
  img.onload = () => { const r = Math.min(2.4, 1060 / img.naturalWidth); img.style.width = Math.round(img.naturalWidth * r) + 'px'; };
  img.src = IMG(b.img); img.alt = b.t;
  $('#lbt').textContent = b.t;
  $('#lbs').textContent = `${SECNAME[b.s].short} · ${b.rows.length} artículo${b.rows.length === 1 ? '' : 's'}${b.br.length ? ' · ' + b.br.map(x => x[0]).join(', ') : ''}`;
  zoomFrom = from; $('#lb').hidden = false; document.body.classList.add('lbopen'); $('#lbx').focus();
}
function closeZoom() { $('#lb').hidden = true; document.body.classList.remove('lbopen'); if (zoomFrom) zoomFrom.focus({preventScroll: true}); zoomFrom = null; }
$('#lbx').addEventListener('click', closeZoom);
$('#lb').addEventListener('click', e => { if (e.target.tagName !== 'IMG' && !e.target.closest('figcaption')) closeZoom(); });

let clearArmed = false;
$('#clear').addEventListener('click', e => {
  if (!Object.keys(cart).length) return;
  if (!clearArmed) { clearArmed = true; e.target.textContent = 'Tocá de nuevo para vaciar'; setTimeout(() => { clearArmed = false; e.target.textContent = 'Vaciar'; }, 2500); return; }
  const ids = Object.keys(cart); cart = {}; save(); ids.forEach(markRow); renderCart(); clearArmed = false; e.target.textContent = 'Vaciar'; toast('Pedido vaciado');
});
$('#copy').addEventListener('click', () => {
  if (!Object.keys(cart).length) { toast('Agregá artículos primero'); return; }
  const txt = message();
  const fallback = () => { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Pedido copiado'); } catch (err) { toast('No se pudo copiar'); } ta.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('Pedido copiado'), fallback); else fallback();
});


// search: shared matching for the catalog filter and the suggestion panel
let searchState = null;
const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ°/.,x -]/g, ' ');
const stem = w => w.length > 4 && w.endsWith('es') ? w.slice(0, -2) : (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
const tokens = q => norm(q).split(/\s+/).filter(Boolean).map(stem);
// precomputed search text per item and per block
const HAY = {};
Object.entries(ITEMS).forEach(([id, it]) => {
  const b = DATA.blocks[it.b];
  HAY[id] = {code: norm(it.c), det: norm(it.d), head: norm(b.t + ' ' + b.br.map(x => x[0]).join(' ') + ' ' + SECNAME[b.s].name + ' ' + SECNAME[b.s].short)};
});
function itemMatches(id, tk) {
  const h = HAY[id], all = h.code + ' ' + h.det + ' ' + h.head;
  return tk.every(t => all.includes(t));
}
function itemScore(id, tk) {
  const h = HAY[id]; let s = 0;
  tk.forEach(t => {
    if (h.code.startsWith(t)) s += 100;
    if (h.det.startsWith(t)) s += 45; else if (h.det.includes(' ' + t)) s += 30;
    if (h.head.startsWith(t)) s += 20; else if (h.head.includes(' ' + t)) s += 10;
  });
  if (DATA.blocks[ITEMS[id].b].liq) s += 3;
  return s;
}
// vocabulary for "¿Quisiste decir…?"
const VOCAB = [...new Set(Object.values(HAY).flatMap(h => (h.head + ' ' + h.det).split(/\s+/)).filter(w => w.length >= 4 && /^[a-zñ]+$/.test(w)))];
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({length: a.length + 1}, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
function didYouMean(q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  let changed = false;
  const fixed = words.map(w => {
    if (w.length < 4 || VOCAB.includes(w) || /\d/.test(w)) return w;
    let best = w, bd = w.length > 6 ? 3 : 2;
    VOCAB.forEach(v => { const dd = lev(w, v); if (dd < bd) { bd = dd; best = v; } });
    if (best !== w) changed = true;
    return best;
  });
  if (!changed) return null;
  const s = fixed.join(' ');
  return Object.keys(ITEMS).some(id => itemMatches(id, tokens(s))) ? s : null;
}

function filterCatalog(raw) {
  $('#qx').hidden = !$('#q').value;
  const tk = tokens(raw);
  let any = false;
  document.querySelectorAll('.card').forEach(card => {
    let vis = 0;
    card.querySelectorAll('.row').forEach(r => {
      const ok = !tk.length || itemMatches(r.dataset.id, tk);
      r.classList.toggle('hide', !ok); if (ok) vis++;
    });
    card.classList.toggle('hide', !vis); if (vis) any = true;
  });
  document.querySelectorAll('.sec').forEach(s => s.classList.toggle('hide', !s.querySelector('.card:not(.hide)')));
  if (tk.length) {
    if (!searchState) { searchState = {}; DATA.sections.forEach(x => { searchState[x.k] = !document.getElementById('b-' + x.k).hidden; }); }
    DATA.sections.forEach(x => setOpen(x.k, true));
  } else if (searchState) { Object.entries(searchState).forEach(([k, o]) => setOpen(k, o)); searchState = null; }
  $('#nores').classList.toggle('hide', any);
}

// suggestion panel
const SG = $('#sugg');
let sgActive = -1;
const hl = (text, tk) => {
  let out = esc(text);
  tk.filter(t => t.length > 1).forEach(t => {
    const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').split('').map(c => c === 'a' ? '[aá]' : c === 'e' ? '[eé]' : c === 'i' ? '[ií]' : c === 'o' ? '[oó]' : c === 'u' ? '[uú]' : c).join('') + ')', 'ig');
    out = out.replace(re, '<mark>$1</mark>');
  });
  return out;
};
const waAsk = (q, found) => `https://wa.me/${WA}?text=${encodeURIComponent(found
  ? `Hola Don Roy, estoy buscando "${q}" en el catálogo web y no encuentro exactamente lo que necesito. ¿Me pueden ayudar?`
  : `Hola Don Roy, estaba buscando "${q}" en el catálogo web y no lo encontré. ¿Lo tienen o tienen algo similar?`)}`;
const WAI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21l1.6-4.8A9 9 0 1 1 8 19.4zM9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-.8.8c-1-.4-1.8-1.2-2.2-2.2l.8-.8-1-2z"/></svg>';

function renderSugg(raw) {
  const q = raw.trim(), tk = tokens(q);
  sgActive = -1;
  if (norm(q).replace(/\s/g, '').length < 2) { closeSugg(); return; }
  const hits = Object.keys(ITEMS).filter(id => itemMatches(id, tk)).sort((a, b) => itemScore(b, tk) - itemScore(a, tk));
  // categories: sections and product families that match
  const secs = DATA.sections.filter(s => tk.every(t => norm(s.name + ' ' + s.short).includes(t)));
  const famSeen = new Set(), fams = [];
  hits.forEach(id => { const bi = ITEMS[id].b; if (!famSeen.has(bi)) { famSeen.add(bi); fams.push(bi); } });
  let html = '';
  if (hits.length) {
    const cats = secs.map(s => `<button type="button" class="sgc${s.k === 'liquidacion' ? ' liq' : ''}" data-sg="sec" data-k="${s.k}">${esc(s.short)}</button>`)
      .concat(fams.slice(0, 6).map(bi => `<button type="button" class="sgc" data-sg="fam" data-b="${bi}">${esc(DATA.blocks[bi].t)} <small>${DATA.blocks[bi].rows.filter((r, ri) => itemMatches(keyOf(r, bi, ri), tk)).length}</small></button>`));
    if (cats.length) html += `<div class="sgh">Categorías</div><div class="sgcats">${cats.join('')}</div>`;
    html += `<div class="sgh">Productos <span>${hits.length} resultado${hits.length === 1 ? '' : 's'}</span></div>`;
    html += hits.slice(0, 7).map(id => {
      const it = ITEMS[id], b = DATA.blocks[it.b], q0 = cart[id] || 0;
      return `<div class="sgi"><button type="button" class="sgp" data-sg="item" data-id="${id}">` +
        `<span class="sgimg">${b.img ? `<img src="${IMG(b.img)}" alt="" loading="lazy">` : ''}</span>` +
        `<span class="sgt"><b>${hl(it.c, tk)}</b> ${hl(it.d, tk)}<small>${esc(SECNAME[it.s].short)} · ${esc(b.t)}</small></span></button>` +
        (noStock(id) ? `<span class="nost">Sin stock</span></div>` : `<button type="button" class="sgadd${q0 ? ' on' : ''}" data-sg="add" data-id="${id}" aria-label="Agregar ${esc(it.c)} al pedido">${q0 ? q0 : PLUS}</button></div>`);
    }).join('');
    if (hits.length > 7) html += `<button type="button" class="sgall" data-sg="all">Ver los ${hits.length} resultados en el catálogo</button>`;
    html += `<a class="sgwa" data-sg="wa" href="${waAsk(q, true)}" target="_blank" rel="noopener noreferrer">${WAI}<span>¿No es lo que buscás? <b>Consultar con WhatsApp de ventas</b></span></a>`;
  } else {
    const dym = didYouMean(q);
    logMissing(q);
    html += `<div class="sgnone"><b>No encontramos “${esc(q)}” en el catálogo.</b>`;
    if (dym) html += `<span>¿Quisiste decir <button type="button" class="sgdym" data-sg="dym" data-q="${esc(dym)}">${esc(dym)}</button>?</span>`;
    html += `<span>Puede que lo tengamos igual: consultalo directamente con ventas.</span></div>`;
    html += `<a class="sgwa big" data-sg="wa" href="${waAsk(q)}" target="_blank" rel="noopener noreferrer">${WAI}<span><b>Consultar con WhatsApp de ventas</b><small>Se envía: “Estaba buscando ${esc(q)}…”</small></span></a>`;
  }
  SG.innerHTML = html;
  SG.hidden = false;
  $('#q').setAttribute('aria-expanded', 'true');
}
function closeSugg() { SG.hidden = true; sgActive = -1; $('#q').setAttribute('aria-expanded', 'false'); }

function flash(el) { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
function goToRow(id) {
  const it = ITEMS[id];
  setOpen(it.s, true);
  const row = document.querySelector(`.row[data-id="${id}"]`);
  if (row) { row.scrollIntoView({behavior: 'smooth', block: 'center'}); flash(row); }
}
function goToBlock(bi) {
  const b = DATA.blocks[bi];
  setOpen(b.s, true);
  const card = document.querySelector(`.card[data-b="${bi}"]`);
  if (card) { card.scrollIntoView({behavior: 'smooth', block: 'start'}); flash(card); }
}

SG.addEventListener('click', e => {
  const el = e.target.closest('[data-sg]');
  if (!el) return;
  const kind = el.dataset.sg;
  if (kind === 'wa') { closeSugg(); return; }
  e.preventDefault();
  if (kind === 'add') {
    const id = el.dataset.id; const q0 = cart[id] || 0;
    setQty(id, q0 + ITEMS[id].p);
    if (!q0) toast(`Agregado: ${ITEMS[id].c}`);
    el.classList.add('on'); el.textContent = cart[id];
    return;
  }
  if (kind === 'all') {
    closeSugg(); $('#q').blur();
    const first = document.querySelector('.card:not(.hide) .row:not(.hide)');
    if (first) { first.scrollIntoView({behavior: 'smooth', block: 'center'}); flash(first); }
    return;
  }
  if (kind === 'dym') { $('#q').value = el.dataset.q; filterCatalog(el.dataset.q); renderSugg(el.dataset.q); $('#q').focus(); return; }
  // jumping into the catalog: clear the filter so the full section shows
  $('#q').value = ''; filterCatalog(''); closeSugg(); $('#q').blur();
  if (kind === 'item') goToRow(el.dataset.id);
  else if (kind === 'fam') goToBlock(Number(el.dataset.b));
  else if (kind === 'sec') { setOpen(el.dataset.k, true); document.getElementById('s-' + el.dataset.k).scrollIntoView({behavior: 'smooth', block: 'start'}); }
});

$('#q').addEventListener('input', e => { filterCatalog(e.target.value); renderSugg(e.target.value); });
$('#q').addEventListener('focus', e => { if (e.target.value.trim()) renderSugg(e.target.value); });
$('#q').addEventListener('keydown', e => {
  if (SG.hidden) return;
  const opts = [...SG.querySelectorAll('[data-sg]:not([data-sg="add"])')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    sgActive = (sgActive + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
    opts.forEach((o, i) => o.classList.toggle('act', i === sgActive));
    opts[sgActive].scrollIntoView({block: 'nearest'});
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (sgActive >= 0) opts[sgActive].click(); else { closeSugg(); e.target.blur(); }
  } else if (e.key === 'Escape') { closeSugg(); }
});
document.addEventListener('click', e => { if (!e.target.closest('.searchwrap')) closeSugg(); });
$('#qx').addEventListener('click', e => { e.preventDefault(); $('#q').value = ''; filterCatalog(''); closeSugg(); $('#q').focus(); });
// logo: back to the start (clears search, closes panels, default sections)
$('#home').addEventListener('click', e => {
  e.preventDefault();
  $('#q').value = ''; filterCatalog(''); closeSugg(); $('#q').blur();
  if (!$('#lb').hidden) closeZoom();
  closeCart();
  DATA.sections.forEach(x => setOpen(x.k, false));
  window.scrollTo({top: 0, behavior: 'smooth'});
});

renderCatalog(); renderCart();

// pantalla de carga + clave del mes: los precios solo llegan con la clave correcta
async function pedirPrecios(clave) {
  try {
    const r = await fetch(SUPA_URL + '/rest/v1/rpc/precios_web', {method: 'POST', headers: {apikey: SUPA_KEY, 'Content-Type': 'application/json'}, body: JSON.stringify({p_clave: clave}), signal: AbortSignal.timeout(10000)});
    if (!r.ok) { const e = await r.json().catch(() => ({})); return /clave/i.test(e.message || '') ? 'bad' : 'net'; }
    const d = await r.json(); if (d.error) return d.error === 'limite' ? 'limit' : 'bad'; PRECIOS = d.p || {}; LISTA = d.lista || ''; return 'ok';
  } catch (e) { return 'net'; }
}
// Luz del fondo de la clave: recorre sola (CSS); con mouse la sigue con arrastre y se atenúa sobre la tarjeta.
function luzLock(sp) {
  if (sp.dataset.luz || matchMedia('(prefers-reduced-motion: reduce)').matches) return; sp.dataset.luz = '1';
  const G = $('#lkGlow'), card = $('#lkCard');
  let x = 0, y = 0, tx = 0, ty = 0, activo = false, raf = 0;
  function paso() {
    x += (tx - x) * .045; y += (ty - y) * .045;          // menor número = más arrastre
    G.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (activo && sp.isConnected) raf = requestAnimationFrame(paso);
  }
  sp.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    tx = e.clientX; ty = e.clientY; sp.classList.toggle('oncard', card.contains(e.target));
    if (!activo) {
      const m = getComputedStyle(G).transform; if (m && m !== 'none') { const d = new DOMMatrix(m); x = d.m41; y = d.m42; }
      activo = true; sp.classList.remove('rest'); sp.classList.add('follow'); cancelAnimationFrame(raf); raf = requestAnimationFrame(paso);
    }
  });
  sp.addEventListener('pointerleave', () => {
    activo = false; sp.classList.add('rest');
    setTimeout(() => { if (!activo) { sp.classList.remove('follow', 'oncard'); G.style.transform = ''; requestAnimationFrame(() => sp.classList.remove('rest')); } }, 900);
  });
}
(async function () {
  const sp = $('#splash'), f = $('#lockf'), inp = $('#lockIn'), btn = f.querySelector('button'), err = $('#lockErr');
  const unlock = () => {
    document.body.classList.remove('locked'); renderCatalog(); renderCart();
    setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 500); }, Math.max(0, 1200 - performance.now()));
  };
  const lock = msg => {
    document.body.classList.add('locked'); sp.classList.add('lock'); sp.setAttribute('aria-hidden', 'false'); f.hidden = false;
    $('#spLogo').src = 'img/logo_dark.png'; luzLock(sp);
    err.textContent = msg || ''; err.hidden = !msg; setTimeout(() => inp.focus(), 60);
  };
  f.addEventListener('submit', async e => {
    e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; }
    btn.disabled = true; btn.textContent = 'Verificando…'; err.hidden = true;
    const st = await pedirPrecios(v);
    btn.disabled = false; btn.textContent = 'Entrar';
    if (st === 'ok') { try { localStorage.setItem(CLAVE_KEY, JSON.stringify({k: v, t: Date.now()})); } catch (er) {} f.hidden = true; unlock(); return; }
    err.textContent = st === 'bad' ? 'Clave incorrecta. Revisala o pedila por WhatsApp.' : st === 'limit' ? 'Demasiados intentos. Esperá unos minutos y probá de nuevo.' : 'No pudimos conectarnos. Probá de nuevo.'; err.hidden = false; inp.select();
  });
  // la clave guardada vale CLAVE_H horas desde que se ingresó
  let saved = '', venc = false;
  try { const c = JSON.parse(localStorage.getItem(CLAVE_KEY) || 'null'); if (c && c.k) { if (Date.now() - c.t < CLAVE_H * 3600e3) saved = c.k; else venc = true; } } catch (e) {}
  if (!saved) { try { localStorage.removeItem(CLAVE_KEY); } catch (e) {} lock(venc ? 'Por seguridad, volvé a ingresar la clave.' : ''); return; }
  const st = await pedirPrecios(saved);
  if (st === 'ok') unlock();
  else lock(st === 'bad' ? 'La clave cambió. Pedile la nueva a DonRoy.' : st === 'limit' ? 'Demasiados intentos. Esperá unos minutos y probá de nuevo.' : 'No pudimos verificar la clave. Revisá tu conexión y probá de nuevo.');
})();

document.getElementById('yr').textContent = new Date().getFullYear();

// ===== Cuenta DonRoy (Supabase): pedidos guardados, cuenta del cliente, factura y remito =====
const PERSON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>';
const XI = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const OKI = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';
const fmtFecha = d => new Date(d).toLocaleDateString('es-AR', {day: '2-digit', month: '2-digit', year: 'numeric'});
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// --- modal helpers ---
let modalFrom = null;
function openModal(id) {
  modalFrom = document.activeElement;
  $('#' + id).hidden = false; document.body.classList.add('mdlopen');
  const f = $('#' + id).querySelector('input:not([readonly]),button.mcl'); if (f) setTimeout(() => f.focus({preventScroll: true}), 30);
}
function closeModal(id) {
  $('#' + id).hidden = true;
  if (!document.querySelector('.mdl:not([hidden])')) document.body.classList.remove('mdlopen');
  if (modalFrom && modalFrom.focus) modalFrom.focus({preventScroll: true});
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]'); if (c) { closeModal(c.dataset.close); return; }
  if (e.target.classList && e.target.classList.contains('mdl')) closeModal(e.target.id);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { const m = [...document.querySelectorAll('.mdl:not([hidden])')].pop(); if (m) closeModal(m.id); } });

// --- Supabase client (loaded on demand: the shop works without it) ---
const FROM_LINK = /[#&?](access_token|code|token_hash)=|[?&]cuenta=1/.test(location.href);
let verifying = false;
function loadSupabase() {
  if (!SUPA_URL || !SUPA_KEY) return;
  const s = document.createElement('script');
  s.src = SUPA_JS; s.async = true;
  s.onload = () => {
    try {
      sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, {
        auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true},
        global: {fetch: (u, o) => fetch(u, Object.assign({}, o, {keepalive: true}))}
      });
    } catch (e) { sb = null; return; }
    $('#accBtn').hidden = false;
    sb.auth.onAuthStateChange((ev, session) => {
      const was = user;
      user = session ? session.user : null;
      if ((was && was.id) !== (user && user.id)) { pedidosCache = null; isAdmin = false; if (user) sb.rpc('es_admin').then(r => { isAdmin = !!r.data; if (!$('#acc').hidden) renderAcc(); }, () => {}); }
      if (user) { try { localStorage.setItem(ACC_KEY, user.email.toLowerCase()); } catch (e) {} }
      applyUser();
      // came back from the email link, or just verified a code without a password yet
      if (user && !was && !verifying && !hasPassword() && (ev === 'SIGNED_IN' || (ev === 'INITIAL_SESSION' && FROM_LINK))) { accView = 'pass'; renderAcc(); openModal('acc'); }
    });
    if (/[?&]cuenta=1/.test(location.search)) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => { renderAcc(); openModal('acc'); }, 400); }
  };
  s.onerror = () => { sb = null; };
  document.body.appendChild(s);
}
const hasPassword = () => !!(user && user.user_metadata && user.user_metadata.tiene_clave);
function applyUser() {
  const b = $('#accBtn'), em = $('#email');
  b.classList.toggle('on', !!user);
  b.setAttribute('aria-label', user ? 'Mi cuenta (sesión iniciada)' : 'Ingresar o crear cuenta');
  b.title = user ? 'Mi cuenta' : 'Ingresar o crear cuenta';
  if (user) { em.value = user.email; em.readOnly = true; $('#emailHint').textContent = 'Tu pedido queda guardado en tu cuenta.'; }
  else { em.readOnly = false; $('#emailHint').textContent = 'Para guardar tu pedido. Después podés crear tu cuenta y ver tus pedidos.'; }
  renderCart();
  if (!$('#acc').hidden) renderAcc();
}

// --- sending an order: save a copy, send the account code, show the confirmation ---
let post = {};
function submitOrder() {
  const email = $('#email').value.trim().toLowerCase(), ids = orderedIds();
  const p = {
    codigo: orderCode, email, nombre: $('#nombre').value.trim(), localidad: $('#loc').value.trim(), nota: $('#nota').value.trim(),
    items: ids.map(id => { const it = ITEMS[id]; return {c: it.c, d: it.d, q: cart[id], s: SECNAME[it.s].short, pr: precio(id)}; }),
    articulos: ids.length, unidades: units()
  };
  let known = ''; try { known = localStorage.getItem(ACC_KEY) || ''; } catch (e) {}
  post = {code: orderCode, email, saved: sb ? 'saving' : 'off', otp: 'none', known: known === email};
  if (sb) {
    sb.rpc('crear_pedido', {p}).then(({error}) => { post.saved = error ? 'error' : 'ok'; renderPost(); }, () => { post.saved = 'error'; renderPost(); });
    if (!user && !post.known) {
      post.otp = 'sending';
      sb.auth.signInWithOtp({email, options: {shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + '?cuenta=1'}})
        .then(({error}) => { post.otp = error ? 'error' : 'ok'; post.otpMsg = error ? error.message : ''; renderPost(); }, e => { post.otp = 'error'; post.otpMsg = String(e && e.message || e); renderPost(); });
    }
  }
  // the WhatsApp link already carries this code: change it only after the link has opened
  setTimeout(() => { orderCode = newCode(); try { localStorage.setItem(CODE_KEY, orderCode); } catch (e) {} renderCart(); }, 800);
  renderPost(); openModal('post');
}
// --- modifying an order within the first hours ---
function markAll(keys) { new Set(keys).forEach(markRow); }
function startEdit(p) {
  const before = Object.keys(cart), prev = edit ? edit.prev : Object.assign({}, cart);
  cart = {}; let miss = 0;
  (p.items || []).forEach(i => { const id = Object.keys(ITEMS).find(k => ITEMS[k].c === i.c); if (id && !noStock(id)) cart[id] = Math.max(1, Number(i.q) || 1); else miss++; });
  edit = {id: p.id, codigo: p.codigo, created_at: p.created_at, items: p.items || [], prev};
  try { localStorage.setItem(EDIT_KEY, JSON.stringify(edit)); } catch (e) {}
  if (!$('#nombre').value.trim() && p.nombre) $('#nombre').value = p.nombre;
  if (!$('#loc').value.trim() && p.localidad) $('#loc').value = p.localidad;
  $('#nota').value = '';
  save(); markAll(before.concat(Object.keys(cart))); renderCart();
  closeModal('acc'); if (matchMedia('(min-width:1080px)').matches) $('#pt').scrollIntoView({behavior: 'smooth'}); else openCart();
  toast(miss ? `Algunos artículos ya no están en el catálogo` : `Modificando el pedido ${p.codigo}`);
}
function endEdit() {
  if (!edit) return;
  const before = Object.keys(cart);
  cart = edit.prev || {}; Object.keys(cart).forEach(k => { if (!ITEMS[k] || noStock(k) || !(cart[k] > 0)) delete cart[k]; });
  edit = null; try { localStorage.removeItem(EDIT_KEY); } catch (e) {}
  $('#nota').value = ''; save(); markAll(before.concat(Object.keys(cart))); renderCart();
}
function submitEdit() {
  const e0 = edit, ids = orderedIds();
  const p = {items: ids.map(id => { const it = ITEMS[id]; return {c: it.c, d: it.d, q: cart[id], s: SECNAME[it.s].short, pr: precio(id)}; }), articulos: ids.length, unidades: units(), nota: $('#nota').value.trim()};
  post = {code: e0.codigo, edit: true, saved: sb && user ? 'saving' : 'off'};
  if (sb && user) sb.rpc('editar_pedido', {p_pedido: e0.id, p}).then(({error}) => { post.saved = error ? 'error' : 'ok'; post.err = error ? error.message : ''; pedidosCache = null; renderPost(); }, () => { post.saved = 'error'; renderPost(); });
  // the WhatsApp link already carries the changes: leave edit mode only after it has opened
  setTimeout(endEdit, 800);
  renderPost(); openModal('post');
}
document.addEventListener('click', e => { if (e.target.closest('[data-editx]')) { endEdit(); toast('Cambios descartados'); } });

function renderPost() {
  const P = post;
  if (P.edit) {
    let h = `<div class="mok">${OKI}</div><h2 id="postT">¡Cambios del pedido ${esc(P.code)} enviados!</h2>
      <p class="msub">Se abrió WhatsApp con los cambios. Revisalo y tocá enviar para que le llegue a ventas.</p>`;
    if (P.saved === 'ok') h += `<p class="mline ok">✓ Actualizamos el pedido en “Mis pedidos”.</p>`;
    else if (P.saved === 'saving') h += `<p class="mline">Actualizando tu pedido…</p>`;
    else if (P.saved === 'error') h += `<p class="mline warn">${/6 horas/.test(P.err || '') ? 'Pasaron más de 6 horas desde el pedido: los cambios llegan por WhatsApp, pero ventas tiene que confirmarlos.' : 'No pudimos actualizar la copia guardada, pero el mensaje por WhatsApp no se ve afectado.'}</p>`;
    $('#postBody').innerHTML = h + `<div class="mfoot"><button type="button" class="ghost" data-close="post">Listo</button></div>`;
    return;
  }
  let h = `<div class="mok">${OKI}</div><h2 id="postT">¡Pedido ${esc(P.code)} enviado!</h2>
    <p class="msub">Se abrió WhatsApp con tu pedido. Revisalo y tocá enviar para que le llegue a ventas.</p>`;
  if (P.saved === 'ok') h += `<p class="mline ok">✓ Guardamos una copia asociada a <b>${esc(P.email)}</b>.</p>`;
  else if (P.saved === 'saving') h += `<p class="mline">Guardando una copia de tu pedido…</p>`;
  else if (P.saved === 'error') h += `<p class="mline warn">No pudimos guardar la copia, pero tu pedido por WhatsApp no se ve afectado.</p>`;
  if (sb && user) {
    h += `<div class="mcard"><b>Tu pedido queda en “Mis pedidos”.</b><span>${COMPROBANTES ? 'Desde ahí podés pedir la factura o el remito.' : `Desde ahí podés modificarlo o cancelarlo durante las primeras ${EDIT_H} horas.`}</span><button type="button" class="mbtn" data-accopen="1">Ver mis pedidos</button></div>`;
  } else if (sb && P.known) {
    h += `<div class="mcard"><b>Ya tenés una cuenta con este correo.</b><span>${COMPROBANTES ? 'Ingresá para ver este pedido y pedir factura o remito.' : 'Ingresá para ver este pedido y modificarlo si lo necesitás.'}</span><button type="button" class="mbtn" data-accopen="1">Ingresar a mi cuenta</button></div>`;
  } else if (sb) {
    h += `<div class="mcard"><b>Creá tu cuenta (opcional)</b><span>${COMPROBANTES ? 'Para ver tus pedidos anteriores y pedir la factura o el remito.' : 'Para ver tus pedidos anteriores y modificarlos.'}</span>`;
    if (P.otp === 'sending') h += `<span class="mline">Enviando un código a ${esc(P.email)}…</span>`;
    else if (P.otp === 'error') h += `<span class="mline warn">No pudimos enviar el código ahora. Podés crear tu cuenta más tarde desde el ícono de cuenta, arriba a la derecha.</span>${P.otpMsg ? `<small class="mdet">Detalle: ${esc(P.otpMsg)}</small>` : ''}`;
    else if (P.otp === 'ok') h += `<span class="mline">Te enviamos un <b>código de 6 dígitos</b> a ${esc(P.email)}. Si ahora no podés, el correo también trae un enlace para crear tu contraseña después.</span>
      <form class="mform" id="postForm"><label>Código del correo<input id="pCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
      <label>Elegí una contraseña<input id="pPass" type="password" autocomplete="new-password" minlength="8" placeholder="Mínimo 8 caracteres"></label>
      <p class="merr" id="pErr" hidden></p><button class="mbtn" type="submit">Crear mi cuenta</button></form>`;
    h += `</div>`;
  }
  h += `<div class="mfoot"><button type="button" class="ghost" id="newOrder">Empezar un pedido nuevo</button><button type="button" class="ghost" data-close="post">Seguir con este pedido</button></div>`;
  $('#postBody').innerHTML = h;
  const f = $('#postForm');
  if (f) f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Creando tu cuenta…';
    const err = await codeAndPassword(P.email, $('#pCode').value, $('#pPass').value);
    if (err) { $('#pErr').textContent = err; $('#pErr').hidden = false; btn.disabled = false; btn.textContent = 'Crear mi cuenta'; return; }
    closeModal('post'); toast('Cuenta creada'); accView = 'main'; renderAcc(); openModal('acc');
  });
}
document.addEventListener('click', e => {
  if (e.target.closest('#newOrder')) {
    const ids = Object.keys(cart); cart = {}; save(); ids.forEach(markRow); $('#nota').value = ''; renderCart(); closeModal('post'); closeCart(); toast('Listo para un pedido nuevo');
  }
  if (e.target.closest('[data-accopen]')) { closeModal('post'); accView = user ? 'main' : 'login'; renderAcc(); openModal('acc'); }
});

// verify the emailed code, then save the password on the account
async function codeAndPassword(email, code, pass) {
  code = String(code).replace(/\D/g, '');
  if (code.length < 6) return 'Escribí el código de 6 dígitos que te llegó por correo.';
  if (String(pass).length < 8) return 'La contraseña tiene que tener al menos 8 caracteres.';
  verifying = true;
  const v = await sb.auth.verifyOtp({email, token: code, type: 'email'});
  if (v.error) { verifying = false; return 'El código no es correcto o ya venció. Pedí uno nuevo.'; }
  const u = await sb.auth.updateUser({password: pass, data: {tiene_clave: true}});
  verifying = false;
  if (u.error) return 'Entraste, pero no pudimos guardar la contraseña: ' + u.error.message;
  user = u.data.user; applyUser();
  return '';
}

// --- account panel ---
let accView = 'login', accEmail = '', pedidosCache = null, factFor = null, lastNotice = null, cancelFor = null;
function renderAcc() {
  const B = $('#accBody');
  if (!sb) { B.innerHTML = `<h2 id="accT">Tu cuenta</h2><p class="msub">La cuenta no está disponible en este momento. Podés seguir haciendo pedidos normalmente.</p>`; return; }
  if (!user) {
    if (!accEmail) accEmail = $('#email').value.trim();
    if (accView === 'code') {
      B.innerHTML = `<h2 id="accT">Revisá tu correo</h2><p class="msub">Te enviamos un código de 6 dígitos a <b>${esc(accEmail)}</b>. Escribilo y elegí tu contraseña.</p>
        <form class="mform" id="codeForm"><label>Código del correo<input id="aCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
        <label>Contraseña nueva<input id="aPass2" type="password" autocomplete="new-password" minlength="8" placeholder="Mínimo 8 caracteres"></label>
        <p class="merr" id="aErr" hidden></p><button class="mbtn" type="submit">Entrar y guardar contraseña</button></form>
        <p class="mlinks"><button type="button" class="lnk" id="aBack">Volver</button><button type="button" class="lnk" id="aResend">Reenviar el código</button></p>`;
    } else {
      B.innerHTML = `<h2 id="accT">Tu cuenta DonRoy</h2><p class="msub">${COMPROBANTES ? 'Mirá tus pedidos anteriores y pedí la factura o el remito.' : 'Mirá tus pedidos anteriores y modificalos.'} <b>No hace falta una cuenta para hacer pedidos.</b></p>
        <form class="mform" id="loginForm"><label>Correo electrónico<input id="aEmail" type="email" autocomplete="email" value="${esc(accEmail)}" placeholder="tu@correo.com"></label>
        <label>Contraseña<input id="aPass" type="password" autocomplete="current-password" placeholder="Tu contraseña"></label>
        <p class="merr" id="aErr" hidden></p><button class="mbtn" type="submit">Ingresar</button>
        <p class="mlinks"><button type="button" class="lnk" id="aForgot">¿Olvidaste tu contraseña?</button></p></form>
        <div class="mcard soft"><b>¿Primera vez o no tenés contraseña?</b><span>Te mandamos un código al correo para entrar y crear tu contraseña. Sirve también si la olvidaste.</span><button type="button" class="mbtn line" id="aSend">Recibir un código por correo</button></div>`;
    }
    bindAccForms(); return;
  }
  let h = `<div class="ahead"><div><h2 id="accT">Mis pedidos</h2><p class="msub">${esc(user.email)}</p></div><button type="button" class="lnk" id="aOut">Cerrar sesión</button></div>`;
  if (isAdmin) h += `<a class="mbtn line" href="/admin/">Ir al panel de administración</a>`;
  if (!hasPassword() || accView === 'pass') h += `<form class="mcard soft" id="passForm"><b>Creá tu contraseña</b><span>Así la próxima vez entrás con tu correo y tu contraseña.</span>
      <label class="mfield">Contraseña<input id="aNew" type="password" autocomplete="new-password" minlength="8" placeholder="Mínimo 8 caracteres"></label><p class="merr" id="aErr" hidden></p><button class="mbtn" type="submit">Guardar contraseña</button></form>`;
  if (lastNotice) h += `<div class="mcard ok"><b>${esc(lastNotice.title)}</b><span>${esc(lastNotice.text || 'Avisale a ventas para que lo preparen:')}</span><a class="mbtn wa" href="${lastNotice.href}" target="_blank" rel="noopener noreferrer">${WAI}Avisar por WhatsApp</a></div>`;
  h += `<div id="plist">${pedidosHTML()}</div>`;
  B.innerHTML = h; bindAccForms();
  if (pedidosCache === null) loadPedidos();
}
function pedidosHTML() {
  if (pedidosCache === null) return '<p class="mline">Cargando tus pedidos…</p>';
  if (pedidosCache === 'error') return '<p class="mline warn">No pudimos cargar tus pedidos. Probá de nuevo en un rato.</p>';
  if (!pedidosCache.length) return '<p class="mline">Todavía no hay pedidos guardados con este correo. Los próximos que hagas van a aparecer acá.</p>';
  return pedidosCache.map(p => {
    const cps = Object.fromEntries((p.comprobantes || []).map(c => [c.tipo, c]));
    const btn = tipo => {
      const c = cps[tipo], name = tipo === 'factura' ? 'factura' : 'remito';
      if (!c) return `<button type="button" class="chipb" data-pide="${tipo}" data-pid="${p.id}">Pedir ${name}</button>`;
      if (c.estado === 'enviado' && c.archivo) return `<button type="button" class="chipb dl" data-dl="${esc(c.archivo)}">Descargar ${name}</button>`;
      return `<span class="chipb wait">${tipo === 'factura' ? `Factura${c.datos && c.datos.letra ? ' ' + esc(c.datos.letra) : ''} solicitada` : 'Remito solicitado'}</span>`;
    };
    const ff = factFor === p.id ? `<form class="mform fact" data-fact="${p.id}">
      <label>Tu condición frente al IVA<select name="iva"><option>Responsable inscripto</option><option>Monotributista</option><option>Exento</option><option>Consumidor final</option></select></label>
      <p class="letra" aria-live="polite">Te corresponde <b>Factura ${letraFactura('Responsable inscripto')}</b></p>
      <label><span class="ldoc">CUIT</span><input name="cuit" inputmode="numeric" maxlength="13" placeholder="20-12345678-9"></label>
      <label><span class="lraz">Razón social</span><input name="razon" maxlength="120" placeholder="Como figura en ARCA"></label>
      <p class="merr" hidden></p><div class="mrow"><button class="mbtn" type="submit">Solicitar factura</button><button type="button" class="lnk" data-factx="1">Cancelar</button></div></form>` : '';
    const canc = p.estado === 'cancelado', emitido = (p.comprobantes || []).some(c => c.estado === 'enviado');
    const EST = {recibido: 'Recibido', preparacion: 'En preparación', listo: 'Listo para entregar', entregado: 'Entregado'};
    const open = !canc && editOpen(p) && !emitido && (p.estado || 'recibido') === 'recibido';
    const editing = edit && edit.id === p.id;
    const acts = canc ? `<button type="button" class="chipb line" data-repeat="${p.id}">Repetir pedido</button>`
      : `${COMPROBANTES ? btn('factura') + btn('remito') : ''}${open ? `<button type="button" class="chipb" data-edit="${p.id}">${editing ? 'Seguir modificando' : 'Modificar pedido'}</button>` : ''}<button type="button" class="chipb line" data-repeat="${p.id}">Repetir pedido</button>${open ? `<button type="button" class="chipb red" data-cancel="${p.id}">Cancelar pedido</button>` : ''}`;
    const lim = canc ? '' : open ? `<p class="plim">Podés modificarlo o cancelarlo hasta las ${fmtHora(new Date(p.created_at).getTime() + EDIT_H * 3600e3)}.</p>`
      : `<p class="plim">Para cambios en este pedido, <a href="https://wa.me/${WA}?text=${encodeURIComponent(`Hola Don Roy, quiero hacer un cambio en mi pedido ${p.codigo}.`)}" target="_blank" rel="noopener noreferrer">escribinos por WhatsApp</a>.</p>`;
    const cbox = !canc && cancelFor === p.id ? `<div class="cbox" role="alertdialog" aria-labelledby="cq${p.id}"><b id="cq${p.id}">¿Seguro que querés cancelar el pedido ${esc(p.codigo)}?</b>
      <span>Se abre WhatsApp para avisarle a ventas que no lo prepare. No se puede deshacer.</span>
      <div class="mrow"><button type="button" class="mbtn redb" data-cancelyes="${p.id}">Sí, cancelar pedido</button><button type="button" class="lnk" data-cancelno="1">No, volver</button></div></div>` : '';
    return `<article class="ped${canc ? ' cancel' : ''}"><div class="pedh"><b>${esc(p.codigo)}</b><span>${fmtFecha(p.created_at)} · ${plural(p.articulos, 'artículo', 'artículos')} · ${p.unidades} u.</span>${canc ? '<em class="ptag">Cancelado</em>' : ESTADOS ? `<em class="ptag st-${esc(p.estado || 'recibido')}">${EST[p.estado] || 'Recibido'}</em>` : p.editado_at ? '<em class="ptag st-editado">Modificado</em>' : ''}</div>
      <details><summary>Ver detalle</summary><ul>${(p.items || []).map(i => `<li><b>${esc(i.q)} ×</b> ${esc(i.c)} · ${esc(i.d)}</li>`).join('')}</ul></details>
      <div class="pacts">${acts}</div>${lim}${ff}${cbox}</article>`;
  }).join('');
}
async function loadPedidos() {
  // always the account's own orders (an administrator can read every order, but this list is personal)
  const r = await sb.from('pedidos').select('id,codigo,created_at,articulos,unidades,items,estado,editado_at,nombre,localidad,comprobantes(tipo,estado,archivo,datos)').eq('email', user.email.toLowerCase()).order('created_at', {ascending: false}).limit(50);
  pedidosCache = r.error ? 'error' : r.data;
  const L = $('#plist'); if (L) L.innerHTML = pedidosHTML();
}
function bindAccForms() {
  const err = m => { const e = $('#aErr'); if (e) { e.textContent = m; e.hidden = !m; } };
  const lf = $('#loginForm');
  if (lf) lf.addEventListener('submit', async e => {
    e.preventDefault(); accEmail = $('#aEmail').value.trim().toLowerCase();
    if (!EMAIL_RE.test(accEmail)) return err('Revisá el correo.');
    if (!$('#aPass').value) return err('Escribí tu contraseña, o pedí un código por correo.');
    const b = lf.querySelector('button'); b.disabled = true; b.textContent = 'Ingresando…';
    const r = await sb.auth.signInWithPassword({email: accEmail, password: $('#aPass').value});
    b.disabled = false; b.textContent = 'Ingresar';
    if (r.error) return err('Correo o contraseña incorrectos. Si no tenés contraseña, pedí un código por correo.');
    accView = 'main'; pedidosCache = null; renderAcc();
  });
  const sendCode = async () => {
    const em = ($('#aEmail') ? $('#aEmail').value : accEmail).trim().toLowerCase();
    if (!EMAIL_RE.test(em)) return err('Escribí tu correo para enviarte el código.');
    accEmail = em;
    const r = await sb.auth.signInWithOtp({email: em, options: {shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + '?cuenta=1'}});
    if (r.error) return err((/seconds/i.test(r.error.message) ? 'Ya te enviamos un código hace instantes. Esperá un minuto y probá de nuevo.' : 'No pudimos enviar el código ahora. Probá de nuevo en un rato.') + ' (Detalle: ' + r.error.message + ')');
    accView = 'code'; renderAcc(); toast('Código enviado');
  };
  if ($('#aSend')) $('#aSend').addEventListener('click', sendCode);
  if ($('#aForgot')) $('#aForgot').addEventListener('click', sendCode);  // el código del correo sirve para elegir una contraseña nueva
  if ($('#aResend')) $('#aResend').addEventListener('click', sendCode);
  if ($('#aBack')) $('#aBack').addEventListener('click', () => { accView = 'login'; renderAcc(); });
  const cf = $('#codeForm');
  if (cf) cf.addEventListener('submit', async e => {
    e.preventDefault(); const b = cf.querySelector('button'); b.disabled = true;
    const m = await codeAndPassword(accEmail, $('#aCode').value, $('#aPass2').value);
    b.disabled = false; if (m) return err(m);
    accView = 'main'; pedidosCache = null; renderAcc(); toast('Contraseña guardada');
  });
  const pf2 = $('#passForm');
  if (pf2) pf2.addEventListener('submit', async e => {
    e.preventDefault(); const v = $('#aNew').value;
    if (v.length < 8) return err('La contraseña tiene que tener al menos 8 caracteres.');
    const r = await sb.auth.updateUser({password: v, data: {tiene_clave: true}});
    if (r.error) return err('No pudimos guardarla: ' + r.error.message);
    user = r.data.user; accView = 'main'; renderAcc(); toast('Contraseña guardada');
  });
  if ($('#aOut')) $('#aOut').addEventListener('click', async () => { await sb.auth.signOut(); pedidosCache = null; lastNotice = null; accView = 'login'; renderAcc(); toast('Sesión cerrada'); });
}
const waComp = (tipo, p, extra) => `https://wa.me/${WA}?text=${encodeURIComponent(`Hola Don Roy, pedí ${tipo === 'factura' ? 'la factura' : 'el remito'} del pedido ${p.codigo} desde mi cuenta web (${user.email}).${extra || ''}`)}`;
async function pedirComprobante(pid, tipo, datos) {
  const p = pedidosCache.find(x => x.id === pid);
  const r = await sb.rpc('solicitar_comprobante', {p_pedido: pid, p_tipo: tipo, p_datos: datos || {}});
  if (r.error) { toast('No pudimos enviar la solicitud'); return false; }
  const extra = datos && datos.cuit ? ` Factura ${datos.letra} · ${datos.iva} · ${datos.cuit.length > 10 ? 'CUIT' : 'DNI'} ${datos.cuit} · ${datos.razon}.` : '';
  lastNotice = {title: `${tipo === 'factura' ? `Factura ${datos && datos.letra ? datos.letra + ' ' : ''}solicitada` : 'Remito solicitado'} · ${p.codigo}`, href: waComp(tipo, p, extra)};
  factFor = null; pedidosCache = null; renderAcc(); return true;
}
document.addEventListener('click', async e => {
  const pide = e.target.closest('[data-pide]');
  if (pide) {
    const pid = Number(pide.dataset.pid);
    if (pide.dataset.pide === 'factura') { factFor = pid; $('#plist').innerHTML = pedidosHTML(); const f = document.querySelector(`[data-fact="${pid}"] input`); if (f) f.focus(); }
    else { pide.disabled = true; pide.textContent = 'Enviando…'; await pedirComprobante(pid, 'remito'); }
    return;
  }
  if (e.target.closest('[data-factx]')) { factFor = null; $('#plist').innerHTML = pedidosHTML(); return; }
  const cn = e.target.closest('[data-cancel]');
  if (cn) { cancelFor = Number(cn.dataset.cancel); factFor = null; $('#plist').innerHTML = pedidosHTML(); const y = document.querySelector('[data-cancelyes]'); if (y) { y.closest('.cbox').scrollIntoView({block: 'nearest', behavior: 'smooth'}); y.focus({preventScroll: true}); } return; }
  if (e.target.closest('[data-cancelno]')) { cancelFor = null; $('#plist').innerHTML = pedidosHTML(); return; }
  const cy = e.target.closest('[data-cancelyes]');
  if (cy) {
    const pid = Number(cy.dataset.cancelyes), p = pedidosCache.find(x => x.id === pid);
    cy.disabled = true; cy.textContent = 'Cancelando…';
    const w = window.open('', '_blank');   // opened during the click so the browser lets WhatsApp open
    const r = await sb.rpc('cancelar_pedido', {p_pedido: pid});
    if (r.error) { if (w) w.close(); toast(/6 horas/.test(r.error.message) ? 'Pasaron más de 6 horas: escribinos por WhatsApp' : /emitido|preparación/.test(r.error.message) ? 'Ya está en preparación o facturado: comunicate con ventas' : 'No pudimos cancelar el pedido'); cancelFor = null; pedidosCache = null; renderAcc(); return; }
    const href = `https://wa.me/${WA}?text=${encodeURIComponent(`Hola Don Roy, quiero *CANCELAR* mi pedido ${p.codigo} (enviado el ${fmtDia(p.created_at)} a las ${fmtHora(p.created_at)}). Por favor no lo preparen. Gracias.`)}`;
    if (w) w.location = href;
    if (edit && edit.id === pid) endEdit();
    lastNotice = {title: `Pedido ${p.codigo} cancelado`, text: w ? 'Si no se abrió WhatsApp, avisale a ventas desde acá:' : 'Avisale a ventas para que no lo preparen:', href};
    cancelFor = null; pedidosCache = null; renderAcc(); toast('Pedido cancelado'); return;
  }
  const dl = e.target.closest('[data-dl]');
  if (dl) {
    const w = window.open('', '_blank');
    const r = await sb.storage.from('comprobantes').createSignedUrl(dl.dataset.dl, 600);
    if (r.error) { if (w) w.close(); toast('No pudimos abrir el archivo'); return; }
    if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
    return;
  }
  const ed = e.target.closest('[data-edit]');
  if (ed) {
    const p = pedidosCache.find(x => x.id === Number(ed.dataset.edit));
    if (!p || !editOpen(p)) { toast('Pasaron más de 6 horas: escribinos por WhatsApp'); pedidosCache = null; renderAcc(); return; }
    if (edit && edit.id === p.id) { closeModal('acc'); if (matchMedia('(min-width:1080px)').matches) $('#pt').scrollIntoView({behavior: 'smooth'}); else openCart(); return; }
    startEdit(p); return;
  }
  const rep = e.target.closest('[data-repeat]');
  if (rep) {
    const p = pedidosCache.find(x => x.id === Number(rep.dataset.repeat)); let n = 0;
    (p.items || []).forEach(i => { const id = Object.keys(ITEMS).find(k => ITEMS[k].c === i.c && !noStock(k)); if (id) { setQty(id, (cart[id] || 0) + Number(i.q || 1)); n++; } });
    closeModal('acc'); if (matchMedia('(min-width:1080px)').matches) $('#pt').scrollIntoView({behavior: 'smooth'}); else openCart(); toast(n ? `Sumamos ${plural(n, 'artículo', 'artículos')} a tu pedido` : 'Esos artículos ya no están en el catálogo');
  }
});
document.addEventListener('change', e => {
  const f = e.target.closest('[data-fact]'); if (!f || e.target.name !== 'iva') return;
  const cf = e.target.value === 'Consumidor final';
  f.querySelector('.letra b').textContent = 'Factura ' + letraFactura(e.target.value);
  f.querySelector('.ldoc').textContent = cf ? 'DNI o CUIT' : 'CUIT';
  f.querySelector('.lraz').textContent = cf ? 'Nombre y apellido' : 'Razón social';
  f.cuit.placeholder = cf ? 'Ej.: 30123456' : '20-12345678-9';
  f.razon.placeholder = cf ? 'Ej.: Juan Pérez' : 'Como figura en ARCA';
});
document.addEventListener('submit', async e => {
  const f = e.target.closest('[data-fact]'); if (!f) return;
  e.preventDefault();
  const cf = f.iva.value === 'Consumidor final';
  const d = {letra: letraFactura(f.iva.value), iva: f.iva.value, cuit: f.cuit.value.replace(/\D/g, ''), razon: f.razon.value.trim()};
  const er = f.querySelector('.merr');
  if (cf ? !(d.cuit.length >= 7 && d.cuit.length <= 11) : d.cuit.length !== 11) { er.textContent = cf ? 'Escribí tu DNI o CUIT, solo números.' : 'El CUIT tiene 11 números.'; er.hidden = false; return; }
  if (!d.razon) { er.textContent = cf ? 'Completá tu nombre y apellido.' : 'Completá la razón social.'; er.hidden = false; return; }
  if (d.cuit.length === 11) d.cuit = d.cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3');
  f.querySelector('button').disabled = true;
  await pedirComprobante(Number(f.dataset.fact), 'factura', d);
});
$('#accBtn').addEventListener('click', () => { if (!user) accView = 'login'; else if (accView !== 'pass') accView = 'main'; renderAcc(); openModal('acc'); });

// searches with no result: what customers ask for that the catalog lacks
const LOGGED = new Set(); let logT;
function logMissing(q) {
  clearTimeout(logT);
  logT = setTimeout(() => {
    const t = q.trim().toLowerCase();
    if (!sb || t.length < 3 || LOGGED.has(t) || $('#q').value.trim().toLowerCase() !== t) return;
    LOGGED.add(t); sb.rpc('registrar_busqueda', {t}).then(() => {}, () => {});
  }, 1500);
}
loadSupabase();
