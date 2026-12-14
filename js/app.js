// Daily practice lab — class app
// Static site (GitHub Pages) + Firebase (Google sign-in, Firestore).
// A built-in demo mode runs entirely in the browser with sample data.

import { firebaseConfig, INSTRUCTOR_EMAILS, COURSE_NAME } from './config.js';

// ================= content =================
const PROGS = [
  {id:'grat', name:'Three good things', task:'Before bed, write down three things that went well today and why.', src:'Seligman et al. (2005)'},
  {id:'kind', name:'Acts of kindness', task:'Do one deliberate kind act for someone today.', src:'Lyubomirsky et al. (2005)'},
  {id:'extra', name:'Act more extraverted', task:'In your conversations today, try being a bit more talkative, active and assertive.', src:'Jacques-Hamilton et al. (2019)'},
  {id:'deep', name:'One deeper conversation', task:'Have one conversation today that goes beyond small talk.', src:'Sun et al. (2020)'},
  {id:'affect', name:'Express affection', task:'Show affection to someone close: a hug, a kind message, or saying what you appreciate.', src:'Cheon & Kim (2026)'},
  {id:'sns', name:'Less social media', task:'Keep social media to 30 minutes or less today.', src:'Hunt et al. (2018)'},
  {id:'savor', name:'Savoring', task:'Pause for two minutes to fully enjoy one good moment today.', src:'Bryant & Veroff (2007)'},
  {id:'own', name:'My own practice', task:'', src:''}
];
const MOOD = [
  {k:'pa', name:'Positive feelings', hint:'happy, energetic, interested', hex:['#0b4f8a','#6aa8e0']},
  {k:'na', name:'Negative feelings', hint:'stressed, sad, irritated', hex:['#c1121f','#ff6b72']},
  {k:'sat', name:'Satisfied with life', hint:'overall, today', hex:['#10131a','#e8eaee']},
  {k:'tired', name:'Tired or drained', hint:'a possible cost', hex:['#8a8f98','#8a8f98'], dash:true}
];
const REL = [
  {k:'rsat', name:'Relationship satisfaction', hint:'with your partner or closest person', hex:['#4f86c6','#8fbbe8']},
  {k:'close', name:'Closeness', hint:'how close you felt today', hex:['#d9737a','#f0a2a7']}
];
const CONFLICT = ['None','Minor','Serious'];
const PRAC = ['None','A little','Some','A lot'];
const CSV_COLS = ['date','prac','pa','na','sat','tired','rsat','close','conflict','note'];

