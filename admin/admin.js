const SUPA_URL = 'https://egjhfipqzwvizqnodggw.supabase.co';
const SUPA_KEY = 'sb_publishable_1kO0JyJzuksMIU31_v8qag__C4eiRtJ';
const SUPA_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/dist/umd/supabase.js';
const ESTADOS = [['recibido', 'Recibido'], ['preparacion', 'En preparación'], ['listo', 'Listo para entregar'], ['entregado', 'Entregado'], ['cancelado', 'Cancelado']];
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const fecha = d => new Date(d).toLocaleString('es-AR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'});
const dia = d => new Date(d).toLocaleDateString('es-AR', {day: '2-digit', month: '2-digit', year: 'numeric'});
let sb, pedidos = [], filtro = 'gestion', upTarget = null, timer = null, desde = null;
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); };

function show(view) {
  ['login', 'reset', 'noacc'].forEach(id => $('#' + id).hidden = view !== id);
  const inPanel = !['login', 'reset', 'noacc'].includes(view);
  $('#tabs').hidden = !inPanel; $('#out').hidden = !inPanel && view !== 'noacc';
  ['pedidos', 'clientes', 'busquedas', 'productos', 'precios', 'clave'].forEach(v => $('#v-' + v).hidden = view !== v);
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === view)));
}

async function boot() {
  sb = window.supabase.createClient(SUPA_URL, SUPA_KEY, {auth: {persistSession: true, autoRefreshToken: true, storageKey: 'donroy-admin'}});
  const {data} = await sb.auth.getSession();
  if (data.session) await enter(data.session.user); else show('login');
}
async function enter(user) {
  $('#who').textContent = user.email;
  const r = await sb.rpc('es_admin');
  if (r.error || !r.data) { $('#noaccMsg').textContent = `La cuenta ${user.email} no tiene permisos de administrador.`; show('noacc'); return; }
  // "NUEVO" = llegó después del ingreso anterior (una visita nueva empieza tras 30 min sin usar el panel)
  const ing = await sb.rpc('admin_ingreso');
  desde = !ing.error && ing.data ? new Date(ing.data) : null;
  $('#desde').textContent = desde ? `Marcamos como NUEVO lo que llegó desde tu último ingreso (${fecha(desde)}).` : 'Primer ingreso: marcamos como NUEVO todos los pedidos recibidos.';
  show('pedidos'); await loadPedidos();
  clearInterval(timer); timer = setInterval(() => { if (!document.hidden && !$('#v-pedidos').hidden) { sb.rpc('admin_ingreso').then(() => {}, () => {}); loadPedidos(true); } }, 60000);
}
$('#login').addEventListener('submit', async e => {
  e.preventDefault(); const b = e.target.querySelector('button'); b.disabled = true;
  const r = await sb.auth.signInWithPassword({email: $('#lEmail').value.trim().toLowerCase(), password: $('#lPass').value});
  b.disabled = false;
  if (r.error) { $('#lErr').textContent = 'Correo o contraseña incorrectos.'; $('#lErr').hidden = false; return; }
  enter(r.data.user);
});
// olvidé mi contraseña: código por correo + contraseña nueva (no crea cuentas nuevas)
const rErr = m => { $('#rErr').textContent = m; $('#rErr').hidden = !m; };
$('#lForgot').onclick = () => { $('#rEmail').value = $('#lEmail').value.trim(); rErr(''); show('reset'); $('#rEmail').focus(); };
$('#rBack').onclick = () => { $('#lErr').hidden = true; show('login'); };
$('#rSend').onclick = async () => {
  const em = $('#rEmail').value.trim().toLowerCase(), b = $('#rSend');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return rErr('Escribí tu correo.');
  b.disabled = true; b.textContent = 'Enviando…';
  const r = await sb.auth.signInWithOtp({email: em, options: {shouldCreateUser: false}});
  b.disabled = false; b.textContent = 'Reenviar código';
  if (r.error) return rErr(/seconds/i.test(r.error.message) ? 'Ya te enviamos un código. Esperá un minuto y probá de nuevo.' : 'No pudimos enviar el código a ese correo. (Detalle: ' + r.error.message + ')');
  rErr(''); ['rCode', 'rPass'].forEach(id => $('#' + id).closest('label').hidden = false); $('#rSave').hidden = false; $('#rCode').focus();
  toast('Código enviado');
};
$('#reset').addEventListener('submit', async e => {
  e.preventDefault();
  const em = $('#rEmail').value.trim().toLowerCase(), code = $('#rCode').value.replace(/\D/g, ''), pass = $('#rPass').value;
  if (code.length < 6) return rErr('Escribí el código de 6 dígitos del correo.');
  if (pass.length < 8) return rErr('La contraseña tiene que tener al menos 8 caracteres.');
  const b = $('#rSave'); b.disabled = true;
  const v = await sb.auth.verifyOtp({email: em, token: code, type: 'email'});
  if (v.error) { b.disabled = false; return rErr('El código no es correcto o ya venció. Pedí uno nuevo.'); }
  const u = await sb.auth.updateUser({password: pass, data: {tiene_clave: true}});
  b.disabled = false;
  if (u.error) return rErr('Entraste, pero no pudimos guardar la contraseña: ' + u.error.message);
  toast('Contraseña guardada'); enter(u.data.user);
});
const logout = async () => { await sb.auth.signOut(); clearInterval(timer); $('#who').textContent = ''; show('login'); };
$('#out').onclick = logout; $('#out2').onclick = logout;

