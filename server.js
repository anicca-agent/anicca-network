'use strict';
const http = require('http');
const crypto = require('crypto');
const { Pool } = require('pg');

const PORT = process.env.PORT || 3000;
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL && !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined });
const q = (s, p) => pool.query(s, p);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
const check = (pw, h) => { const [s, x] = h.split(':'); const y = hash(pw, s).split(':')[1]; return crypto.timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(y, 'hex')); };

const SEED_JOBS = [
  ['Anicca paid behavior interview study (1 hour)', 'Anicca is the first buyer. A one-hour AI-led interview about how you make judgments and decisions. Your interview becomes training data only for the uses you consent to, one by one. Compensation: payment is planned but the amount and payout method are not set yet, and nothing is paid through this site today. Apply only if you accept that.', null, 'anicca-study', null],
  ['Japanese AI response evaluation specialist (OpenTrain)', 'Third-party listing. Rate AI answers in Japanese. Japan eligible. Apply on the OpenTrain page.', 30, 'external', 'https://www.opentrain.ai/jobs/japanese-ai-evaluation-specialist-us-japan--cmw3tv2a800h108lgratacs7f/'],
  ['Japanese language expert, AI training (OpenTrain)', 'Third-party listing. Japanese/English transcription and translation for AI training. Japan eligible. Apply on the OpenTrain page.', 30, 'external', 'https://www.opentrain.ai/jobs/japanese-language-expert-ai-training--cmr0f7894003mgf3lkxr5gjrp/'],
  ['Japanese AI response evaluation specialist, translation experience (OpenTrain)', 'Third-party listing. Needs translation or localization experience. Japan eligible. Apply on the OpenTrain page.', 25, 'external', 'https://www.opentrain.ai/jobs/japanese-ai-response-evaluation-specialist--cmrd8uptd000inj3l6txxspft/'],
  ['Japanese speaking transcription, long term (OpenTrain)', 'Third-party listing. Japan residents only, about 1 hour a day. Apply on the OpenTrain page.', 15, 'external', 'https://www.opentrain.ai/jobs/japanese-speaking-transcription-japan-long-term-1-hr-day-flex-schedule--1770271983373x806927527752761300/'],
];
const QUESTIONS = [
  'Tell me about your professional background and the field you know best.',
  'Describe a hard decision you made at work in the last year. What options did you have?',
  'Why did you choose that option over the others? What would have changed your mind?',
  'Tell me about a time you were wrong. How did you find out?',
  'How do you judge whether a source or a colleague is reliable?',
  'Walk me through how you would explain your field to a smart newcomer.',
  'What do beginners in your field most often get wrong, and why?',
  'Describe a situation where two good rules in your work conflicted.',
  'How do you decide when something is good enough to ship or submit?',
  'Tell me about someone whose judgment you trust. What do they do differently?',
  'What do you do when you are tired or rushed that you would not do otherwise?',
  'Looking back at this interview, which of your answers do you least trust, and why?',
];
const FOLLOWUPS = [
  'Can you give a concrete example of that?',
  'What was the alternative you rejected, and what made it worse?',
  'What did you feel or notice at the moment you decided?',
  'How would a colleague who disagrees describe it?',
  'What would you do differently now?',
];

async function init() {
  await q(`create table if not exists users(id serial primary key,email text unique not null,pw text not null,role text not null default 'worker',name text default '',country text default '',skills text default '',bio text default '',kyc text not null default 'none',kyc_doc text,kyc_note text default '',consent_interview bool default false,consent_training bool default false,consent_labs bool default false,created_at timestamptz default now())`);
  await q(`create table if not exists sessions(token text primary key,user_id int references users(id),created_at timestamptz default now())`);
  await q(`create table if not exists jobs(id serial primary key,title text not null,descr text,rate int,kind text,open bool default true,url text)`);
  await q(`create table if not exists applications(id serial primary key,user_id int references users(id),job_id int references jobs(id),note text default '',status text default 'applied',created_at timestamptz default now(),unique(user_id,job_id))`);
  await q(`create table if not exists interviews(id serial primary key,user_id int references users(id),started_at timestamptz default now(),ended_at timestamptz,q_index int default 0,followed bool default false)`);
  await q(`create table if not exists turns(id serial primary key,interview_id int references interviews(id),speaker text,text text,created_at timestamptz default now())`);
  const n = (await q('select count(*) from jobs')).rows[0].count;
  if (+n === 0) for (const j of SEED_JOBS) await q('insert into jobs(title,descr,rate,kind,url) values($1,$2,$3,$4,$5)', j);
  for (const [email, envName, role] of [[process.env.ADMIN_EMAIL, 'ADMIN_PASSWORD', 'admin'], [process.env.BUYER_EMAIL, 'BUYER_PASSWORD', 'buyer']]) {
    if (email && process.env[envName]) await q('insert into users(email,pw,role,name) values($1,$2,$3,$4) on conflict(email) do update set pw=excluded.pw, role=excluded.role', [email.toLowerCase(), hash(process.env[envName]), role, role]);
  }
}