// ================= helpers =================
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = t => t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
const today = () => fmtDate(new Date());
const addDays = (s, n) => { const [y,m,d] = s.split('-').map(Number); return fmtDate(new Date(y, m-1, d+n)); };
const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
const hex = m => m.hex[dark() ? 1 : 0];
const mean = a => a.length ? a.reduce((x,y)=>x+y,0)/a.length : null;
const progOf = p => PROGS.find(x => x.id === p.prog) || PROGS[0];
const progName = p => (p.prog === 'own' ? (p.custom || 'My own practice') : progOf(p).name);
const ago = ts => { const s = (Date.now() - ts)/1000; if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s/60)+' min ago'; if (s < 86400) return Math.floor(s/3600)+' h ago'; return Math.floor(s/86400)+' d ago'; };
const csvCell = v => /[",\n]/.test(String(v ?? '')) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v ?? '');
function download(name, text){
  const url = URL.createObjectURL(new Blob(['﻿' + text], {type:'text/csv;charset=utf-8'}));
  const a = Object.assign(document.createElement('a'), {href:url, download:name});
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function seeded(seed){ let s = seed; return () => (s = (s*9301+49297) % 233280) / 233280; }
const clamp7 = v => Math.max(1, Math.min(7, Math.round(v)));

// ================= state =================
const DEFAULT_PROFILE = {name:'', prog:'grat', custom:'', rel:false, share:false};
let api = null;          // FirebaseApi or DemoApi
let me = null;           // {uid, email, name, instructor}
let profile = {...DEFAULT_PROFILE};
let entries = {};        // date -> entry (mine)
let sample = null;       // date -> entry, sample overlay, never saved
let pool = [];           // anonymous class data
let posts = [];          // [{id, ..., replies:[]}]
let unsub = [];
let cur = 'start';

// ================= Firebase backend =================
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const configured = !!(firebaseConfig && firebaseConfig.apiKey && !/^PASTE/.test(firebaseConfig.apiKey));
const instructorEmails = INSTRUCTOR_EMAILS.map(e => e.trim().toLowerCase());

async function makeFirebaseApi(){
  const [{initializeApp}, A, F] = await Promise.all([
    import(FB+'firebase-app.js'), import(FB+'firebase-auth.js'), import(FB+'firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let user = null;
  const isInstr = u => !!(u && u.emailVerified && instructorEmails.includes((u.email || '').toLowerCase()));
  return {
    kind: 'firebase',
    onAuth(cb){
      A.getRedirectResult(auth).catch(err => authError(err));
      A.onAuthStateChanged(auth, u => { user = u; cb(u ? {uid:u.uid, email:u.email, name:u.displayName || u.email, instructor:isInstr(u)} : null); });
    },
    async signIn(){
      const prov = new A.GoogleAuthProvider();
      prov.setCustomParameters({prompt:'select_account'});
      try { await A.signInWithPopup(auth, prov); }
      catch(err){ if (err && err.code === 'auth/popup-blocked') return A.signInWithRedirect(auth, prov); throw err; }
    },
    signOut(){ return A.signOut(auth); },
    async getProfile(){ const s = await F.getDoc(F.doc(db,'users',user.uid)); return s.exists() ? s.data() : null; },
    join(name, code){ return F.setDoc(F.doc(db,'users',user.uid), {...DEFAULT_PROFILE, name, email:user.email, code, updatedAt:Date.now()}); },
    createInstructorProfile(name){ return F.setDoc(F.doc(db,'users',user.uid), {...DEFAULT_PROFILE, name, email:user.email, code:'instructor', updatedAt:Date.now()}); },
    saveProfile(p){ return F.setDoc(F.doc(db,'users',user.uid), {prog:p.prog, custom:p.custom, rel:p.rel, share:p.share, updatedAt:Date.now()}, {merge:true}); },
    async loadEntries(){
      const q = await F.getDocs(F.collection(db,'users',user.uid,'entries'));
      const o = {}; q.forEach(d => { const v = d.data(); if (v && v.date) o[v.date] = v; }); return o;
    },
    saveEntry(e){ return F.setDoc(F.doc(db,'users',user.uid,'entries',e.date), e); },
    async setPool(data){ const r = F.doc(db,'pool',user.uid); if (data) await F.setDoc(r, data); else await F.deleteDoc(r); },
    watchPool(cb){ return F.onSnapshot(F.collection(db,'pool'), q => cb(q.docs.map(d => d.data())), () => cb([])); },
    watchPosts(cb){
      let ps = [], rs = [];
      const emit = () => cb(ps.map(p => ({...p, replies: rs.filter(r => r.pid === p.id).sort((a,b) => a.ts - b.ts)})));
      const u1 = F.onSnapshot(F.collection(db,'posts'), q => { ps = q.docs.map(d => ({id:d.id, ...d.data()})); emit(); }, () => cb([]));
      const u2 = F.onSnapshot(F.collectionGroup(db,'replies'), q => { rs = q.docs.map(d => ({id:d.id, pid:d.ref.parent.parent.id, ...d.data()})); emit(); }, () => {});
      return () => { u1(); u2(); };
    },
    addPost(p){ return F.addDoc(F.collection(db,'posts'), {...p, uid:user.uid, ts:Date.now()}); },
    addReply(pid, r){ return F.addDoc(F.collection(db,'posts',pid,'replies'), {...r, uid:user.uid, ts:Date.now()}); },
    async deletePost(pid){
      const rs = await F.getDocs(F.collection(db,'posts',pid,'replies'));
      await Promise.allSettled(rs.docs.map(d => F.deleteDoc(d.ref)));
      await F.deleteDoc(F.doc(db,'posts',pid));
    },
    deleteReply(pid, rid){ return F.deleteDoc(F.doc(db,'posts',pid,'replies',rid)); },
    updatePost(pid, patch){ return F.updateDoc(F.doc(db,'posts',pid), patch); },
    async listStudents(){ const q = await F.getDocs(F.collection(db,'users')); return q.docs.map(d => ({uid:d.id, ...d.data()})); },
    async listAllEntries(){ const q = await F.getDocs(F.collectionGroup(db,'entries')); return q.docs.map(d => ({uid:d.ref.parent.parent.id, ...d.data()})); }
  };
}

// ================= Demo backend (in memory, sample data) =================
function makeDemoApi(){
  const rnd = seeded(11);
  const ids = ['grat','kind','extra','deep','affect','sns','savor'];
  const eff = {grat:[.5,.1], kind:[.6,.2], extra:[.7,.6], deep:[.5,.3], affect:[.6,.1], sns:[.3,-.2], savor:[.4,0]};
  const notes = ['Felt good after writing it down.','Busy day, skipped it.','Long talk with my roommate.','Too tired to do much.','Helped a classmate with notes.','Stayed off Instagram until night.','Nice walk after class.',''];
  const students = [], all = [];
  for (let i = 0; i < 14; i++){
    const uid = 's'+i, prog = ids[i % ids.length], rel = i % 3 === 0;
    const n = String(i+1).padStart(2,'0');
    students.push({uid, name:'Sample student '+n, email:'student'+n+'@example.com', prog, custom:'', rel, share:i % 4 !== 3});
    const len = 8 + Math.floor(rnd()*7);
    for (let d = len; d >= 0; d--){
      if (rnd() < .12) continue;
      const prac = rnd() < .62 ? 1 + Math.floor(rnd()*3) : 0;
      const e = {date:addDays(today(), -d), prac,
        pa: clamp7(3.8 + (prac ? eff[prog][0]*prac/1.4 : 0) + (rnd()-.5)*2.2),
        na: clamp7(3.1 - (prac ? .4 : 0) + (rnd()-.5)*2),
        sat: clamp7(4 + (prac ? .3 : 0) + (rnd()-.5)*1.6),
        tired: clamp7(3.3 + (prac ? eff[prog][1]*prac : 0) + (rnd()-.5)*2),
        note: rnd() < .35 ? notes[Math.floor(rnd()*notes.length)] : '', ts: Date.now()};
      if (rel){ e.rsat = clamp7(4.7 + (prac ? .4 : 0) + (rnd()-.5)*2); e.close = clamp7(4.5 + (prac ? .5 : 0) + (rnd()-.5)*2); e.conflict = rnd() < .15 ? 1 : 0; }
      all.push({uid, ...e});
    }
  }
  const myEntries = {};
  const myProfile = {...DEFAULT_PROFILE, name:'You (demo)', email:'instructor (demo)'};
  const H = 3600e3;
  let ps = [
    {id:'p1', uid:'s2', name:'Sample student 03', anon:false, instructor:false, kind:'observation', prog:'extra', ts:Date.now()-20*H, pinned:false, answered:false,
      text:'On days I acted a lot more extraverted my positive feelings went up, but so did tiredness. The “A lot” bar is the most tiring one.'},
    {id:'p2', uid:'s5', name:null, anon:true, instructor:false, kind:'question', prog:'sns', ts:Date.now()-9*H, pinned:true, answered:true,
      text:'I only remember to check in on days I did my practice. Does that make my comparison unfair?'},
    {id:'p3', uid:'s8', name:'Sample student 09', anon:false, instructor:false, kind:'observation', prog:'kind', ts:Date.now()-4*H, pinned:false, answered:false,
      text:'Kindness helped my life satisfaction more than my mood. I did not expect that.'},
    {id:'p4', uid:'s11', name:null, anon:true, instructor:false, kind:'question', prog:'deep', ts:Date.now()-1.5*H, pinned:false, answered:false,
      text:'Why would the same practice work for some people and not for others?'}
  ];
  let rs = [
    {id:'r1', pid:'p2', uid:'me', name:'You (demo)', anon:false, instructor:true, ts:Date.now()-8*H,
      text:'Good catch. If you mostly log on practice days, the “other days” bar rests on very few days. Try to check in every day, even when you skip the practice.'},
    {id:'r2', pid:'p1', uid:'s4', name:'Sample student 05', anon:false, instructor:false, ts:Date.now()-18*H, text:'Same for me with deeper conversations. Good, but draining.'}
  ];
  const watchers = {posts:[], pool:[]};
  const emitPosts = () => { const v = ps.map(p => ({...p, replies: rs.filter(r => r.pid === p.id).sort((a,b) => a.ts - b.ts)})); watchers.posts.forEach(cb => cb(v)); };
  const poolData = () => {
    const out = students.filter(s => s.share).map(s => {
      const days = {}; all.filter(e => e.uid === s.uid).forEach(e => days[e.date] = {pa:e.pa, na:e.na, sat:e.sat, tired:e.tired, prac:e.prac});
      return {prog:s.prog, days};
    });
    if (myProfile.share && Object.keys(myEntries).length){
      const days = {}; Object.values(myEntries).forEach(e => days[e.date] = {pa:e.pa, na:e.na, sat:e.sat, tired:e.tired, prac:e.prac});
      out.push({prog:myProfile.prog, days});
    }
    return out;
  };
  const emitPool = () => { const v = poolData(); watchers.pool.forEach(cb => cb(v)); };
  let n = 100;
  const wait = () => new Promise(r => setTimeout(r, 120));
  return {
    kind: 'demo',
    async getProfile(){ return {...myProfile}; },
    async saveProfile(p){ await wait(); Object.assign(myProfile, {prog:p.prog, custom:p.custom, rel:p.rel, share:p.share}); },
    async loadEntries(){ return {...myEntries}; },
    async saveEntry(e){ await wait(); myEntries[e.date] = e; },
    async setPool(){ emitPool(); },
    watchPool(cb){ watchers.pool.push(cb); cb(poolData()); return () => {}; },
    watchPosts(cb){ watchers.posts.push(cb); emitPosts(); return () => {}; },
    async addPost(p){ await wait(); ps.push({...p, id:'p'+(n++), uid:'me', ts:Date.now(), pinned:false, answered:false}); emitPosts(); },
    async addReply(pid, r){ await wait(); rs.push({...r, id:'r'+(n++), pid, uid:'me', ts:Date.now()}); emitPosts(); },
    async deletePost(pid){ ps = ps.filter(p => p.id !== pid); rs = rs.filter(r => r.pid !== pid); emitPosts(); },
    async deleteReply(pid, rid){ rs = rs.filter(r => r.id !== rid); emitPosts(); },
    async updatePost(pid, patch){ const p = ps.find(x => x.id === pid); if (p) Object.assign(p, patch); emitPosts(); },
    async listStudents(){ return students.map(s => ({...s})).concat([{uid:'me', ...myProfile}]); },
    async listAllEntries(){ return all.concat(Object.values(myEntries).map(e => ({uid:'me', ...e}))); }
  };
}

// ================= sign-in flow =================
function authError(err){
  const code = err && err.code || '';
  const msg = code === 'auth/unauthorized-domain' ? 'This website address is not authorised in Firebase yet. Add it under Authentication → Settings → Authorized domains.'
    : code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' ? ''
    : 'Sign-in did not work. Please try again.' + (code ? ' (' + code + ')' : '');
  $('#startMsg').textContent = msg;
}

async function boot(){
  $('#foot').innerHTML = `${esc(COURSE_NAME)} · Your daily check-ins are visible only to you and your instructor. Posts on the Discussion tab are visible to the class.`;
  $('#demoStart').addEventListener('click', startDemo);
  if (!configured){
    $('#signin').disabled = true;
    $('#startMsg').textContent = 'This copy is not connected to Firebase yet (see README.md). You can still try the demo.';
    return;
  }
  try { api = await makeFirebaseApi(); }
  catch(e){ $('#startMsg').textContent = 'Could not load the sign-in service. Check your internet connection and reload.'; return; }
  $('#signin').addEventListener('click', async () => {
    $('#startMsg').textContent = 'Opening Google sign-in…';
    try { await api.signIn(); $('#startMsg').textContent = ''; } catch(err){ authError(err); }
  });
  api.onAuth(onUser);
}

async function onUser(u){
  if (api.kind !== 'firebase') return;
  unsub.forEach(f => f()); unsub = [];
  me = u;
  if (!u){ setHeader(); go('start'); return; }
  setHeader();
  $('#mode').textContent = 'Loading…';
  let p = null;
  try { p = await api.getProfile(); } catch(e){ /* not a member yet */ }
  if (!p && me.instructor){
    try { await api.createInstructorProfile(me.name); p = await api.getProfile(); } catch(e){ $('#mode').textContent = 'Instructor setup failed: check that your email is listed in firestore.rules.'; return; }
  }
  if (!p){ $('#mode').textContent = ''; $('#joinName').value = me.name || ''; go('join'); return; }
  enterApp(p);
}

$('#joinForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const name = $('#joinName').value.trim(), code = $('#joinCode').value.trim();
  if (!name || !code){ $('#joinMsg').textContent = 'Please fill in both fields.'; return; }
  $('#joinMsg').textContent = 'Joining…';
  try { await api.join(name, code); enterApp(await api.getProfile()); }
  catch(err){ $('#joinMsg').textContent = err && err.code === 'permission-denied' ? 'That class code did not work. Check it with your instructor.' : 'Could not join. Please try again.'; }
});

function startDemo(){
  unsub.forEach(f => f()); unsub = [];
  api = makeDemoApi();
  me = {uid:'me', email:'', name:'You (demo)', instructor:true};
  setHeader();
  enterApp({...DEFAULT_PROFILE, name:'You (demo)'});
}

async function enterApp(p){
  profile = {...DEFAULT_PROFILE, ...p};
  try { entries = await api.loadEntries(); } catch(e){ entries = {}; }
  $('#mode').textContent = api.kind === 'demo'
    ? 'Demo mode: sample class data in this browser tab only. Nothing is saved. You are viewing as the instructor.'
    : (me.instructor ? 'Signed in as instructor.' : 'Signed in. Your check-ins are saved to your account.');
  $('#tabs').hidden = false;
  $('#tabInstructor').hidden = !me.instructor;
  unsub.push(api.watchPool(v => { pool = v || []; if (cur === 'klass') renderClass(); }));
  unsub.push(api.watchPosts(v => { posts = v || []; boardChanged(); }));
  loadDraft();
  go('today');
}

function setHeader(){
  if (!me){ $('#who').innerHTML = ''; $('#tabs').hidden = true; $('#mode').textContent = ''; return; }
  $('#who').innerHTML = `<span>${esc(me.name)}${me.instructor ? ' · Instructor' : ''}</span><button type="button" id="signout">${api && api.kind === 'demo' ? 'Exit demo' : 'Sign out'}</button>`;
  $('#signout').addEventListener('click', async () => {
    if (api.kind === 'demo'){ location.reload(); return; }
    await api.signOut();
  });
}

// ================= check-in form =================
let draft = {};
const scaleHTML = (k, n, labels) => Array.from({length:n}, (_, i) =>
  `<button type="button" data-k="${k}" data-v="${labels ? i : i+1}" aria-pressed="false">${labels ? labels[i] : i+1}</button>`).join('');
const qHTML = m => `<div class="q"><span class="lab">${m.name} <span class="hint">${m.hint}</span></span><div class="scale">${scaleHTML(m.k,7)}</div><div class="ends"><span>Not at all</span><span>Extremely</span></div></div>`;
$('#moodqs').innerHTML = MOOD.map(qHTML).join('');
$('#relinner').innerHTML = REL.map(qHTML).join('') + `<div class="q"><span class="lab">Any conflict today?</span><div class="scale three">${scaleHTML('conflict',3,CONFLICT)}</div></div>`;
document.querySelector('.scale[data-k=prac]').innerHTML = scaleHTML('prac',4,PRAC);

$('#checkin').addEventListener('click', ev => {
  const b = ev.target.closest('.scale button'); if (!b) return;
  draft[b.dataset.k] = Number(b.dataset.v); paintDraft(); $('#saved').textContent = '';
});
function paintDraft(){
  document.querySelectorAll('#checkin .scale button').forEach(b => b.setAttribute('aria-pressed', String(draft[b.dataset.k] === Number(b.dataset.v))));
  $('#note').value = draft.note || '';
}
function loadDraft(){
  const d = $('#date').value; draft = {...(entries[d] || {})}; paintDraft();
  $('#saved').textContent = entries[d] ? 'Already logged. Saving will update it.' : '';
}
$('#date').addEventListener('change', loadDraft);
$('#checkin').addEventListener('submit', async ev => {
  ev.preventDefault();
  const need = ['prac','pa','na','sat','tired'].concat(profile.rel ? ['rsat','close','conflict'] : []);
  if (need.some(k => draft[k] == null)){ $('#saved').textContent = 'Please answer every question first.'; return; }
  const e = {date:$('#date').value, note:$('#note').value.trim(), ts:Date.now()};
  need.forEach(k => e[k] = draft[k]);
  $('#saved').textContent = 'Saving…';
  try { await api.saveEntry(e); entries[e.date] = e; $('#saved').textContent = 'Saved.'; syncPool(); }
  catch(err){ $('#saved').textContent = 'Could not save. Please try again.'; }
  renderAll();
});
async function syncPool(){
  try {
    if (!profile.share) return await api.setPool(null);
    const days = {};
    for (const e of Object.values(entries)) days[e.date] = {pa:e.pa, na:e.na, sat:e.sat, tired:e.tired, prac:e.prac};
    await api.setPool({prog:profile.prog, days});
  } catch(e){}
}

// ================= my data helpers =================
const data = () => sample || entries;
const sorted = obj => Object.values(obj).sort((a,b) => a.date < b.date ? -1 : 1);
function streak(){
  let n = 0, d = today(); const e = data();
  if (!e[d]) d = addDays(d, -1);
  while (e[d]){ n++; d = addDays(d, -1); }
  return n;
}

// ================= chart =================
function drawLines(svg, rows, series, opt = {}){
  const W = svg.clientWidth || 600, H = svg.clientHeight || (opt.mini ? 120 : 340);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!rows.length){ svg.innerHTML = ''; return; }
  const L = opt.mini ? 22 : 34, R = 24, T = 10, B = opt.mini ? 22 : 46;
  const n = rows.length, x = i => L + (n === 1 ? (W-L-R)/2 : i*(W-L-R)/(n-1)), y = v => T + (7-v)*(H-T-B)/6;
  const line = dark() ? '#2a2f38' : '#dfe2e7', mute = dark() ? '#9aa1ad' : '#5a606b';
  let g = '';
  for (let v = 1; v <= 7; v += opt.mini ? 3 : 1) g += `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="${line}"/><text x="${L-8}" y="${y(v)+4}" font-size="12" text-anchor="end" fill="${mute}">${v}</text>`;
  const step = Math.max(1, Math.ceil(n / (W/70)));
  rows.forEach((r,i) => { if (i % step === 0 || i === n-1) g += `<text x="${x(i)}" y="${H-B+16}" font-size="12" text-anchor="middle" fill="${mute}">${esc(r.date.slice(5).replace('-','/'))}</text>`; });
  if (!opt.mini) rows.forEach((r,i) => { if (r.prac > 0) g += `<circle cx="${x(i)}" cy="${H-B+30}" r="${2+r.prac*1.6}" fill="${dark() ? '#ff6b72' : '#c1121f'}"/>`; });
  for (const m of series){
    const pts = rows.map((r,i) => r[m.k] != null ? [x(i), y(r[m.k])] : null).filter(Boolean);
    if (!pts.length) continue;
    g += `<polyline fill="none" stroke="${hex(m)}" stroke-width="${opt.mini ? 2.5 : 3}" ${m.dash ? 'stroke-dasharray="6 5"' : ''} stroke-linejoin="round" stroke-linecap="round" points="${pts.map(p => p.join(',')).join(' ')}"/>`;
    if (!opt.mini) pts.forEach(p => g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${hex(m)}"/>`);
  }
  svg.innerHTML = g;
}

// ================= Today =================
function renderToday(){
  const p = progOf(profile);
  const task = p.id === 'own' ? 'Do your own practice today.' : p.task;
  $('#progcard').innerHTML = `<span class="small">Your practice</span><h2>${esc(progName(profile))}</h2><p style="margin:0">${esc(task)}</p>${p.src ? `<p class="small" style="margin:10px 0 0">Based on ${esc(p.src)}</p>` : ''}<p style="margin:12px 0 0"><button class="btn ghost tiny" type="button" data-go="setup">Change practice</button></p>`;
  const all = sorted(data());
  $('#nDays').textContent = all.length;
  $('#nPrac').textContent = all.filter(e => e.prac > 0).length;
  $('#streak').textContent = streak();
  $('#relqs').hidden = !profile.rel;
  drawLines($('#spark'), all.slice(-7), MOOD.slice(0,2), {mini:true});
  $('#sparkkey').innerHTML = all.length ? `<span style="color:${hex(MOOD[0])}">●</span> positive &nbsp; <span style="color:${hex(MOOD[1])}">●</span> negative${sample ? ' &nbsp; <span class="sample">sample data</span>' : ''}` : 'Your first check-in will appear here.';
}

// ================= Trends =================
const shown = new Set(['pa','na','sat','tired']);
function renderTrends(){
  const ser = MOOD.concat(profile.rel ? REL : []);
  $('#series').innerHTML = ser.map(m => `<button type="button" data-s="${m.k}" aria-pressed="${shown.has(m.k)}"><span class="dot" style="background:${hex(m)}"></span>${m.name}</button>`).join('');
  $('#trendSample').innerHTML = sample ? '<span class="sample">Showing sample data, not saved.</span>' : '';
  const rows = sorted(data());
  $('#trend').style.display = rows.length ? '' : 'none';
  $('#trendEmpty').hidden = !!rows.length;
  if (rows.length) drawLines($('#trend'), rows, ser.filter(m => shown.has(m.k)));
}
$('#series').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; const k = b.dataset.s; shown.has(k) ? shown.delete(k) : shown.add(k); renderTrends(); });

// ================= Insights =================
function renderInsights(){
  const rows = sorted(data());
  $('#insSample').innerHTML = sample ? '<span class="sample">Showing sample data, not saved.</span>' : '';
  if (rows.length < 4){ $('#cmp').innerHTML = '<div class="empty">Log at least four days, with and without practice, to see a comparison.</div>'; $('#dose').innerHTML = ''; return; }
  const on = rows.filter(r => r.prac > 0), off = rows.filter(r => !r.prac);
  const ms = MOOD.concat(profile.rel ? REL : []);
  const bar = (v, c, op) => v == null ? '<div class="small">no days yet</div>' : `<div class="bar" style="width:${(v/7*100).toFixed(1)}%;background:${c};opacity:${op}"></div>`;
  $('#cmp').innerHTML = '<div class="cmp">' + ms.map(m => {
    const a = mean(on.map(r => r[m.k]).filter(v => v != null)), b = mean(off.map(r => r[m.k]).filter(v => v != null));
    return `<div class="name">${m.name}</div>
      <span class="sub">practice days</span>${bar(a, hex(m), 1)}<span class="v">${a == null ? '–' : a.toFixed(1)}</span>
      <span class="sub">other days</span>${bar(b, hex(m), .35)}<span class="v">${b == null ? '–' : b.toFixed(1)}</span>`;
  }).join('') + '</div>';
  $('#dose').innerHTML = PRAC.map((lab, i) => {
    const d = rows.filter(r => (r.prac || 0) === i);
    const pa = mean(d.map(r => r.pa)), ti = mean(d.map(r => r.tired));
    const h = v => v == null ? 0 : (v/7*100).toFixed(1);
    return `<div><div class="col" title="${lab}"><div style="height:${h(pa)}%;background:${hex(MOOD[0])}"></div><div style="height:${h(ti)}%;background:#8a8f98"></div></div><p><b>${lab}</b><br><span class="small">${d.length} days${pa == null ? '' : ` · ${pa.toFixed(1)} / ${ti.toFixed(1)}`}</span></p></div>`;
  }).join('');
}

// ================= Discussion board =================
let boardFilter = 'all', postKind = 'observation', boardPending = false;
$('#postForm .seg').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  postKind = b.dataset.kind;
  document.querySelectorAll('#postForm .seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  $('#postText').placeholder = postKind === 'question' ? 'e.g., Why do my practice days and other days look the same?' : 'e.g., On days I practised a lot, I felt happier but also more tired. Has anyone else seen this?';
});
$('#postForm').addEventListener('submit', async ev => {
  ev.preventDefault();
  const text = $('#postText').value.trim();
  if (!text){ $('#postMsg').textContent = 'Write something first.'; return; }
  const anon = $('#postAnon').checked;
  $('#postMsg').textContent = 'Posting…';
  try {
    await api.addPost({kind:postKind, text, anon, name: anon ? null : (profile.name || me.name), instructor: !!me.instructor, prog: profile.prog, pinned:false, answered:false});
    $('#postText').value = ''; $('#postAnon').checked = false; $('#postMsg').textContent = 'Posted.';
  } catch(e){ $('#postMsg').textContent = 'Could not post. Please try again.'; }
});
$('#boardFilter').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b) return;
  boardFilter = b.dataset.f;
  document.querySelectorAll('#boardFilter button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderBoard();
});