// ---- pedidos ----
async function loadPedidos(quiet) {
  const r = await sb.from('pedidos').select('id,codigo,created_at,email,nombre,localidad,nota,items,articulos,unidades,estado,estado_at,comprobantes(id,tipo,estado,datos,archivo,created_at,enviado_at)').order('created_at', {ascending: false}).limit(500);
  if (r.error) { if (!quiet) toast('No pudimos cargar los pedidos'); return; }
  const prevIds = new Set(pedidos.map(p => p.id)), hadData = pedidos.length > 0;
  pedidos = r.data;
  const nuevos = pedidos.filter(p => !prevIds.has(p.id)).length;
  if (quiet && hadData && nuevos) toast(nuevos === 1 ? 'Llegó un pedido nuevo' : `Llegaron ${nuevos} pedidos nuevos`);
  $('#upd').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-AR', {hour: '2-digit', minute: '2-digit'});
  render();
}
const compPend = p => (p.comprobantes || []).some(c => c.estado === 'pendiente');
function kpis() {
  const hoy = new Date().toDateString();
  const nNew = pedidos.filter(p => p.estado === 'recibido').length;
  $('#kNew').textContent = nNew;
  $('#kAct').textContent = pedidos.filter(p => p.estado === 'preparacion' || p.estado === 'listo').length;
  $('#kComp').textContent = pedidos.filter(p => p.estado !== 'cancelado' && compPend(p)).length;
  $('#kHoy').textContent = pedidos.filter(p => new Date(p.created_at).toDateString() === hoy).length;
  $('#nPend').textContent = nNew; $('#nPend').hidden = !nNew;
}
function pasa(p) {
  switch (filtro) {
    case 'gestion': return ['recibido', 'preparacion', 'listo'].includes(p.estado) || (p.estado !== 'cancelado' && compPend(p));
    case 'comp': return p.estado !== 'cancelado' && compPend(p);
    case 'hoy': return new Date(p.created_at).toDateString() === new Date().toDateString();
    case 'activos': return p.estado === 'preparacion' || p.estado === 'listo';
    case 'nuevos': return p.estado !== 'cancelado' && (desde ? new Date(p.created_at) > desde : p.estado === 'recibido');
    case 'todos': return true;
    default: return p.estado === filtro;
  }
}
function compHTML(p, tipo) {
  const c = (p.comprobantes || []).find(x => x.tipo === tipo), name = tipo === 'factura' ? 'Factura' : 'Remito';
  const up = `<button type="button" class="btn sm${c && c.estado === 'pendiente' ? '' : ' line'}" data-up="${tipo}" data-id="${p.id}">${c && c.estado === 'enviado' ? 'Reemplazar PDF' : 'Subir PDF'}</button>`;
  if (!c) return `<div class="comp"><div class="t">${name}</div><div class="d" style="color:var(--ink-2)">${tipo === 'factura' ? 'El cliente no la pidió.' : 'El cliente no lo pidió.'}</div><div class="acts">${p.estado === 'cancelado' ? '' : up}</div></div>`;
  const d = c.datos || {};
  const datos = tipo === 'factura' && (d.cuit || d.razon) ? `<div class="d">${esc(d.iva || '')}<br>${(d.cuit || '').length > 10 ? 'CUIT' : 'DNI'} ${esc(d.cuit || '')} · ${esc(d.razon || '')}</div>` : '';
  if (c.estado === 'enviado') return `<div class="comp ok"><div class="t">${name} ✓ ${tipo === 'factura' ? 'enviada' : 'enviado'}</div>${datos}<div class="d">Disponible para el cliente desde el ${dia(c.enviado_at || c.created_at)}.</div><div class="acts"><button type="button" class="btn sm line" data-ver="${esc(c.archivo)}">Ver PDF</button>${up}</div></div>`;
  return `<div class="comp pend"><div class="t">${name}${d.letra ? ' ' + esc(d.letra) : ''} · ${tipo === 'factura' ? 'solicitada' : 'solicitado'}</div>${datos}<div class="d">Pedida el ${dia(c.created_at)}.</div><div class="acts">${up}</div></div>`;
}
function ordHTML(p) {
  const nuevo = p.estado !== 'cancelado' && (desde ? new Date(p.created_at) > desde : p.estado === 'recibido');
  const sel = `<select class="est s-${p.estado}" data-est="${p.id}" aria-label="Estado del pedido ${esc(p.codigo)}">${ESTADOS.map(([k, l]) => `<option value="${k}"${k === p.estado ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<article class="ord s-${p.estado}" data-id="${p.id}">
    <div class="oh"><span class="code">${esc(p.codigo)}</span><span class="when">${fecha(p.created_at)}</span>${nuevo ? '<span class="new">Nuevo</span>' : ''}<span class="sp"></span>${sel}</div>
    <div class="cli"><b>${esc(p.nombre)}</b><span>${esc(p.localidad)}</span><a href="mailto:${esc(p.email)}?subject=${encodeURIComponent('Tu pedido ' + p.codigo + ' en DonRoy')}">${esc(p.email)}</a></div>
    <div class="sum">${p.articulos} artículo${p.articulos === 1 ? '' : 's'} · ${p.unidades} unidades</div>
    ${p.nota ? `<div class="nota"><b>Nota del cliente:</b> ${esc(p.nota)}</div>` : ''}
    <details><summary>Ver artículos</summary><table class="items"><thead><tr><th>Código</th><th>Detalle</th><th>Sección</th><th style="text-align:right">Cant.</th></tr></thead><tbody>${(p.items || []).map(i => `<tr><td class="cod">${esc(i.c)}</td><td>${esc(i.d)}</td><td>${esc(i.s || '')}</td><td class="qty">${esc(i.q)}</td></tr>`).join('')}</tbody></table>
      <p style="margin:8px 0 0"><button type="button" class="btn sm line" data-copy="${p.id}">Copiar lista para preparar</button></p></details>
    <div class="comps">${compHTML(p, 'factura')}${compHTML(p, 'remito')}</div>
  </article>`;
}
function render() {
  kpis();
  const q = norm($('#q').value.trim());
  const rows = pedidos.filter(pasa).filter(p => !q || norm([p.codigo, p.nombre, p.localidad, p.email].join(' ')).includes(q));
  $('#list').innerHTML = rows.length ? rows.map(ordHTML).join('') : `<div class="empty">${pedidos.length ? 'No hay pedidos con este filtro.' : 'Todavía no hay pedidos.'}</div>`;
}
function setFiltro(f) { filtro = f; document.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.f === f))); render(); }
$('#chips').addEventListener('click', e => { const c = e.target.closest('.chip'); if (c) setFiltro(c.dataset.f); });
document.querySelectorAll('.kpi').forEach(k => k.addEventListener('click', () => { show('pedidos'); setFiltro(k.dataset.go); }));
$('#q').addEventListener('input', render);
$('#refresh').onclick = () => loadPedidos();

document.addEventListener('change', async e => {
  const s = e.target.closest('[data-est]'); if (!s) return;
  const id = Number(s.dataset.est), p = pedidos.find(x => x.id === id), prev = p.estado, nuevo = s.value;
  if (nuevo === 'cancelado' && !confirm(`¿Cancelar el pedido ${p.codigo}?`)) { s.value = prev; return; }
  s.disabled = true;
  const r = await sb.rpc('admin_estado_pedido', {p_pedido: id, p_estado: nuevo});
  if (r.error) { toast('No se pudo cambiar el estado'); s.value = prev; s.disabled = false; return; }
  p.estado = nuevo; render(); toast(`${p.codigo}: ${ESTADOS.find(x => x[0] === nuevo)[1]}`);
});
document.addEventListener('click', async e => {
  const u = e.target.closest('[data-up]');
  if (u) { upTarget = {id: Number(u.dataset.id), tipo: u.dataset.up}; $('#file').value = ''; $('#file').click(); return; }
  const v = e.target.closest('[data-ver]');
  if (v) {
    const w = window.open('', '_blank');
    const r = await sb.storage.from('comprobantes').createSignedUrl(v.dataset.ver, 600);
    if (r.error) { if (w) w.close(); toast('No se pudo abrir el archivo'); return; }
    if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
    return;
  }
  const cp = e.target.closest('[data-copy]');
  if (cp) {
    const p = pedidos.find(x => x.id === Number(cp.dataset.copy));
    const txt = `Pedido ${p.codigo} · ${p.nombre} (${p.localidad})\n` + (p.items || []).map(i => `${i.q} × ${i.c} · ${i.d}`).join('\n') + (p.nota ? `\nNota: ${p.nota}` : '');
    try { await navigator.clipboard.writeText(txt); toast('Lista copiada'); } catch (er) { toast('No se pudo copiar'); }
  }
  const tb = e.target.closest('[data-tab]');
  if (tb) { const t = tb.dataset.tab; show(t); if (t === 'pedidos') render(); if (t === 'clientes') loadClientes(); if (t === 'busquedas') loadBusquedas(); if (t === 'productos') loadProductos(); if (t === 'clave') loadClave(); if (t === 'precios') loadPrecios(); }
});
// clave de acceso a la web y lista de precios cargada
async function loadClave() {
  const r = await sb.rpc('admin_clave');
  if (r.error || !r.data) { $('#ckCur').textContent = 'No se pudo cargar'; return; }
  const d = r.data;
  $('#ckCur').textContent = d.clave;
  $('#ckDesde').textContent = 'Vigente desde el ' + fecha(d.desde);
  $('#ckLista').textContent = d.con_precio ? `Lista ${d.lista} · ${d.con_precio} artículos con precio · cargada el ${fecha(d.precios_at)}` : 'Todavía no hay precios cargados.';
}
$('#ckForm').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('#ckNew').value.trim(), er = $('#ckErr'), b = e.target.querySelector('button');
  if (v.length < 6) { er.textContent = 'La clave tiene que tener al menos 6 caracteres.'; er.hidden = false; return; }
  b.disabled = true;
  const r = await sb.rpc('admin_cambiar_clave', {p_clave: v});
  b.disabled = false;
  if (r.error) { er.textContent = 'No se pudo cambiar: ' + r.error.message; er.hidden = false; return; }
  er.hidden = true; $('#ckNew').value = ''; toast('Clave cambiada'); loadClave();
});
$('#ckCopy').addEventListener('click', async () => {
  const t = `Hola! Esta es la clave para ver el catálogo y los precios de DonRoy: ${$('#ckCur').textContent}\nIngresá en https://pedidos-donroy.vercel.app`;
  try { await navigator.clipboard.writeText(t); toast('Mensaje copiado'); } catch (er) { toast('No se pudo copiar'); }
});
$('#file').addEventListener('change', async () => {
  const f = $('#file').files[0]; if (!f || !upTarget) return;
  if (f.type !== 'application/pdf') { toast('Elegí un archivo PDF'); return; }
  if (f.size > 10 * 1024 * 1024) { toast('El PDF supera los 10 MB'); return; }
  const p = pedidos.find(x => x.id === upTarget.id);
  // name = folder of the order + type + order code: the database links it on its own
  const path = `${p.id}/${upTarget.tipo}-${p.codigo}-${Date.now()}.pdf`;
  toast('Subiendo…');
  const r = await sb.storage.from('comprobantes').upload(path, f, {contentType: 'application/pdf', upsert: false});
  if (r.error) { toast('No se pudo subir: ' + r.error.message); return; }
  toast(`${upTarget.tipo === 'factura' ? 'Factura' : 'Remito'} de ${p.codigo} enviada al cliente`);
  upTarget = null; loadPedidos(true);
});