function parseCookies(req) { const o = {}; (req.headers.cookie || '').split(';').forEach(c => { const i = c.indexOf('='); if (i > 0) o[c.slice(0, i).trim()] = c.slice(i + 1).trim(); }); return o; }
async function getUser(req) {
  const t = parseCookies(req).sid; if (!t) return null;
  const r = await q('select u.* from sessions s join users u on u.id=s.user_id where s.token=$1', [t]);
  return r.rows[0] || null;
}
function readBody(req, limit = 4e6) {
  return new Promise((res, rej) => { let b = ''; req.on('data', d => { b += d; if (b.length > limit) { rej(new Error('too large')); req.destroy(); } }); req.on('end', () => { const o = {}; new URLSearchParams(b).forEach((v, k) => { o[k] = v; }); res(o); }); });
}

const CSS = `body{font:16px/1.5 system-ui,sans-serif;margin:0;background:#f6f4ef;color:#1c1c1c}main{max-width:820px;margin:0 auto;padding:16px}header{background:#fff;border-bottom:1px solid #ddd}header div{max-width:820px;margin:0 auto;padding:12px 16px;display:flex;flex-wrap:wrap;gap:14px;align-items:center}header a{color:#1c1c1c;text-decoration:none}header .b{font-weight:700;margin-right:auto}.card{background:#fff;border:1px solid #e2ded3;border-radius:10px;padding:16px;margin:12px 0}input,textarea,select{font:inherit;width:100%;box-sizing:border-box;padding:10px;border:1px solid #bbb;border-radius:8px;margin:4px 0 10px}button,.btn{font:inherit;background:#1c1c1c;color:#fff;border:0;border-radius:8px;padding:10px 16px;cursor:pointer;text-decoration:none;display:inline-block}.sec{background:#fff;color:#1c1c1c;border:1px solid #999}.muted{color:#666;font-size:14px}.err{color:#a00}.ok{color:#075}.tag{font-size:12px;border:1px solid #aaa;border-radius:20px;padding:1px 8px}pre{white-space:pre-wrap}`;
function page(user, title, body) {
  const nav = user ? `<a href="/jobs">Jobs</a><a href="/profile">Profile</a><a href="/kyc">ID check</a><a href="/interview">Interview</a>${user.role === 'buyer' || user.role === 'admin' ? '<a href="/hub">Data hub</a>' : ''}${user.role === 'admin' ? '<a href="/admin">Admin</a>' : ''}<form method="post" action="/logout" style="margin:0"><button class="sec" style="padding:4px 10px">Log out</button></form>` : `<a href="/jobs">Jobs</a><a href="/login">Log in</a><a href="/signup">Sign up</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Anicca Expert Network</title><style>${CSS}</style></head><body><header><div><a class="b" href="/">Anicca Expert Network</a>${nav}</div></header><main>${body}</main></body></html>`;
}
const send = (res, code, html, headers = {}) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', ...headers }); res.end(html); };
const redirect = (res, to, headers = {}) => { res.writeHead(303, { location: to, ...headers }); res.end(); };

const kycLabel = { none: 'Not started', pending: 'Submitted, waiting for review', approved: 'Approved', rejected: 'Rejected' };