let nameByUid = {};   // instructor only: who wrote anonymous posts
function author(x){
  if (!x.anon) return esc(x.name || 'Student');
  if (me.instructor && nameByUid[x.uid]) return `Anonymous <span class="small">(${esc(nameByUid[x.uid])}, only you see this)</span>`;
  return x.uid === me.uid ? 'Anonymous (you)' : 'Anonymous';
}
function renderBoard(){
  boardPending = false;
  const list = posts.filter(p => boardFilter === 'all' || p.kind === boardFilter)
    .sort((a,b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts);
  if (!list.length){ $('#posts').innerHTML = '<div class="empty">No posts yet. Start the conversation.</div>'; return; }
  $('#posts').innerHTML = list.map(p => {
    const mine = p.uid === me.uid, canMod = me.instructor;
    const tags = [`<span class="tag ${p.kind === 'question' ? 'q' : 'o'}">${p.kind === 'question' ? 'Question' : 'Observation'}</span>`];
    if (p.instructor) tags.push('<span class="tag i">Instructor</span>');
    if (p.pinned) tags.push('<span class="tag i">Pinned</span>');
    if (p.answered) tags.push('<span class="tag a">Answered</span>');
    const acts = [];
    if (canMod) acts.push(`<button class="btn ghost tiny" data-act="pin" data-pid="${p.id}">${p.pinned ? 'Unpin' : 'Pin'}</button>`);
    if (canMod && p.kind === 'question') acts.push(`<button class="btn ghost tiny" data-act="answered" data-pid="${p.id}">${p.answered ? 'Mark unanswered' : 'Mark answered'}</button>`);
    if (mine || canMod) acts.push(`<button class="btn ghost tiny" data-act="del" data-pid="${p.id}">Delete</button>`);
    const reps = p.replies.map(r => `<div class="reply"><div class="meta"><b>${author(r)}</b>${r.instructor ? '<span class="tag i">Instructor</span>' : ''}<span>${ago(r.ts)}</span>${(r.uid === me.uid || canMod) ? `<button class="btn ghost tiny" data-act="delr" data-pid="${p.id}" data-rid="${r.id}">Delete</button>` : ''}</div><p>${esc(r.text)}</p></div>`).join('');
    return `<article class="post${p.pinned ? ' pinned' : ''}">
      <div class="meta">${tags.join('')}<b>${author(p)}</b><span>${ago(p.ts)}</span>${p.prog ? `<span>· ${esc(progOf(p).name)}</span>` : ''}</div>
      <p class="text">${esc(p.text)}</p>
      <div class="row">${acts.join('')}</div>
      <div class="replies">${reps}
        <form class="replyform" data-pid="${p.id}"><input type="text" maxlength="1000" placeholder="Reply…" aria-label="Reply"><label class="inline"><input type="checkbox"> anon</label><button class="btn tiny" type="submit">Reply</button></form>
      </div></article>`;
  }).join('');
}
function boardChanged(){
  if (cur !== 'board') return;
  const a = document.activeElement;
  if (a && a.closest('#posts') && a.value) boardPending = true; else renderBoard();
}
$('#posts').addEventListener('focusout', () => setTimeout(() => { if (boardPending && !(document.activeElement && document.activeElement.closest('#posts .replyform'))) renderBoard(); }, 250));
$('#posts').addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b) return;
  const pid = b.dataset.pid, p = posts.find(x => x.id === pid);
  try {
    if (b.dataset.act === 'pin') await api.updatePost(pid, {pinned: !p.pinned});
    if (b.dataset.act === 'answered') await api.updatePost(pid, {answered: !p.answered});
    if (b.dataset.act === 'del' && confirmDelete(b)) await api.deletePost(pid);
    if (b.dataset.act === 'delr' && confirmDelete(b)) await api.deleteReply(pid, b.dataset.rid);
  } catch(e){ b.textContent = 'Failed'; }
});
// two-step delete without browser dialogs
function confirmDelete(b){
  if (b.dataset.armed) return true;
  b.dataset.armed = '1'; b.textContent = 'Click again to delete';
  setTimeout(() => { if (b.isConnected){ delete b.dataset.armed; b.textContent = 'Delete'; } }, 3000);
  return false;
}
$('#posts').addEventListener('submit', async ev => {
  const f = ev.target.closest('.replyform'); if (!f) return;
  ev.preventDefault();
  const inp = f.querySelector('input[type=text]'), anon = f.querySelector('input[type=checkbox]').checked, text = inp.value.trim();
  if (!text) return;
  inp.value = '';
  try { await api.addReply(f.dataset.pid, {text, anon, name: anon ? null : (profile.name || me.name), instructor: !!me.instructor}); }
  catch(e){ inp.value = text; inp.placeholder = 'Could not send. Try again.'; }
  renderBoard();
});