// ---- clientes ----
let clientes = [];
async function loadClientes() {
  const r = await sb.from('clientes').select('*').order('ultimo_pedido', {ascending: false});
  if (r.error) { toast('No pudimos cargar los clientes'); return; }
  clientes = r.data; renderClientes();
}
function renderClientes() {
  const q = norm($('#qc').value.trim());
  const rows = clientes.filter(c => !q || norm([c.nombre, c.localidad, c.email].join(' ')).includes(q));
  $('#ctb').innerHTML = rows.length ? rows.map(c => `<tr class="crow" data-cli="${esc(c.email)}" tabindex="0" title="Ver los pedidos de ${esc(c.nombre)}"><td><b>${esc(c.nombre)}</b><span class="vp">Ver pedidos ›</span></td><td>${esc(c.localidad)}</td><td><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></td><td class="num">${c.pedidos}</td><td class="num">${c.unidades}</td><td>${dia(c.ultimo_pedido)}</td><td>${c.tiene_cuenta ? '<span class="yes">Sí</span>' : '<span class="no">No</span>'}</td></tr>`).join('') : '<tr><td colspan="7" style="color:var(--ink-2)">Sin clientes todavía.</td></tr>';
}
$('#qc').addEventListener('input', renderClientes);

// ---- pedidos de un cliente ----
const EST_TXT = Object.fromEntries(ESTADOS);
let cpFrom = null;
async function openCliente(email) {
  if (!pedidos.length) await loadPedidos(true);
  const c = clientes.find(x => x.email === email) || {email, nombre: email, localidad: ''};
  const ps = pedidos.filter(p => p.email.toLowerCase() === email);
  const activos = ps.filter(p => p.estado !== 'cancelado');
  $('#cpT').textContent = c.nombre;
  $('#cpSub').innerHTML = `${esc(c.localidad)} · <a href="mailto:${esc(email)}">${esc(email)}</a>`;
  $('#cpStats').innerHTML = [
    [ps.length, 'pedidos'], [activos.reduce((a, p) => a + p.unidades, 0), 'unidades pedidas'],
    [c.primer_pedido ? dia(c.primer_pedido) : '—', 'cliente desde'], [c.tiene_cuenta ? 'Sí' : 'No', 'tiene cuenta']
  ].map(([v, l]) => `<div><b>${esc(v)}</b><span>${l}</span></div>`).join('');
  $('#cpList').innerHTML = ps.length ? ps.map(p => {
    const comps = (p.comprobantes || []).map(x => `${x.tipo === 'factura' ? 'Factura' + (x.datos && x.datos.letra ? ' ' + esc(x.datos.letra) : '') : 'Remito'} ${x.estado === 'enviado' ? (x.tipo === 'factura' ? 'enviada' : 'enviado') : (x.tipo === 'factura' ? 'solicitada' : 'solicitado')}`).join(' · ');
    return `<article class="cpo s-${p.estado}"><div class="cpoh"><b>${esc(p.codigo)}</b><span>${fecha(p.created_at)}</span><em class="pill s-${p.estado}">${EST_TXT[p.estado] || p.estado}</em></div>
      <div class="sum">${p.articulos} artículo${p.articulos === 1 ? '' : 's'} · ${p.unidades} unidades${comps ? ' · ' + comps : ''}</div>
      <details><summary>Ver artículos</summary><ul>${(p.items || []).map(i => `<li><b>${esc(i.q)} ×</b> ${esc(i.c)} · ${esc(i.d)}</li>`).join('')}</ul></details>
      <button type="button" class="btn sm line" data-goped="${esc(p.codigo)}">Gestionar este pedido</button></article>`;
  }).join('') : '<p class="upd">Sin pedidos cargados para este cliente.</p>';
  cpFrom = document.activeElement; $('#cpov').hidden = false; document.body.style.overflow = 'hidden'; $('#cpX').focus();
}
function closeCliente() { $('#cpov').hidden = true; document.body.style.overflow = ''; if (cpFrom) cpFrom.focus(); }
$('#ctb').addEventListener('click', e => { if (e.target.closest('a')) return; const r = e.target.closest('[data-cli]'); if (r) openCliente(r.dataset.cli); });
$('#ctb').addEventListener('keydown', e => { const r = e.target.closest('[data-cli]'); if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCliente(r.dataset.cli); } });
$('#cpX').onclick = closeCliente;
$('#cpov').addEventListener('click', e => { if (e.target === $('#cpov')) closeCliente(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#cpov').hidden) closeCliente(); });
$('#cpList').addEventListener('click', e => {
  const g = e.target.closest('[data-goped]'); if (!g) return;
  closeCliente(); show('pedidos'); $('#q').value = g.dataset.goped; setFiltro('todos'); window.scrollTo({top: 0});
});
$('#csv').onclick = () => {
  const cols = ['nombre', 'localidad', 'email', 'pedidos', 'unidades', 'primer_pedido', 'ultimo_pedido', 'tiene_cuenta'];
  const q = v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
  const csv = '﻿' + cols.join(';') + '\n' + clientes.map(c => cols.map(k => q(c[k])).join(';')).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
  a.download = `clientes-donroy-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

// ---- búsquedas ----
async function loadBusquedas() {
  const r = await sb.from('busquedas_sin_resultado').select('termino,created_at').order('created_at', {ascending: false}).limit(2000);
  if (r.error) { toast('No pudimos cargar las búsquedas'); return; }
  const m = new Map();
  r.data.forEach(b => { const k = norm(b.termino).trim(); const e = m.get(k) || {t: b.termino, n: 0, last: b.created_at}; e.n++; m.set(k, e); });
  const rows = [...m.values()].sort((a, b) => b.n - a.n).slice(0, 100);
  $('#btb').innerHTML = rows.length ? rows.map(x => `<tr><td>${esc(x.t)}</td><td class="num">${x.n}</td><td>${dia(x.last)}</td></tr>`).join('') : '<tr><td colspan="3" style="color:var(--ink-2)">Todavía no hay búsquedas sin resultado.</td></tr>';
}

// ===== Productos: secciones > familias > productos. Se editan en memoria y se publican con "Guardar cambios" =====
const ESTADO_P = [['activo', 'Activo'], ['sin_stock', 'Sin stock'], ['oculto', 'Oculto']];
const IMG = x => !x ? '' : x.includes('/') ? x : `/img/img_${x}.webp`;
const SC = ['k', 'nombre', 'corto', 'orden', 'visible'], FC = ['seccion', 'titulo', 'imagen', 'marcas', 'liquidacion', 'orden', 'visible', 'nuevo'], PC = ['familia_id', 'codigo', 'detalle', 'color', 'estado', 'orden', 'nuevo', 'stock'];
let P = null, P0 = null, tmpId = -1, picFor = null;
const pOpen = new Set();
const pick = (o, cols) => Object.fromEntries(cols.map(c => [c, o[c]]));
const pFind = (t, id) => t === 's' ? P.s.find(x => x.k === id) : P[t].find(x => String(x.id) === String(id));
const famGone = p => { const f = P.f.find(x => x.id === p.familia_id); return !f || f._del; };
const nextOrden = arr => arr.reduce((m, x) => Math.max(m, x.orden || 0), -1) + 1;
const pDirtyN = () => P ? [...P.s, ...P.f, ...P.p].filter(x => x._new || x._dirty || x._del).length : 0;
const focusIn = sel => requestAnimationFrame(() => { const el = document.querySelector(sel); if (el) { el.focus(); el.select(); } });
function pCount() {
  const n = pDirtyN();
  $('#pSave').disabled = !n; $('#pUndo').hidden = !n;
  $('#pDirty').textContent = n ? `${n} cambio${n === 1 ? '' : 's'} sin guardar` : '';
}
async function loadProductos(force) {
  if (P && !force) return renderProductos();
  $('#plist').innerHTML = '<div class="empty">Cargando productos…</div>';
  const [s, f, p] = await Promise.all([
    sb.from('secciones').select('*').order('orden').order('k'),
    sb.from('familias').select('*').order('orden').order('id'),
    sb.from('productos').select('*').order('orden').order('id')]);
  if (s.error || f.error || p.error) { $('#plist').innerHTML = '<div class="empty">No pudimos cargar los productos. Recargá la página.</div>'; return; }
  P = {s: s.data, f: f.data, p: p.data};
  P0 = structuredClone(P);   // copia original para el resumen de cambios
  renderProductos();
}
const EYE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7c1.9 0 3.5-.6 4.9-1.4M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const eyeBtn = (t, id, on, name) => `<button type="button" class="eye" data-vis="${t}" data-id="${id}" aria-pressed="${!!on}" title="${on ? 'Visible en la web. Tocá para ocultar' : 'Oculta en la web. Tocá para mostrar'}" aria-label="${on ? 'Ocultar' : 'Mostrar'} ${esc(name)} en la web">${on ? EYE : EYE_OFF}</button>`;
const nwBtn = (t, id, on, name) => `<button type="button" class="nwb" data-nw="${t}" data-id="${id}" aria-pressed="${!!on}" title="Marcar como Nuevo !" aria-label="Marcar ${esc(name)} como Nuevo">Nuevo !</button>`;
const handle = (t, id, name) => `<span class="hd" draggable="${!dragOff()}" data-drag="${t}" data-id="${id}" title="${dragOff() ? 'Borrá la búsqueda para reordenar' : 'Arrastrá para cambiar el orden'}" aria-label="Mover ${esc(name)}">⠿</span>`;
const dragOff = () => !!$('#qp').value.trim();
const byOrden = (a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.id - b.id;
function famHtml(f, prods) {
  const img = IMG(f.imagen), id = f.id;
  const secs = P.s.filter(s => !s._del).map(s => `<option value="${esc(s.k)}"${s.k === f.seccion ? ' selected' : ''}>${esc(s.corto)}</option>`).join('');
  return `<div class="pfam${f.visible ? '' : ' off'}${f._del ? ' del' : ''}" data-fam="${id}">
    <div class="pfh">
      ${handle('f', id, f.titulo)}
      <button type="button" class="pimg" data-pic="${id}"${img ? ` style="background-image:url('${esc(img)}')"` : ''} aria-label="Cambiar la foto de ${esc(f.titulo)}"><span>${img ? 'Cambiar foto' : 'Agregar foto'}</span></button>
      <input class="ftitle" data-t="f" data-id="${id}" data-f="titulo" value="${esc(f.titulo)}" aria-label="Nombre de la familia">
      <select data-t="f" data-id="${id}" data-f="seccion" aria-label="Sección de la familia">${secs}</select>
      <label class="ck"><input type="checkbox" data-t="f" data-id="${id}" data-f="liquidacion"${f.liquidacion ? ' checked' : ''}> Liquidación</label>
      ${nwBtn('f', id, f.nuevo, f.titulo)}
      ${eyeBtn('f', id, f.visible, f.titulo)}
      <button type="button" class="btn line sm" data-addprod="${id}">+ Producto</button>
      <button type="button" class="ix" data-delfam="${id}" title="${f._del ? 'Deshacer borrado' : 'Borrar familia'}" aria-label="${f._del ? 'Deshacer borrado de' : 'Borrar'} la familia ${esc(f.titulo)}">${f._del ? '↺' : '✕'}</button>
    </div>
    <div class="prows">${prods.map(p => `<div class="prow st-${p.estado}${p._del ? ' del' : ''}${f.liquidacion ? ' liq' : ''}" data-prod="${p.id}">
      ${handle('p', p.id, p.codigo || 'artículo')}
      <input data-t="p" data-id="${p.id}" data-f="codigo" value="${esc(p.codigo)}" placeholder="Código" aria-label="Código">
      <input data-t="p" data-id="${p.id}" data-f="detalle" value="${esc(p.detalle)}" placeholder="Detalle del artículo" aria-label="Detalle de ${esc(p.codigo)}">
      <div class="pex">${f.liquidacion ? `<input type="number" min="0" step="1" inputmode="numeric" data-t="p" data-id="${p.id}" data-f="stock" value="${p.stock ?? ''}" placeholder="Stock" title="Unidades disponibles. Vacío = sin límite" aria-label="Stock de ${esc(p.codigo)}">` : ''}
      ${nwBtn('p', p.id, p.nuevo, p.codigo || 'artículo')}
      <select data-t="p" data-id="${p.id}" data-f="estado" aria-label="Estado de ${esc(p.codigo)}">${ESTADO_P.map(([v, l]) => `<option value="${v}"${v === p.estado ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <button type="button" class="ix" data-delprod="${p.id}" title="${p._del ? 'Deshacer borrado' : 'Borrar'}" aria-label="${p._del ? 'Deshacer borrado de' : 'Borrar'} ${esc(p.codigo)}">${p._del ? '↺' : '✕'}</button>
    </div>`).join('')}</div></div>`;
}
function renderProductos() {
  const tk = norm($('#qp').value).split(/\s+/).filter(Boolean);
  const has = (txt, t) => norm(txt).includes(t);
  let h = '';
  P.s.forEach(s => {
    let fh = '', shown = 0, n = 0;
    P.f.filter(f => f.seccion === s.k).sort(byOrden).forEach(f => {
      const prods = P.p.filter(p => p.familia_id === f.id).sort(byOrden);
      n += prods.filter(p => !p._del).length;
      const famHit = tk.every(t => has(f.titulo, t));
      const list = famHit ? prods : prods.filter(p => tk.every(t => has(p.codigo + ' ' + p.detalle + ' ' + f.titulo, t)));
      if (!list.length && !famHit) return;
      shown++; fh += famHtml(f, list);
    });
    if (tk.length && !shown) return;
    const open = tk.length > 0 || pOpen.has(s.k), k = esc(s.k);
    h += `<div class="psec${s._del ? ' del' : ''}">
      <div class="psh">
        <button type="button" class="tg" data-tog="${k}" aria-expanded="${open}" aria-label="${open ? 'Cerrar' : 'Abrir'} la sección ${esc(s.corto)}">${open ? '▾' : '▸'}</button>
        <input class="sname" data-t="s" data-id="${k}" data-f="nombre" value="${esc(s.nombre)}" aria-label="Nombre de la sección">
        <input class="sshort" data-t="s" data-id="${k}" data-f="corto" value="${esc(s.corto)}" aria-label="Nombre corto de la sección">
        ${eyeBtn('s', k, s.visible, s.corto)}
        <span class="n">${n} artículos</span>
        <button type="button" class="btn line sm" data-addfam="${k}">+ Familia</button>
        <button type="button" class="ix" data-delsec="${k}" title="${s._del ? 'Deshacer borrado' : 'Borrar sección'}" aria-label="${s._del ? 'Deshacer borrado de' : 'Borrar'} la sección ${esc(s.corto)}">${s._del ? '↺' : '✕'}</button>
      </div>
      ${open ? `<div class="pbody">${fh || '<p class="upd">Sin familias. Tocá “+ Familia” para empezar.</p>'}</div>` : ''}</div>`;
  });
  $('#plist').innerHTML = h || '<div class="empty">No hay resultados para esa búsqueda.</div>';
  pCount();
}
$('#qp').addEventListener('input', () => renderProductos());
$('#plist').addEventListener('input', e => {
  const el = e.target.closest('[data-t]');
  if (!el || el.type === 'checkbox' || el.tagName === 'SELECT') return;
  const o = pFind(el.dataset.t, el.dataset.id);
  o[el.dataset.f] = el.dataset.f === 'stock' ? (el.value === '' ? null : Math.max(0, Math.floor(Number(el.value)) || 0)) : el.value;
  o._dirty = true; el.classList.add('dirty'); pCount();
});
// arrastrar para reordenar: solo entre hermanos (familias de la misma sección o artículos de la misma familia)
let dragging = null;
const sibs = o => dragging.t === 'f' ? P.f.filter(f => f.seccion === o.seccion) : P.p.filter(p => p.familia_id === o.familia_id);
const dropTarget = e => { const el = e.target.closest(dragging && dragging.t === 'f' ? '[data-fam]' : '[data-prod]'); if (!el) return null; const o = pFind(dragging.t, dragging.t === 'f' ? el.dataset.fam : el.dataset.prod); return o && o !== dragging.o && sibs(dragging.o).includes(o) ? {el, o} : null; };
$('#plist').addEventListener('dragstart', e => {
  const h = e.target.closest && e.target.closest('[data-drag]');
  if (!h || dragOff()) { if (h) e.preventDefault(); return; }
  const box = h.closest(h.dataset.drag === 'f' ? '[data-fam]' : '[data-prod]');
  dragging = {t: h.dataset.drag, o: pFind(h.dataset.drag, h.dataset.id), box};
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', h.dataset.id);
  e.dataTransfer.setDragImage(box, 20, 20); requestAnimationFrame(() => box.classList.add('drag'));
});
$('#plist').addEventListener('dragover', e => {
  if (!dragging) return;
  document.querySelectorAll('.over').forEach(x => x.classList.remove('over'));
  const d = dropTarget(e); if (!d) return;
  e.preventDefault(); d.el.classList.add('over');
});
$('#plist').addEventListener('drop', e => {
  if (!dragging) return;
  const d = dropTarget(e); if (!d) return;
  e.preventDefault();
  const list = sibs(dragging.o).sort(byOrden), from = list.indexOf(dragging.o), to = list.indexOf(d.o);
  list.splice(from, 1); list.splice(to, 0, dragging.o);
  list.forEach((x, i) => { if (x.orden !== i) { x.orden = i; x._dirty = true; } });
  renderProductos();
});
$('#plist').addEventListener('dragend', () => { if (dragging) dragging.box.classList.remove('drag'); dragging = null; document.querySelectorAll('.over').forEach(x => x.classList.remove('over')); });
$('#plist').addEventListener('change', e => {
  const el = e.target.closest('[data-t]');
  if (!el || (el.type !== 'checkbox' && el.tagName !== 'SELECT')) return;
  const o = pFind(el.dataset.t, el.dataset.id); o[el.dataset.f] = el.type === 'checkbox' ? el.checked : el.value; o._dirty = true;
  if (el.dataset.f === 'seccion') pOpen.add(el.value);
  renderProductos();
});
// borrar marca el elemento (se aplica al guardar); lo nuevo sin guardar se quita directamente
// doble confirmación para evitar borrados accidentales
const sure = q => confirm(q) && confirm('¿Seguro? Se elimina definitivamente al tocar “Guardar cambios”.');
const toggleDel = (arr, o) => { if (o._new) arr.splice(arr.indexOf(o), 1); else o._del = !o._del; renderProductos(); };
$('#plist').addEventListener('click', e => {
  const t = e.target.closest('[data-tog],[data-addfam],[data-addprod],[data-delprod],[data-delfam],[data-delsec],[data-pic],[data-vis],[data-nw]');
  if (!t) return;
  const d = t.dataset;
  if (d.tog) { pOpen.has(d.tog) ? pOpen.delete(d.tog) : pOpen.add(d.tog); renderProductos(); return; }
  if (d.vis || d.nw) { const o = pFind(d.vis || d.nw, d.id), f = d.vis ? 'visible' : 'nuevo'; o[f] = !o[f]; o._dirty = true; renderProductos(); return; }
  if (d.addfam) {
    const f = {id: tmpId--, seccion: d.addfam, titulo: 'Familia nueva', imagen: null, marcas: [], liquidacion: false, orden: nextOrden(P.f), visible: true, _new: true};
    P.f.push(f); pOpen.add(d.addfam); $('#qp').value = ''; renderProductos(); focusIn(`[data-t="f"][data-id="${f.id}"][data-f="titulo"]`); return;
  }
  if (d.addprod) {
    const fid = Number(d.addprod), p = {id: tmpId--, familia_id: fid, codigo: '', detalle: '', color: null, estado: 'activo', orden: nextOrden(P.p.filter(x => x.familia_id === fid)), _new: true};
    P.p.push(p); renderProductos(); focusIn(`[data-t="p"][data-id="${p.id}"][data-f="codigo"]`); return;
  }
  if (d.delprod) {
    const p = pFind('p', d.delprod);
    if (!p._del && !sure(`¿Borrar el artículo ${p.codigo || '(sin código)'} ${p.detalle}?`)) return;
    toggleDel(P.p, p); return;
  }
  if (d.delfam) {
    const f = pFind('f', d.delfam), n = P.p.filter(p => p.familia_id === f.id).length;
    if (!f._del && !sure(`¿Borrar la familia “${f.titulo}” y sus ${n} artículos?`)) return;
    toggleDel(P.f, f); return;
  }
  if (d.delsec) {
    const s = pFind('s', d.delsec);
    if (!s._del && P.f.some(f => f.seccion === s.k && !f._del)) { toast('Primero mové o borrá las familias de esta sección'); return; }
    if (!s._del && !sure(`¿Borrar la sección “${s.nombre}”?`)) return;
    toggleDel(P.s, s); return;
  }
  if (d.pic) { picFor = d.pic; $('#pfile').click(); }
});
$('#pfile').addEventListener('change', async () => {
  const file = $('#pfile').files[0]; $('#pfile').value = '';
  if (!file || picFor == null) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast('Elegí una foto JPG, PNG o WEBP'); return; }
  if (file.size > 5 * 1024 * 1024) { toast('La foto tiene que pesar menos de 5 MB'); return; }
  // shortcut: la foto anterior queda en Storage; borrar huérfanas si el espacio empieza a importar
  const path = `familias/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
  toast('Subiendo foto…');
  const r = await sb.storage.from('productos').upload(path, file, {contentType: file.type, upsert: false});
  if (r.error) { toast('No se pudo subir la foto: ' + r.error.message); return; }
  const f = pFind('f', picFor); f.imagen = sb.storage.from('productos').getPublicUrl(path).data.publicUrl; f._dirty = true;
  renderProductos(); toast('Foto lista. Tocá “Guardar cambios” para publicarla.');
});
$('#pAddSec').onclick = () => {
  const nombre = (prompt('Nombre de la sección nueva') || '').trim();
  if (!nombre) return;
  let k = norm(nombre).replace(/[^a-z0-9]+/g, '').slice(0, 24) || 'seccion';
  while (P.s.some(s => s.k === k)) k += '2';
  P.s.push({k, nombre, corto: nombre, orden: nextOrden(P.s), visible: true, _new: true});
  pOpen.add(k); $('#qp').value = ''; renderProductos();
};
$('#pUndo').onclick = () => { if (confirm('¿Descartar todos los cambios sin guardar?')) loadProductos(true); };
addEventListener('beforeunload', e => { if (pDirtyN() || rDirty().length || rListaChanged()) { e.preventDefault(); e.returnValue = ''; } });

// ===== Precios: neto + IVA por producto (el final se calcula) =====
let R = null, R0 = {}, rLista0 = '';
const rOpen = new Set();
const IVAS = [21, 10.5, 27, 0];
const r2 = n => Math.round(n * 100) / 100;
const rFin = q => q.neto == null ? null : r2(q.neto * (1 + q.iva / 100));
const rTxt = n => n == null ? '' : (Number.isInteger(r2(n)) ? String(r2(n)) : r2(n).toFixed(2)).replace('.', ',');
const rMoney = n => n == null ? '' : '$ ' + Number(n).toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
// acepta 12038,34 · 12.038,34 · 12038.34 · $ 12.038
const rNum = v => { v = String(v).replace(/[$\s]/g, ''); if (!v) return null; if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(v)) v = v.replace(/\./g, ''); const n = Number(v); return isFinite(n) && n >= 0 ? n : NaN; };
const rDirty = () => R ? R.p.filter(q => { const o = R0[q.id]; return o.neto !== q.neto || o.iva !== q.iva; }) : [];
const rListaChanged = () => !!R && $('#prLista').value.trim() !== rLista0;
function rCount() {
  const n = rDirty().length, lc = rListaChanged();
  $('#prSave').disabled = !n && !lc; $('#prUndo').hidden = !n && !lc;
  $('#prDirty').textContent = n ? `${n} precio${n === 1 ? '' : 's'} sin guardar` : lc ? 'Nombre de lista sin guardar' : '';
}
async function loadPrecios(force) {
  if (R && !force) return renderPrecios();
  $('#rlist').innerHTML = '<div class="empty">Cargando precios…</div>';
  const [s, f, p, x] = await Promise.all([
    sb.from('secciones').select('k,nombre,corto,orden').order('orden').order('k'),
    sb.from('familias').select('id,titulo,seccion,orden').order('orden').order('id'),
    sb.from('productos').select('id,codigo,detalle,familia_id,orden,estado,caja').order('orden').order('id'),
    sb.from('precios').select('producto_id,neto,iva,lista')]);
  if (s.error || f.error || p.error || x.error) { $('#rlist').innerHTML = '<div class="empty">No pudimos cargar los precios. Recargá la página.</div>'; return; }
  const px = Object.fromEntries(x.data.map(r => [r.producto_id, r]));
  R = {s: s.data, f: f.data, p: p.data.map(q => ({...q, neto: px[q.id] ? Number(px[q.id].neto) : null, iva: px[q.id] ? Number(px[q.id].iva) : 21}))};
  R0 = Object.fromEntries(R.p.map(q => [q.id, {neto: q.neto, iva: q.iva}]));
  rLista0 = (x.data.find(r => r.lista) || {}).lista || ''; $('#prLista').value = rLista0;
  renderPrecios();
}
const rMatch = () => { const tk = norm($('#qr').value).split(/\s+/).filter(Boolean); return {tk, hit: (q, f) => tk.every(t => norm(q.codigo + ' ' + q.detalle + ' ' + f.titulo).includes(t))}; };
function rRow(q) {
  const o = R0[q.id], dn = o.neto !== q.neto, di = o.iva !== q.iva;
  const est = q.estado === 'sin_stock' ? 'Sin stock' : q.estado === 'oculto' ? 'Oculto en la web' : '';
  return `<div class="prow rrow st-${q.estado}" data-rid="${q.id}">
    <span class="rc">${esc(q.codigo)}</span>
    <span class="rd">${esc(q.detalle)}${q.caja ? `<small>Precio de la caja de ${q.caja} u.</small>` : ''}${est ? `<small>${est}</small>` : ''}</span>
    <label class="rf"><span>Neto</span><input data-r="neto" inputmode="decimal" value="${rTxt(q.neto)}" placeholder="Sin precio" class="${dn ? 'dirty' : ''}" aria-label="Precio neto de ${esc(q.codigo)}"></label>
    <label class="rf"><span>IVA</span><select data-r="iva" class="${di ? 'dirty' : ''}" aria-label="IVA de ${esc(q.codigo)}">${IVAS.map(v => `<option value="${v}"${v === q.iva ? ' selected' : ''}>${String(v).replace('.', ',')} %</option>`).join('')}</select></label>
    <label class="rf"><span>Final</span><input data-r="final" inputmode="decimal" value="${rTxt(rFin(q))}" placeholder="—" class="${dn ? 'dirty' : ''}" aria-label="Precio final de ${esc(q.codigo)}"></label>
  </div>`;
}
function renderPrecios() {
  const {tk, hit} = rMatch();
  let h = '';
  R.s.forEach(s => {
    let fh = '', n = 0, sin = 0;
    R.f.filter(f => f.seccion === s.k).sort(byOrden).forEach(f => {
      const prods = R.p.filter(q => q.familia_id === f.id).sort(byOrden);
      n += prods.length; sin += prods.filter(q => q.neto == null && q.estado !== 'oculto').length;
      const list = prods.filter(q => hit(q, f));
      if (!list.length) return;
      fh += `<div class="pfam"><div class="pfh"><b class="rft">${esc(f.titulo)}</b></div><div class="prows">${list.map(rRow).join('')}</div></div>`;
    });
    if (tk.length && !fh) return;
    const open = tk.length > 0 || rOpen.has(s.k), k = esc(s.k);
    h += `<div class="psec"><div class="psh">
        <button type="button" class="tg" data-rtog="${k}" aria-expanded="${open}" aria-label="${open ? 'Cerrar' : 'Abrir'} la sección ${esc(s.corto)}">${open ? '▾' : '▸'}</button>
        <b class="rsn">${esc(s.nombre)}</b><span class="n">${n} artículos${sin ? ` · ${sin} sin precio` : ''}</span>
      </div>${open ? `<div class="pbody">${fh || '<p class="upd">Sin artículos.</p>'}</div>` : ''}</div>`;
  });
  $('#rlist').innerHTML = h || '<div class="empty">No hay resultados para esa búsqueda.</div>';
  rCount();
}
$('#qr').addEventListener('input', () => renderPrecios());
$('#prLista').addEventListener('input', rCount);
$('#rlist').addEventListener('click', e => { const t = e.target.closest('[data-rtog]'); if (!t) return; const k = t.dataset.rtog; rOpen.has(k) ? rOpen.delete(k) : rOpen.add(k); renderPrecios(); });
$('#rlist').addEventListener('input', e => {
  const el = e.target.closest('[data-r]'); if (!el || el.tagName === 'SELECT') return;
  const row = el.closest('[data-rid]'), q = R.p.find(x => x.id === Number(row.dataset.rid)), v = rNum(el.value);
  el.classList.toggle('bad', Number.isNaN(v)); if (Number.isNaN(v)) return;
  if (el.dataset.r === 'neto') { q.neto = v == null ? null : r2(v); row.querySelector('[data-r="final"]').value = rTxt(rFin(q)); }
  else { q.neto = v == null ? null : r2(v / (1 + q.iva / 100)); row.querySelector('[data-r="neto"]').value = rTxt(q.neto); }
  const d = R0[q.id].neto !== q.neto; row.querySelectorAll('input').forEach(i => i.classList.toggle('dirty', d));
  rCount();
});
$('#rlist').addEventListener('change', e => {
  const el = e.target.closest('select[data-r="iva"]'); if (!el) return;
  const row = el.closest('[data-rid]'), q = R.p.find(x => x.id === Number(row.dataset.rid));
  q.iva = Number(el.value); row.querySelector('[data-r="final"]').value = rTxt(rFin(q));
  el.classList.toggle('dirty', R0[q.id].iva !== q.iva); rCount();
});
$('#rlist').addEventListener('focusout', e => { const el = e.target.closest('input[data-r]'); if (!el || el.classList.contains('bad')) return; const q = R.p.find(x => x.id === Number(el.closest('[data-rid]').dataset.rid)); el.value = rTxt(el.dataset.r === 'neto' ? q.neto : rFin(q)); });
$('#prApply').onclick = () => {
  const pct = rNum(String($('#prPct').value).replace('-', '')) * (String($('#prPct').value).trim().startsWith('-') ? -1 : 1);
  if (!pct || Number.isNaN(pct)) { toast('Escribí un porcentaje, por ejemplo 8 o 4,5'); $('#prPct').focus(); return; }
  const {tk, hit} = rMatch();
  const list = R.p.filter(q => q.neto != null && hit(q, R.f.find(f => f.id === q.familia_id) || {titulo: ''}));
  if (!list.length) { toast('No hay precios en lo que muestra la búsqueda'); return; }
  if (!confirm(`¿${pct > 0 ? 'Subir' : 'Bajar'} ${Math.abs(pct)} % el precio de ${list.length} artículo${list.length === 1 ? '' : 's'}${tk.length ? ' (los que muestra la búsqueda)' : ' (todos)'}? Se guarda recién cuando toques “Guardar precios”.`)) return;
  list.forEach(q => { q.neto = r2(q.neto * (1 + pct / 100)); });
  $('#prPct').value = ''; renderPrecios(); toast(`Aplicado a ${list.length} artículos`);
};
$('#prUndo').onclick = () => { R.p.forEach(q => { q.neto = R0[q.id].neto; q.iva = R0[q.id].iva; }); $('#prLista').value = rLista0; renderPrecios(); };
$('#prSave').onclick = async () => {
  if (document.querySelector('#rlist .bad')) { toast('Hay un precio mal escrito (en rojo)'); return; }
  const items = rDirty().map(q => ({id: q.id, neto: q.neto, iva: q.iva}));
  const b = $('#prSave'); b.disabled = true; b.textContent = 'Guardando…';
  const r = await sb.rpc('admin_guardar_precios', {p_items: items, p_lista: $('#prLista').value.trim() || null});
  b.textContent = 'Guardar precios';
  if (r.error) { b.disabled = false; toast('No se pudo guardar: ' + r.error.message); return; }
  toast(`Precios guardados (${items.length})`); await loadPrecios(true);
};
$('#pSave').onclick = async () => {
  const empty = P.p.find(p => !p._del && !famGone(p) && (!String(p.codigo).trim() || !String(p.detalle).trim()));
  if (empty) { toast('Completá código y detalle de todos los productos, o borrá los vacíos'); return; }
  if (P.f.some(f => !f._del && !String(f.titulo).trim())) { toast('Hay una familia sin nombre'); return; }
  $('#sumList').innerHTML = resumen(); $('#sumDlg').showModal(); $('#sumOk').focus();
};
// resumen legible de lo que se va a publicar, comparado con la copia original P0
const LBL = {nombre: 'Nombre', corto: 'Nombre corto', titulo: 'Nombre', seccion: 'Sección', imagen: 'Foto', liquidacion: 'Liquidación', visible: 'Visible', nuevo: 'Nuevo !', codigo: 'Código', detalle: 'Detalle', estado: 'Estado', stock: 'Stock', familia_id: 'Familia'};
const fmtV = (k, v) => k === 'imagen' ? (v ? 'nueva foto' : 'sin foto') : typeof v === 'boolean' ? (v ? 'sí' : 'no') : k === 'estado' ? (ESTADO_P.find(x => x[0] === v) || [, v])[1] : k === 'seccion' ? ((P.s.find(s => s.k === v) || {}).corto || v) : k === 'familia_id' ? ((P.f.find(f => f.id === v) || {}).titulo || v) : v == null || v === '' ? 'sin límite' : v;
function resumen() {
  const add = [], del = [], chg = [], ord = new Set();
  const famName = id => (P.f.find(f => f.id === id) || {}).titulo || '';
  const secName = k => (P.s.find(s => s.k === k) || {}).corto || k;
  const name = (t, o) => t === 's' ? `Sección “${o.corto || o.nombre}”` : t === 'f' ? `Familia “${o.titulo}”` : `${o.codigo} ${o.detalle} (${famName(o.familia_id)})`;
  [['s', SC, 'k'], ['f', FC, 'id'], ['p', PC, 'id']].forEach(([t, cols, key]) => P[t].forEach(o => {
    if (t === 'p' && famGone(o) && !o._del) return;   // se va con su familia
    if (o._new && o._del) return;
    if (o._new) { add.push(name(t, o)); return; }
    if (o._del) { del.push(name(t, o)); return; }
    if (!o._dirty) return;
    const a = P0[t].find(x => x[key] === o[key]); if (!a) return;
    const diffs = cols.filter(c => c !== 'k' && c !== 'marcas' && JSON.stringify(a[c] ?? null) !== JSON.stringify(o[c] ?? null));
    if (diffs.includes('orden')) ord.add(t === 's' ? 'Orden de las secciones' : t === 'f' ? `Orden de las familias en ${secName(o.seccion)}` : `Orden de los artículos en ${famName(o.familia_id)}`);
    const rest = diffs.filter(c => c !== 'orden');
    if (rest.length) chg.push(`${esc(name(t, o))}: ${rest.map(c => `${LBL[c] || c} ${esc(String(fmtV(c, a[c])))} → <b>${esc(String(fmtV(c, o[c])))}</b>`).join(', ')}`);
  }));
  const grp = (h, arr, cls, raw) => arr.length ? `<div><h3${cls ? ` class="${cls}"` : ''}>${h} (${arr.length})</h3><ul>${arr.map(x => `<li>${raw ? x : esc(x)}</li>`).join('')}</ul></div>` : '';
  return grp('Agregado', add) + grp('Cambiado', chg, '', true) + grp('Nuevo orden', [...ord]) + grp('Se borra', del, 'd') || '<p class="upd">No hay cambios para guardar.</p>';
}
$('#sumBack').onclick = () => $('#sumDlg').close();
$('#sumOk').onclick = async () => {
  $('#sumDlg').close();
  const b = $('#pSave'); b.disabled = true; b.textContent = 'Guardando…';
  const ok = r => { if (r.error) throw r.error; return r; };
  try {
    const sUp = P.s.filter(s => !s._del && (s._new || s._dirty));
    if (sUp.length) ok(await sb.from('secciones').upsert(sUp.map(s => pick(s, SC))));
    sUp.forEach(s => { s._new = s._dirty = false; });
    for (const f of P.f.filter(x => x._new && !x._del)) {   // una por una para conocer su id real
      const r = ok(await sb.from('familias').insert(pick(f, FC)).select('id').single());
      P.p.forEach(p => { if (p.familia_id === f.id) p.familia_id = r.data.id; });
      f.id = r.data.id; f._new = f._dirty = false;
    }
    const fUp = P.f.filter(x => x._dirty && !x._del);
    if (fUp.length) ok(await sb.from('familias').upsert(fUp.map(f => ({id: f.id, ...pick(f, FC)}))));
    fUp.forEach(f => { f._dirty = false; });
    const pNew = P.p.filter(p => p._new && !p._del && !famGone(p));
    if (pNew.length) {
      const r = ok(await sb.from('productos').insert(pNew.map(p => pick(p, PC))).select('id'));
      pNew.forEach((p, i) => { p.id = r.data[i].id; p._new = p._dirty = false; });
    }
    const pUp = P.p.filter(p => p._dirty && !p._new && !p._del && !famGone(p));
    if (pUp.length) ok(await sb.from('productos').upsert(pUp.map(p => ({id: p.id, ...pick(p, PC)}))));
    const ids = a => a.filter(x => x._del && !x._new).map(x => x.id);
    if (ids(P.p).length) ok(await sb.from('productos').delete().in('id', ids(P.p)));
    if (ids(P.f).length) ok(await sb.from('familias').delete().in('id', ids(P.f)));
    const sDel = P.s.filter(s => s._del && !s._new).map(s => s.k);
    if (sDel.length) ok(await sb.from('secciones').delete().in('k', sDel));
    await loadProductos(true);
    toast('Cambios guardados. Ya se ven en la web.');
  } catch (er) {
    toast('No se pudo guardar: ' + (er.message || er) + '. Revisá y probá de nuevo.');
  } finally { b.textContent = 'Guardar cambios'; pCount(); }
};

const s = document.createElement('script'); s.src = SUPA_JS;
s.onload = boot; s.onerror = () => { show('noacc'); $('#noaccMsg').textContent = 'No se pudo conectar. Revisá la conexión y recargá la página.'; };
document.head.appendChild(s);