async function route(req, res) {
  const url = new URL(req.url, 'http://x'); const p = url.pathname; const m = req.method;
  const user = await getUser(req);
  const need = () => { if (!user) { redirect(res, '/login'); return false; } return true; };

  if (p === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (p === '/' && m === 'GET') {
    return send(res, 200, page(user, 'Home', `<h1>Expert work for AI</h1><p>Apply to roles, pass an identity check, take a one-hour AI interview, and get paid for expert work. Your data is only used for the purposes you consent to, one by one.</p><p><a class="btn" href="/jobs">See open roles</a> ${user ? '' : '<a class="btn sec" href="/signup">Create account</a>'}</p><div class="card muted">Early version. Anicca's own study is the only role you apply for here. Other listings are third-party pages we link to. No payments are made through this site yet.</div>`));
  }
  if (p === '/signup' && m === 'GET') return send(res, 200, page(user, 'Sign up', `<h1>Create account</h1><form method="post" class="card"><label>Email<input name="email" type="email" required></label><label>Password (8+ characters)<input name="pw" type="password" minlength="8" required></label><button>Sign up</button></form>`));
  if (p === '/signup' && m === 'POST') {
    const b = await readBody(req); const email = (b.email || '').toLowerCase().trim();
    if (!/.+@.+\..+/.test(email) || (b.pw || '').length < 8) return send(res, 400, page(user, 'Sign up', '<p class="err">Enter a valid email and a password of 8+ characters.</p><a href="/signup">Back</a>'));
    try { const r = await q("insert into users(email,pw) values($1,$2) returning id", [email, hash(b.pw)]); const t = crypto.randomBytes(24).toString('hex'); await q('insert into sessions values($1,$2)', [t, r.rows[0].id]); return redirect(res, '/profile', { 'set-cookie': `sid=${t}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=2592000` }); }
    catch (e) { return send(res, 400, page(user, 'Sign up', '<p class="err">That email is already registered.</p><a href="/login">Log in</a>')); }
  }
  if (p === '/login' && m === 'GET') return send(res, 200, page(user, 'Log in', `<h1>Log in</h1><form method="post" class="card"><label>Email<input name="email" type="email" required></label><label>Password<input name="pw" type="password" required></label><button>Log in</button></form>`));
  if (p === '/login' && m === 'POST') {
    const b = await readBody(req); const r = await q('select * from users where email=$1', [(b.email || '').toLowerCase().trim()]);
    if (!r.rows[0] || !check(b.pw || '', r.rows[0].pw)) return send(res, 401, page(user, 'Log in', '<p class="err">Wrong email or password.</p><a href="/login">Try again</a>'));
    const t = crypto.randomBytes(24).toString('hex'); await q('insert into sessions values($1,$2)', [t, r.rows[0].id]);
    return redirect(res, '/jobs', { 'set-cookie': `sid=${t}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=2592000` });
  }
  if (p === '/logout' && m === 'POST') { const t = parseCookies(req).sid; if (t) await q('delete from sessions where token=$1', [t]); return redirect(res, '/', { 'set-cookie': 'sid=; Path=/; Max-Age=0' }); }

  if (p === '/jobs' && m === 'GET') {
    const jobs = (await q('select * from jobs where open order by id')).rows;
    const mine = user ? new Set((await q('select job_id from applications where user_id=$1', [user.id])).rows.map(r => r.job_id)) : new Set();
    return send(res, 200, page(user, 'Jobs', `<h1>Open roles</h1>${jobs.map(j => `<div class="card"><b>${esc(j.title)}</b> <span class="tag">${esc(j.kind)}</span><div>${esc(j.descr)}</div><div class="muted">${j.rate ? '$' + j.rate + '/h as listed by the third party' : 'Compensation not set yet'}</div>${j.url ? `<a class="btn" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Open listing (leaves this site)</a>` : mine.has(j.id) ? '<span class="ok">Applied</span>' : `<a class="btn" href="/apply/${j.id}">Apply</a>`}</div>`).join('')}`));
  }
  let mm;
  if ((mm = p.match(/^\/apply\/(\d+)$/))) {
    if (!need()) return;
    const job = (await q('select * from jobs where id=$1 and open and url is null', [mm[1]])).rows[0]; if (!job) return send(res, 404, page(user, '404', 'No such role.'));
    if (m === 'GET') return send(res, 200, page(user, 'Apply', `<h1>Apply: ${esc(job.title)}</h1><form method="post" class="card"><label>Why are you a fit? (a few sentences)<textarea name="note" rows="5" required></textarea></label><button>Submit application</button></form>${user.name ? '' : '<p class="muted">Tip: fill in your <a href="/profile">profile</a> first.</p>'}`));
    const b = await readBody(req);
    await q('insert into applications(user_id,job_id,note) values($1,$2,$3) on conflict do nothing', [user.id, job.id, (b.note || '').slice(0, 3000)]);
    return send(res, 200, page(user, 'Applied', `<h1>Application received</h1><p>Next: <a href="/kyc">identity check</a>, then the <a href="/interview">interview</a>.</p>`));
  }
  if (p === '/profile') {
    if (!need()) return;
    if (m === 'POST') { const b = await readBody(req); await q('update users set name=$1,country=$2,skills=$3,bio=$4 where id=$5', [(b.name || '').slice(0, 100), (b.country || '').slice(0, 60), (b.skills || '').slice(0, 300), (b.bio || '').slice(0, 2000), user.id]); return redirect(res, '/profile?saved=1'); }
    const apps = (await q('select j.title,a.status from applications a join jobs j on j.id=a.job_id where a.user_id=$1', [user.id])).rows;
    return send(res, 200, page(user, 'Profile', `<h1>Your profile</h1>${url.searchParams.get('saved') ? '<p class="ok">Saved.</p>' : ''}<form method="post" class="card"><label>Name<input name="name" value="${esc(user.name)}"></label><label>Country<input name="country" value="${esc(user.country)}"></label><label>Skills (comma separated)<input name="skills" value="${esc(user.skills)}"></label><label>Bio<textarea name="bio" rows="4">${esc(user.bio)}</textarea></label><button>Save</button></form><div class="card"><b>Identity check:</b> ${kycLabel[user.kyc]}<br><b>Applications:</b> ${apps.length ? apps.map(a => esc(a.title) + ' (' + esc(a.status) + ')').join(', ') : 'none yet'}</div>`));
  }
  if (p === '/kyc') {
    if (!need()) return;
    if (m === 'POST') {
      const b = await readBody(req); const d = b.doc || '';
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(d) || d.length > 3.5e6) return send(res, 400, page(user, 'ID check', '<p class="err">Upload a JPEG, PNG or WebP image under about 2.5 MB.</p><a href="/kyc">Back</a>'));
      await q("update users set kyc='pending',kyc_doc=$1,kyc_note='' where id=$2", [d, user.id]); return redirect(res, '/kyc');
    }
    const body = user.kyc === 'approved' ? '<p class="ok">You are verified.</p>' : user.kyc === 'pending' ? '<p>A reviewer will look at your ID. You will see the result here.</p>' : `${user.kyc === 'rejected' ? `<p class="err">Rejected: ${esc(user.kyc_note)}. You can resubmit.</p>` : ''}<form method="post" class="card" id="f"><p>Upload a clear photo of a government ID. A person reviews it by hand. Do not upload anything you are not comfortable with a reviewer seeing.</p><input type="file" id="file" accept="image/*" required><input type="hidden" name="doc" id="doc"><p class="muted" id="st"></p><button id="go" disabled>Submit for review</button></form><script>const f=document.getElementById('file');f.onchange=()=>{const r=new FileReader();r.onload=()=>{const img=new Image();img.onload=()=>{const s=Math.min(1,1400/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=img.width*s;c.height=img.height*s;c.getContext('2d').drawImage(img,0,0,c.width,c.height);document.getElementById('doc').value=c.toDataURL('image/jpeg',0.8);document.getElementById('go').disabled=false;document.getElementById('st').textContent='Image ready.';};img.src=r.result;};r.readAsDataURL(f.files[0]);};</script>`;
    return send(res, 200, page(user, 'ID check', `<h1>Identity check</h1><p>Status: <b>${kycLabel[user.kyc]}</b></p>${body}`));
  }
  if (p === '/interview') {
    if (!need()) return;
    if (user.kyc !== 'approved') return send(res, 200, page(user, 'Interview', `<h1>Interview</h1><p>Finish the <a href="/kyc">identity check</a> first (status: ${kycLabel[user.kyc]}).</p>`));
    const iv = (await q('select * from interviews where user_id=$1 and ended_at is null order by id desc limit 1', [user.id])).rows[0];
    if (!iv) {
      if (m === 'POST') {
        const b = await readBody(req);
        if (!(b.c1 && b.c2 && b.c3)) { await q('update users set consent_interview=$1,consent_training=$2,consent_labs=$3 where id=$4', [!!b.c1, !!b.c2, !!b.c3, user.id]); }
        else await q('update users set consent_interview=true,consent_training=true,consent_labs=true where id=$1', [user.id]);
        const u2 = (await q('select consent_interview from users where id=$1', [user.id])).rows[0];
        if (!u2.consent_interview) return send(res, 400, page(user, 'Interview', '<p class="err">Recording consent is required to take the interview.</p><a href="/interview">Back</a>'));
        const r = await q('insert into interviews(user_id) values($1) returning id', [user.id]); await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [r.rows[0].id, 'interviewer', QUESTIONS[0]]);
        return redirect(res, '/interview');
      }
      const past = (await q('select count(*) from interviews where user_id=$1 and ended_at is not null', [user.id])).rows[0].count;
      return send(res, 200, page(user, 'Interview', `<h1>One-hour interview</h1><p>An AI interviewer asks about your field and how you judge things, and follows up on your answers. You can type or use your microphone (Chrome). Finish whenever you like after at least 8 answers; a full session is about an hour. You can correct nothing after finishing, so read before you send.</p>${past > 0 ? `<p class="ok">You have completed ${past} interview(s).</p>` : ''}<form method="post" class="card"><b>Consent (separate choices)</b><br><label><input type="checkbox" name="c1" style="width:auto"> Record and store my interview (required)</label><label><input type="checkbox" name="c2" style="width:auto"> Use my interview as AI training data</label><label><input type="checkbox" name="c3" style="width:auto"> Let Anicca license de-identified data to AI labs; I may withdraw for future sales</label><button>Start interview</button></form>`));
    }
    const turns = (await q('select * from turns where interview_id=$1 order by id', [iv.id])).rows;
    const answers = turns.filter(t => t.speaker === 'worker').length;
    if (m === 'POST') {
      const b = await readBody(req);
      if (b.finish && answers >= 8) { await q('update interviews set ended_at=now() where id=$1', [iv.id]); return redirect(res, '/interview/done'); }
      const text = (b.text || '').trim().slice(0, 6000);
      if (text) {
        await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [iv.id, 'worker', text]);
        let next;
        if (!iv.followed && text.length < 400) { next = FOLLOWUPS[(answers + text.length) % FOLLOWUPS.length]; await q('update interviews set followed=true where id=$1', [iv.id]); }
        else { const qi = Math.min(iv.q_index + 1, QUESTIONS.length - 1); next = answers + 1 >= QUESTIONS.length ? 'That covers my questions. Is there anything you want to add before you finish?' : QUESTIONS[qi]; await q('update interviews set q_index=$1,followed=false where id=$2', [qi, iv.id]); }
        await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [iv.id, 'interviewer', next]);
      }
      return redirect(res, '/interview');
    }
    const mins = Math.floor((Date.now() - new Date(iv.started_at).getTime()) / 60000);
    return send(res, 200, page(user, 'Interview', `<h1>Interview in progress</h1><p class="muted">${mins} min elapsed · ${answers} answers</p>${turns.map(t => `<div class="card"><span class="tag">${t.speaker === 'worker' ? 'You' : 'Interviewer'}</span><pre>${esc(t.text)}</pre></div>`).join('')}<form method="post" class="card"><textarea name="text" id="t" rows="5" required autofocus></textarea><button>Send answer</button> <button type="button" class="sec" id="mic">Speak</button></form>${answers >= 8 ? '<form method="post"><input type="hidden" name="finish" value="1"><button class="sec">Finish interview</button></form>' : '<p class="muted">Finish becomes available after 8 answers.</p>'}<script>const SR=window.SpeechRecognition||window.webkitSpeechRecognition;const mic=document.getElementById('mic');if(!SR){mic.style.display='none'}else{let rec,on=false;mic.onclick=()=>{if(on){rec.stop();return}rec=new SR();rec.lang='en-US';rec.continuous=true;rec.interimResults=false;rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)document.getElementById('t').value+=e.results[i][0].transcript+' '};rec.onend=()=>{on=false;mic.textContent='Speak'};rec.start();on=true;mic.textContent='Stop'}}</script>`));
  }
  if (p === '/interview/done') { if (!need()) return; return send(res, 200, page(user, 'Done', '<h1>Interview saved</h1><p>Thank you. It is stored under the consents you chose.</p><a class="btn" href="/profile">Profile</a>')); }

  if (p === '/hub') {
    if (!user || !['buyer', 'admin'].includes(user.role)) return send(res, 403, page(user, 'Data hub', '<h1>Data hub</h1><p>Buyer accounts only. This view is for AI labs licensing consented data.</p>'));
    const st = (await q(`select (select count(*) from users where role='worker') workers,(select count(*) from users where role='worker' and kyc='approved') verified,(select count(*) from interviews where ended_at is not null) interviews,(select count(*) from interviews i join users u on u.id=i.user_id where i.ended_at is not null and u.consent_training and u.consent_labs) licensable`)).rows[0];
    const rows = (await q(`select i.id, u.country, u.skills, count(t.id) answers, coalesce(sum(length(t.text)),0) chars from interviews i join users u on u.id=i.user_id left join turns t on t.interview_id=i.id and t.speaker='worker' where i.ended_at is not null and u.consent_training and u.consent_labs group by i.id,u.country,u.skills order by i.id desc limit 100`)).rows;
    const id = url.searchParams.get('i'); let tr = '';
    if (id) { const t = (await q(`select t.speaker,t.text from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where i.id=$1 and i.ended_at is not null and u.consent_training and u.consent_labs order by t.id`, [id])).rows; tr = `<div class="card"><b>Interview #${esc(id)} (de-identified)</b>${t.map(x => `<p><span class="tag">${x.speaker}</span> ${esc(x.text)}</p>`).join('') || '<p>Not available.</p>'}</div>`; }
    return send(res, 200, page(user, 'Data hub', `<h1>Data hub</h1><div class="card">Workers: <b>${st.workers}</b> · ID-verified: <b>${st.verified}</b> · Completed interviews: <b>${st.interviews}</b> · Licensable (consented): <b>${st.licensable}</b></div><p class="muted">Only interviews whose worker consented to training use and lab licensing are listed. Names and emails are never shown.</p>${tr}${rows.map(r => `<div class="card">Interview #${r.id} · ${esc(r.country || 'n/a')} · skills: ${esc(r.skills || 'n/a')} · ${r.answers} answers, ${r.chars} chars · <a href="/hub?i=${r.id}">View transcript</a></div>`).join('') || '<div class="card">No licensable interviews yet.</div>'}`));
  }
  if (p === '/admin') {
    if (!user || user.role !== 'admin') return send(res, 403, page(user, 'Admin', 'Admins only.'));
    if (m === 'POST') { const b = await readBody(req); if (b.id && ['approved', 'rejected'].includes(b.act)) await q('update users set kyc=$1,kyc_note=$2,kyc_doc=case when $1=\'approved\' then null else kyc_doc end where id=$3 and kyc=\'pending\'', [b.act, (b.note || '').slice(0, 200), b.id]); return redirect(res, '/admin'); }
    const pend = (await q("select id,email,name,country,kyc_doc from users where kyc='pending' order by id")).rows;
    return send(res, 200, page(user, 'Admin', `<h1>ID review queue</h1>${pend.map(u => `<div class="card"><b>${esc(u.email)}</b> ${esc(u.name)} ${esc(u.country)}<br><img src="${esc(u.kyc_doc)}" style="max-width:100%;max-height:420px"><form method="post"><input type="hidden" name="id" value="${u.id}"><input name="note" placeholder="Reason if rejecting"><button name="act" value="approved">Approve</button> <button name="act" value="rejected" class="sec">Reject</button></form></div>`).join('') || '<div class="card">Nothing pending.</div>'}`));
  }
  return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
}

init().then(() => {
  http.createServer((req, res) => { route(req, res).catch(e => { console.error(e); if (!res.headersSent) { res.writeHead(500); res.end('Server error'); } }); }).listen(PORT, () => console.log('listening', PORT));
}).catch(e => { console.error('init failed', e.message); process.exit(1); });