// ================= Class (anonymous) =================
function renderClass(){
  const people = pool;
  $('#klassInfo').innerHTML = (api.kind === 'demo' ? '<span class="sample">Sample class, made up for demonstration.</span> ' : '') +
    `${people.length} student${people.length === 1 ? '' : 's'} sharing anonymously. You can join or leave under My practice.`;
  if (!people.length){ $('#klassBody').innerHTML = '<div class="empty">No one is sharing yet.</div>'; return; }
  const by = {};
  for (const p of people){
    const days = Object.values(p.days || {}).filter(d => d && typeof d.pa === 'number');
    const on = days.filter(d => d.prac > 0), off = days.filter(d => !d.prac);
    const diff = k => (on.length && off.length) ? mean(on.map(d => d[k])) - mean(off.map(d => d[k])) : null;
    const id = PROGS.some(x => x.id === p.prog) ? p.prog : 'own';
    (by[id] = by[id] || []).push({pa:diff('pa'), tired:diff('tired')});
  }
  const rows = Object.entries(by).map(([id, arr]) => ({name:progOf({prog:id}).name, n:arr.length,
    pa: mean(arr.map(a => a.pa).filter(v => v != null)), ti: mean(arr.map(a => a.tired).filter(v => v != null))}))
    .sort((a,b) => (b.pa ?? -9) - (a.pa ?? -9));
  const w = v => v == null ? 0 : Math.min(50, Math.abs(v)/2*50);
  const bar = (v, c) => `<div class="diverge"><div class="bar" style="${v >= 0 ? 'left:50%' : 'right:50%'};width:${w(v)}%;background:${c}"></div></div>`;
  const fmt = v => v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2);
  $('#klassBody').innerHTML = `<p class="small">Bars show how much higher (right) or lower (left) each score was on practice days than on other days, averaged across students choosing that practice.</p>
    <div class="cmp" style="grid-template-columns:minmax(0,12em) minmax(0,1fr) 3.6em">${rows.map(r => `
      <div class="name">${esc(r.name)} <span class="small">(${r.n} student${r.n === 1 ? '' : 's'})</span></div>
      <span class="sub">positive feelings</span>${bar(r.pa, hex(MOOD[0]))}<span class="v">${fmt(r.pa)}</span>
      <span class="sub">tiredness</span>${bar(r.ti, '#8a8f98')}<span class="v">${fmt(r.ti)}</span>`).join('')}</div>
    <p class="note">Discussion: Which practices raised positive feelings the most? Which ones came with a cost? Why might the same practice work differently for different people? Post your answer on the Discussion tab.</p>`;
}

// ================= My practice =================
function renderSetup(){
  $('#progs').innerHTML = PROGS.map(p => `<button type="button" data-p="${p.id}" aria-pressed="${profile.prog === p.id}"><b>${p.name}</b><span>${p.id === 'own' ? 'Design your own and test it.' : esc(p.task)}</span></button>`).join('');
  $('#customBox').hidden = profile.prog !== 'own';
  $('#custom').value = profile.custom || '';
  $('#optRel').checked = !!profile.rel;
  $('#optShare').checked = !!profile.share;
  $('#demoFill').hidden = !!sample; $('#demoClear').hidden = !sample;
}
$('#progs').addEventListener('click', ev => { const b = ev.target.closest('button'); if (!b) return; profile.prog = b.dataset.p; renderSetup(); $('#setupSaved').textContent = 'Not saved yet.'; });
$('#saveSetup').addEventListener('click', async () => {
  profile.custom = $('#custom').value.trim(); profile.rel = $('#optRel').checked; profile.share = $('#optShare').checked;
  $('#setupSaved').textContent = 'Saving…';
  try { await api.saveProfile(profile); await syncPool(); $('#setupSaved').textContent = 'Saved.'; }
  catch(e){ $('#setupSaved').textContent = 'Could not save. Please try again.'; }
  renderAll();
});
$('#demoFill').addEventListener('click', () => {
  sample = {}; const rnd = seeded(3);
  for (let i = 20; i >= 0; i--){
    const date = addDays(today(), -i), prac = rnd() < .65 ? 1 + Math.floor(rnd()*3) : 0;
    sample[date] = {date, prac, pa: clamp7(3.6 + (prac ? .7 + .3*Math.min(prac,2) : 0) + (rnd()-.5)*2), na: clamp7(3.2 - (prac ? .5 : 0) + (rnd()-.5)*2),
      sat: clamp7(4 + (prac ? .4 : 0) + (rnd()-.5)*1.6), tired: clamp7(3 + (prac === 3 ? 1.6 : prac ? .2 : 0) + (rnd()-.5)*1.6),
      rsat: clamp7(4.6 + (prac ? .4 : 0) + (rnd()-.5)*2), close: clamp7(4.4 + (prac ? .6 : 0) + (rnd()-.5)*2), conflict: rnd() < .15 ? 1 : 0, note:''};
  }
  $('#dataMsg').textContent = 'Sample data is showing in your own views. It is not saved, and your real check-ins are untouched.';
  renderAll();
});
$('#demoClear').addEventListener('click', () => { sample = null; $('#dataMsg').textContent = 'Sample data removed.'; renderAll(); });
$('#dlMine').addEventListener('click', () => {
  const rows = sorted(entries);
  if (!rows.length){ $('#dataMsg').textContent = 'No saved check-ins yet.'; return; }
  download('my-checkins.csv', [CSV_COLS.join(',')].concat(rows.map(e => CSV_COLS.map(c => csvCell(e[c])).join(','))).join('\n'));
  $('#dataMsg').textContent = `Downloaded ${rows.length} days.`;
});

// ================= Instructor =================
let insStudents = [], insEntries = [], insSel = null;
async function loadInstructor(){
  $('#insInfo').textContent = 'Loading…';
  try {
    [insStudents, insEntries] = await Promise.all([api.listStudents(), api.listAllEntries()]);
    nameByUid = Object.fromEntries(insStudents.map(s => [s.uid, s.name || s.email]));
    $('#insInfo').innerHTML = (api.kind === 'demo' ? '<span class="sample">Sample class, made up for demonstration.</span> ' : '') +
      'Only instructor accounts can see this page. Click a row to see that student’s chart and notes.';
  } catch(e){
    $('#insInfo').textContent = 'Could not load class data. Check that your email is listed as instructor in firestore.rules.';
    insStudents = []; insEntries = [];
  }
  renderInstructor();
  if (cur === 'board') renderBoard();
}
function studentRows(){
  return insStudents.map(s => {
    const es = insEntries.filter(e => e.uid === s.uid).sort((a,b) => a.date < b.date ? -1 : 1);
    const on = es.filter(e => e.prac > 0), off = es.filter(e => !e.prac);
    const paDiff = on.length && off.length ? mean(on.map(e => e.pa)) - mean(off.map(e => e.pa)) : null;
    return {s, es, days:es.length, prac:on.length, last: es.length ? es[es.length-1].date : '', pa: mean(es.map(e => e.pa)), tired: mean(es.map(e => e.tired)), paDiff};
  }).sort((a,b) => (a.s.name || '').localeCompare(b.s.name || ''));
}
function renderInstructor(){
  const rows = studentRows();
  const recent = addDays(today(), -2);
  const stat = (v, l) => `<div><div class="stat">${v}</div><div class="small">${l}</div></div>`;
  $('#insStats').innerHTML = stat(rows.length, 'students joined') + stat(rows.filter(r => r.last >= recent).length, 'active in last 3 days') +
    stat(insEntries.length, 'check-ins') + stat(posts.length, 'posts');
  const f = v => v == null ? '–' : v.toFixed(1);
  const fd = v => v == null ? '–' : (v > 0 ? '+' : '') + v.toFixed(2);
  $('#insTable').innerHTML = `<thead><tr><th>Student</th><th>Email</th><th>Practice</th><th>Days</th><th>Practice days</th><th>Last check-in</th><th>Mean PA</th><th>Mean tired</th><th>PA: practice − other</th></tr></thead><tbody>` +
    (rows.length ? rows.map(r => `<tr class="click${insSel === r.s.uid ? ' sel' : ''}" data-uid="${esc(r.s.uid)}" tabindex="0">
      <td data-l="Student"><b>${esc(r.s.name || '–')}</b></td><td data-l="Email">${esc(r.s.email || '')}</td><td data-l="Practice">${esc(progName(r.s))}</td>
      <td data-l="Days">${r.days}</td><td data-l="Practice days">${r.prac}</td><td data-l="Last check-in">${r.last || '–'}</td>
      <td data-l="Mean PA">${f(r.pa)}</td><td data-l="Mean tired">${f(r.tired)}</td><td data-l="PA diff">${fd(r.paDiff)}</td></tr>`).join('')
    : '<tr><td colspan="9">No students have joined yet. Share the site link and the class code.</td></tr>') + '</tbody>';
  renderInsDetail();
}
function renderInsDetail(){
  const r = studentRows().find(x => x.s.uid === insSel);
  $('#insDetail').hidden = !r;
  if (!r) return;
  $('#insName').textContent = `${r.s.name || r.s.email} · ${progName(r.s)}`;
  const ser = MOOD.concat(r.s.rel ? REL : []);
  $('#insChart').style.display = r.es.length ? '' : 'none';
  if (r.es.length) drawLines($('#insChart'), r.es, ser);
  const key = ser.map(m => `<span style="color:${hex(m)}">●</span> ${m.name}`).join(' &nbsp; ');
  const notes = r.es.filter(e => e.note).slice().reverse();
  $('#insNotes').innerHTML = `<p class="small">${r.es.length ? key + ' &nbsp; <span style="color:var(--red)">●</span> practice day' : 'No check-ins yet.'}</p>` +
    (notes.length ? '<h3 class="h3">Notes</h3>' + notes.map(e => `<p><b>${esc(e.date)}</b> · ${esc(PRAC[e.prac] || '')} · ${esc(e.note)}</p>`).join('') : '');
}
$('#insTable').addEventListener('click', ev => { const tr = ev.target.closest('tr[data-uid]'); if (!tr) return; insSel = insSel === tr.dataset.uid ? null : tr.dataset.uid; renderInstructor(); if (insSel) $('#insDetail').scrollIntoView({behavior:'smooth', block:'nearest'}); });
$('#insTable').addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' '){ const tr = ev.target.closest('tr[data-uid]'); if (tr){ ev.preventDefault(); tr.click(); } } });
$('#insRefresh').addEventListener('click', loadInstructor);
$('#dlAll').addEventListener('click', () => {
  const by = Object.fromEntries(insStudents.map(s => [s.uid, s]));
  const cols = ['name','email','practice'].concat(CSV_COLS);
  const lines = insEntries.slice().sort((a,b) => (by[a.uid]?.name || '').localeCompare(by[b.uid]?.name || '') || (a.date < b.date ? -1 : 1))
    .map(e => { const s = by[e.uid] || {}; return [s.name, s.email, progName(s)].concat(CSV_COLS.map(c => e[c])).map(csvCell).join(','); });
  download('class-checkins-' + today() + '.csv', [cols.join(',')].concat(lines).join('\n'));
});

// ================= navigation =================
function go(v){
  if (v === 'instructor' && !(me && me.instructor)) v = 'today';
  cur = v;
  document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === v)));
  document.querySelectorAll('section.view').forEach(s => s.classList.toggle('on', s.id === 'v-'+v));
  if (v === 'instructor') loadInstructor();
  else if (v === 'board' && me && me.instructor && !insStudents.length) loadInstructor();
  renderAll();
}
$('#tabs').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) go(b.dataset.v); });
document.addEventListener('click', ev => { const b = ev.target.closest('[data-go]'); if (b) go(b.dataset.go); });

function renderAll(){
  if (!me || !api) return;
  if (cur === 'today') renderToday();
  if (cur === 'trends') renderTrends();
  if (cur === 'insights') renderInsights();
  if (cur === 'board') renderBoard();
  if (cur === 'klass') renderClass();
  if (cur === 'setup') renderSetup();
  if (cur === 'instructor') renderInsDetail();
}
let lastW = 0;
new ResizeObserver(() => { const w = document.body.clientWidth; if (w !== lastW){ lastW = w; if (cur !== 'board') renderAll(); } }).observe(document.body);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderAll);

$('#date').value = today();
$('#date').max = today();
boot();
