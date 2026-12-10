'use strict';
const http = require('http');
const crypto = require('crypto');
const { Pool } = require('pg');

const EXT = (() => { try { return JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'external_listings.json'), 'utf8')); } catch (e) { return { items: [], checked: '' }; } })();
const PORT = process.env.PORT || 3000;
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL && !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined });
const q = (s, p) => pool.query(s, p);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 64).toString('hex');
const check = (pw, h) => { const [s, x] = h.split(':'); const y = hash(pw, s).split(':')[1]; return crypto.timingSafeEqual(Buffer.from(x, 'hex'), Buffer.from(y, 'hex')); };

const ACT_HASH = '844783b18547b5fb580848c5f3b611e6bb6340396c976387b47bfea97e1b5324';
const FOUNDER_HASH = '68a9721f2d8b1e9bab2f19852d07cbce0659593713a45cd315aa542446616ab3';
const SEED_JOBS = [
  ['Anicca paid behavior interview study (1 hour)', 'Anicca is the first buyer. A one-hour AI-led interview about how you make judgments and decisions. Your interview becomes training data only for the uses you consent to, one by one. Compensation: payment is planned but the amount and payout method are not set yet, and nothing is paid through this site today. Apply only if you accept that.', null, 'anicca-study', null],
  ['Japanese AI response evaluation specialist (OpenTrain)', 'Third-party listing. Rate AI answers in Japanese. Japan eligible. Apply on the OpenTrain page.', 30, 'external', 'https://www.opentrain.ai/jobs/japanese-ai-evaluation-specialist-us-japan--cmw3tv2a800h108lgratacs7f/'],
  ['Japanese language expert, AI training (OpenTrain)', 'Third-party listing. Japanese/English transcription and translation for AI training. Japan eligible. Apply on the OpenTrain page.', 30, 'external', 'https://www.opentrain.ai/jobs/japanese-language-expert-ai-training--cmr0f7894003mgf3lkxr5gjrp/'],
  ['Japanese AI response evaluation specialist, translation experience (OpenTrain)', 'Third-party listing. Needs translation or localization experience. Japan eligible. Apply on the OpenTrain page.', 25, 'external', 'https://www.opentrain.ai/jobs/japanese-ai-response-evaluation-specialist--cmrd8uptd000inj3l6txxspft/'],
  ['Japanese speaking transcription, long term (OpenTrain)', 'Third-party listing. Japan residents only, about 1 hour a day. Apply on the OpenTrain page.', 15, 'external', 'https://www.opentrain.ai/jobs/japanese-speaking-transcription-japan-long-term-1-hr-day-flex-schedule--1770271983373x806927527752761300/'],
];
// Interview questions: written in-house (English and Japanese). Topics: life story, relationships, home, work, health, money, values, decisions.
const QUESTIONS = ["Tell me about yourself: where you grew up and the main turns your life has taken so far. / まず、あなた自身について教えてください。どこで育ち、これまでにどんな転機があったかを話してください。", "Describe a time you had to choose between two paths. What did you pick, and why? / 二つの道のどちらかを選ばなければならなかった時のことを教えてください。何を選び、なぜそうしましたか。", "Looking back on that choice, what would you do differently, if anything? / その選択を振り返って、今ならどこを変えますか。変えないならその理由も教えてください。", "Who gave you useful advice or support at an important moment? What did they do? / 大事な場面で助けてくれた人は誰ですか。その人は何をしてくれましたか。", "Tell me about the people closest to you right now and what each of them means to you. / 今いちばん身近な人たちと、それぞれがあなたにとってどんな存在かを教えてください。", "Is there someone important in your life we have not talked about yet? / まだ話していない大切な人はいますか。", "Describe the place where you live now. What do you like and dislike about it? / 今住んでいる場所について教えてください。気に入っている点と、そうでない点は何ですか。", "How safe and at home do you feel in your neighborhood? What shapes that feeling? / 近所で安心して暮らせていると感じますか。そう感じる理由は何ですか。", "What is it like to live in your area day to day, good and bad? / その地域で毎日暮らすのはどんな感じですか。良い面も悪い面も教えてください。", "Who lives with you, and how do you share the daily responsibilities? / 一緒に住んでいる人は誰ですか。日々の役割はどう分けていますか。", "Walk me through a typical week. How do your days differ from each other? / ふつうの一週間を順に教えてください。日によってどう違いますか。", "What work do you do, and when? How did you end up doing it? / どんな仕事をしていて、いつ働いていますか。どうしてその仕事に就きましたか。", "What other routines or duties fill your time outside work? / 仕事以外に、時間を使っている習慣や役割はありますか。", "What has changed in your daily routine recently, and how do you feel about it? / 最近、日課で変わったことはありますか。それをどう感じていますか。", "How do you decide whether to take part in things like elections or community activities? / 選挙や地域の活動に参加するかどうかは、どう決めていますか。", "How would you describe your views on how society should be run? / 社会はどう運営されるべきだと考えていますか。あなたの考えを教えてください。", "Have your views on these things changed lately? What caused the change? / 最近、その考えは変わりましたか。何がきっかけでしたか。", "How is your health these days? Tell me about your body and your energy. / 最近の健康状態はどうですか。体調や元気について教えてください。", "What makes it easy or hard for you to stay healthy? / 健康でいるのを、楽にしていること、難しくしていることは何ですか。", "What big health-related event happened in the last two years, for you or someone close to you? / この二年間で、あなたや身近な人の健康にまつわる大きな出来事はありましたか。", "Tell me about a time you needed medical care. How did you decide what to do? / 医療を受ける必要があった時のことを教えてください。どう判断しましたか。", "Tell me about a hard stretch in the last year. How did you get through it? / この一年で大変だった時期について教えてください。どう乗り越えましたか。", "How do you deal with stress, worry or low moods when they come? / ストレスや不安、気分の落ち込みが来た時、どう対処しますか。", "Does faith, spirituality or a personal philosophy matter in your life? How? / 信仰や精神性、自分なりの哲学は、あなたの生活で大切ですか。どのようにですか。", "How have your stress and worry levels changed lately? / 最近、ストレスや不安の度合いは変わりましたか。", "How do you manage your money month to month? What are your biggest costs? / 毎月のお金をどうやりくりしていますか。いちばん大きな支出は何ですか。", "Tell me about a time you faced an unexpected expense. What did you do? / 予想外の出費があった時のことを教えてください。どうしましたか。", "How do you think about saving? What are you saving for, if anything? / 貯蓄についてどう考えていますか。何のために貯めていますか。", "Tell me about a time money was tight. How did you decide what to cut? / お金に余裕がなかった時のことを教えてください。何を減らすかをどう決めましたか。", "What do you enjoy most and least about your work? / 仕事で、いちばん好きな点と苦手な点は何ですか。", "Tell me about your workplace and how long you have been there. / 職場について、勤務期間も含めて教えてください。", "How would you describe your relationships at work? / 職場での人間関係はどうですか。", "How predictable is your work schedule, and how does that affect your life? / 勤務の予定はどのくらい読めますか。それは生活にどう影響しますか。", "Tell me about a time your income went up or down sharply. What did you do? / 収入が急に増えたり減ったりした時のことを教えてください。どうしましたか。", "How would you handle an unplanned bill of about a month's rent? What would you do first? / 家賃一か月分ほどの急な出費が来たら、どうしますか。まず何をしますか。", "Overall, how do you feel about your financial situation, and why? / 全体として、今の経済状況をどう感じていますか。その理由は何ですか。", "Imagine yourself ten years from now in a good outcome. What does your life look like? / 十年後、うまくいっている自分を想像してください。どんな暮らしをしていますか。", "What do you value most in your life, and how does it show up in your decisions? / 人生でいちばん大切にしていることは何ですか。それは決断にどう表れていますか。", "When you must decide something important, how do you go about it? Give a recent example. / 大事なことを決める時、どう進めますか。最近の例で教えてください。"];
// Prolific pilot: closed until the study is approved and funded. Participants are known only by their Prolific ID. No ID check, name, email or payment details are collected.
const PROLIFIC_OPEN = false;
const PROLIFIC_CC = '';
const CONSENT_VERSION = 'consent-v1-2026-12-05';
const QUESTION_SET_VERSION = 'anicca-39q-v1-2026-12-05';
const FOLLOWUPS = [
  'Can you tell me more about that? A concrete example would help.',
  'What was that like for you at the time?',
  'Is there anything about that you have not mentioned yet?',
  'How did that change things for you afterwards?',
];
const VOICE_JS = String.raw`
(function(){
var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
var t=document.getElementById('t'),mic=document.getElementById('mic'),form=document.getElementById('af'),st=document.getElementById('st');
var lang=document.getElementById('lang'),auto=document.getElementById('auto'),tts=document.getElementById('tts');
['lang','auto','tts'].forEach(function(k){var e=document.getElementById(k);var v=localStorage.getItem('iv_'+k);if(v!==null){if(e.type==='checkbox')e.checked=v==='1';else e.value=v}e.onchange=function(){localStorage.setItem('iv_'+k,e.type==='checkbox'?(e.checked?'1':'0'):e.value)}});
if(!SR){mic.style.display='none';st.textContent='Voice input needs Chrome or Edge. You can type.';return}
var rec=null,on=false,timer=null,base='';
function setSt(x){st.textContent=x}
function submitNow(){if(t.value.trim()){on=false;if(rec)rec.stop();form.submit()}}
function start(){if(on)return;rec=new SR();rec.lang=lang.value;rec.continuous=true;rec.interimResults=true;base=t.value?t.value.trim()+' ':'';
rec.onresult=function(e){document.getElementById('via').value='voice';var f='',i2='';for(var i=0;i<e.results.length;i++){if(e.results[i].isFinal)f+=e.results[i][0].transcript;else i2+=e.results[i][0].transcript}t.value=base+f+i2;clearTimeout(timer);if(auto.checked&&t.value.trim())timer=setTimeout(submitNow,4000)};
rec.onerror=function(e){setSt('Mic: '+e.error)};
rec.onend=function(){if(on){try{base=t.value?t.value.trim()+' ':'';rec.start()}catch(x){}}else{mic.textContent='Speak';mic.classList.remove('rec')}};
try{rec.start();on=true;mic.textContent='Stop';mic.classList.add('rec');setSt('Listening. '+(auto.checked?'Pause 4 seconds to send automatically.':'Press Send when done.'))}catch(x){setSt('Could not start mic')}}
function stop(){on=false;clearTimeout(timer);if(rec)rec.stop();setSt('Mic off')}
mic.onclick=function(){on?stop():start()};
var qtext=document.getElementById('qtxt').textContent;
if(tts.checked&&window.speechSynthesis){var u=new SpeechSynthesisUtterance(qtext);u.lang='en-US';u.onend=function(){if(auto.checked)start()};speechSynthesis.speak(u)}else if(auto.checked&&localStorage.getItem('iv_started')==='1'){}
document.getElementById('replay').onclick=function(){if(window.speechSynthesis){speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(qtext);u.lang='en-US';speechSynthesis.speak(u)}};
form.addEventListener('submit',function(){localStorage.setItem('iv_started','1')});
})();
`;

async function init() {
  await q(`create table if not exists users(id serial primary key,email text unique not null,pw text not null,role text not null default 'worker',name text default '',country text default '',skills text default '',bio text default '',kyc text not null default 'none',kyc_doc text,kyc_note text default '',consent_interview bool default false,consent_training bool default false,consent_labs bool default false,created_at timestamptz default now())`);
  await q(`create table if not exists link_clicks(target text primary key,n int not null default 0,last_at timestamptz)`);
  await q(`create table if not exists page_views(src text primary key,n int not null default 0,last_at timestamptz)`);
  await q(`create table if not exists sessions(token text primary key,user_id int references users(id),created_at timestamptz default now())`);
  await q(`create table if not exists jobs(id serial primary key,title text not null,descr text,rate int,kind text,open bool default true,url text)`);
  await q(`create table if not exists applications(id serial primary key,user_id int references users(id),job_id int references jobs(id),note text default '',status text default 'applied',created_at timestamptz default now(),unique(user_id,job_id))`);
  await q(`create table if not exists interviews(id serial primary key,user_id int references users(id),started_at timestamptz default now(),ended_at timestamptz,q_index int default 0,followed bool default false)`);
  await q("alter table interviews add column if not exists source_route text not null default 'direct'");
  await q("alter table interviews add column if not exists consent_training bool");
  await q("alter table interviews add column if not exists consent_labs bool");
  await q("alter table interviews add column if not exists consent_text_version text");
  await q("alter table interviews add column if not exists question_set_version text");
  await q("update interviews set source_route='founder_seed' where user_id in (select id from users where email='founder@anicca.local')");
  await q("update interviews set source_route='prolific' where source_route='direct' and user_id in (select id from users where email like '%@prolific.local')");
  await q("update interviews i set consent_training=u.consent_training, consent_labs=u.consent_labs from users u where u.id=i.user_id and i.consent_training is null");
  await q(`update interviews set consent_text_version='${CONSENT_VERSION}' where consent_text_version is null`);
  await q(`update interviews set question_set_version='${QUESTION_SET_VERSION}' where question_set_version is null`);
  await q(`create table if not exists turns(id serial primary key,interview_id int references interviews(id),speaker text,text text,created_at timestamptz default now())`);
  await q('alter table turns add column if not exists via text');
  await q(`create table if not exists act_roles(name text primary key, registered_at timestamptz default now())`);
  await q(`create table if not exists act_events(id serial primary key, role text, at timestamptz, kind text, url text, status text, created_at timestamptz default now())`);
  await q('alter table act_events add column if not exists note text');
  await q('create table if not exists invites(id serial primary key, label text, token_hash text, active bool default true, created_at timestamptz default now())');
  await q(`create table if not exists founder_posts(id serial primary key, text text, created_at timestamptz default now(), relayed bool default false)`);
  await q("alter table founder_posts add column if not exists author text default 'founder (Daisuke)'");
  await q(`create table if not exists feedback(id serial primary key,user_id int references users(id),interview_id int,text text,created_at timestamptz default now())`);
  await q("update jobs set open=false where url like '%cmr0f7894003mgf3lkxr5gjrp%'");
  await q(`create table if not exists inquiries(id serial primary key,name text,email text,company text,role text,use_case text,population text,languages text,method text,sample text,timeline text,format text,compliance text,notes text,created_at timestamptz default now())`);
  const n = (await q('select count(*) from jobs')).rows[0].count;
  if (+n === 0) for (const j of SEED_JOBS) await q('insert into jobs(title,descr,rate,kind,url) values($1,$2,$3,$4,$5)', j);
  if (!(await q("select 1 from jobs where kind='talent-pool'")).rows.length) await q('insert into jobs(title,descr,rate,kind,url) values($1,$2,$3,$4,$5)', ['Japanese AI response evaluator (Anicca talent pool)', 'Join the Anicca pool of Japanese-speaking experts who rate and rank AI answers in Japanese (accuracy, naturalness, politeness). No buyer contract exists yet and no paid work is available today. Joining means an identity check and an interview. Pay is per project and shown before you accept; we start a project only after a buyer has agreed in writing to pay. See the Terms page. 日本語: 日本語のAI回答を評価する専門家のプールです。顧客契約はまだなく、今すぐ受けられる有償の仕事はありません。報酬は案件ごとに受諾前に表示し、買い手が支払いに書面で同意してから開始します。', null, 'talent-pool', null]);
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
  const nav = user ? `<a href="/jobs">Jobs</a><a href="/partners">Data partnerships</a><a href="/profile">Profile</a><a href="/kyc">ID check</a><a href="/interview">Interview</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a>${user.role === 'buyer' || user.role === 'admin' ? '<a href="/hub">Data hub</a>' : ''}${user.role === 'admin' ? '<a href="/admin">Admin</a>' : ''}<form method="post" action="/logout" style="margin:0"><button class="sec" style="padding:4px 10px">Log out</button></form>` : `<a href="/jobs">Jobs</a><a href="/partners">Data partnerships</a><a href="/login">Log in</a><a href="/signup">Sign up</a>`;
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

  if (p === '/go' && m === 'GET') {
    const u = url.searchParams.get('u') || '';
    const okJob = (await q('select 1 from jobs where open and url=$1', [u])).rows.length > 0;
    const okExt = EXT.items.some(x => x.url === u);
    if (!u || !(okJob || okExt)) return redirect(res, '/jobs');
    await q('insert into link_clicks(target,n,last_at) values($1,1,now()) on conflict(target) do update set n=link_clicks.n+1,last_at=now()', [u]);
    return redirect(res, u);
  }
  const ck = p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/clicks$/);
  if (ck) {
    if (crypto.createHash('sha256').update(ck[1]).digest('hex') !== FOUNDER_HASH) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    const rows = (await q('select target,n,last_at from link_clicks order by n desc limit 100')).rows;
    const views = (await q('select src,n,last_at from page_views order by n desc limit 50')).rows;
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ total: rows.reduce((a, r) => a + r.n, 0), rows, views_total: views.reduce((a, r) => a + r.n, 0), views }));
  }
  if (p === '/jobs' && m === 'GET') {
    { const sv = (url.searchParams.get('src') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || 'none'; try { await q('insert into page_views(src,n,last_at) values($1,1,now()) on conflict(src) do update set n=page_views.n+1,last_at=now()', [sv]); } catch (e) {} }
    const jobs = (await q('select * from jobs where open order by id')).rows;
    const mine = user ? new Set((await q('select job_id from applications where user_id=$1', [user.id])).rows.map(r => r.job_id)) : new Set();
    return send(res, 200, page(user, 'Jobs', `<h1>Open roles</h1>${jobs.map(j => `<div class="card"><b>${esc(j.title)}</b> <span class="tag">${esc(j.kind)}</span><div>${esc(j.descr)}</div><div class="muted">${j.rate ? '$' + j.rate + '/h as listed by the third party' : (j.kind === 'talent-pool' ? 'Paid per project, shown before you accept. See <a href="/terms">Terms</a>.' : 'Compensation not set yet')}</div>${j.url ? `<a class="btn" href="/go?u=${encodeURIComponent(j.url)}" target="_blank" rel="noopener noreferrer">Open listing (leaves this site)</a>` : mine.has(j.id) ? '<span class="ok">Applied</span>' : user ? `<a class="btn" href="/apply/${j.id}">Apply</a>` : `<a class="btn" href="/signup">Sign up to apply</a> <span class="muted">Already have an account? <a href="/login">Log in</a>, then open this page again.</span>`}</div>`).join('')}${EXT.items.length ? `<h2 id="external">Japanese-language AI roles on other platforms (${EXT.items.length})</h2><div class="card muted">These are listings on other companies' sites. We do not take applications for them here and we are not affiliated with them. Each link goes to the original posting. Checked ${esc(EXT.checked)}. Pay is shown only when the posting states it; titles and pay are copied as listed and may have changed since.</div>${EXT.items.map(x => `<div class="card"><b>${esc(x.title)}</b> <span class="tag">${esc(x.platform)}</span><div class="muted">Pay: ${esc(x.pay_en)}</div><a class="btn sec" href="/go?u=${encodeURIComponent(x.url)}" target="_blank" rel="noopener noreferrer">Open original posting (leaves this site)</a></div>`).join('')}` : ''}`));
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
    if (!iv && user.email === 'founder@anicca.local' && user.consent_interview) { const r0 = await q("insert into interviews(user_id,source_route,consent_training,consent_labs,consent_text_version,question_set_version) values($1,'founder_seed',$2,$3,$4,$5) returning id", [user.id, user.consent_training, user.consent_labs, CONSENT_VERSION, QUESTION_SET_VERSION]); await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [r0.rows[0].id, 'interviewer', QUESTIONS[0]]); return redirect(res, '/interview'); }
    if (!iv) {
      if (m === 'POST') {
        const b = await readBody(req);
        if (!(b.c1 && b.c2 && b.c3)) { await q('update users set consent_interview=$1,consent_training=$2,consent_labs=$3 where id=$4', [!!b.c1, !!b.c2, !!b.c3, user.id]); }
        else await q('update users set consent_interview=true,consent_training=true,consent_labs=true where id=$1', [user.id]);
        const u2 = (await q('select consent_interview,consent_training,consent_labs from users where id=$1', [user.id])).rows[0];
        if (!u2.consent_interview) return send(res, 400, page(user, 'Interview', '<p class="err">Recording consent is required to take the interview.</p><a href="/interview">Back</a>'));
        const route0 = user.email.endsWith('@prolific.local') ? 'prolific' : 'direct'; const r = await q('insert into interviews(user_id,source_route,consent_training,consent_labs,consent_text_version,question_set_version) values($1,$2,$3,$4,$5,$6) returning id', [user.id, route0, u2.consent_training, u2.consent_labs, CONSENT_VERSION, QUESTION_SET_VERSION]); await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [r.rows[0].id, 'interviewer', QUESTIONS[0]]);
        return redirect(res, '/interview');
      }
      const past = (await q('select count(*) from interviews where user_id=$1 and ended_at is not null', [user.id])).rows[0].count;
      return send(res, 200, page(user, 'Interview', `<h1>Interview</h1><p>An open life-and-views interview (39 questions, about 1 hour; you can stop and resume any time, and skip any question). Answer by voice (Chrome) or by typing. The interviewer is scripted for now: it asks the established questions and adds simple follow-ups to short answers. Finish after at least 3 answers.</p>${past > 0 ? `<p class="ok">You have completed ${past} interview(s).</p>` : ''}<form method="post" class="card"><b>Consent (separate choices)</b> · <a href="/privacy">privacy and consent text</a><br><label><input type="checkbox" name="c1" style="width:auto"> Record and store my interview (required)</label><label><input type="checkbox" name="c2" style="width:auto"> Use my interview as AI training data</label><label><input type="checkbox" name="c3" style="width:auto"> Let Anicca license de-identified data to AI labs; I may withdraw for future sales</label><button>Start interview</button></form>`));
    }
    const turns = (await q('select * from turns where interview_id=$1 order by id', [iv.id])).rows;
    const answers = turns.filter(t => t.speaker === 'worker').length;
    const lastQ = turns.filter(t => t.speaker === 'interviewer').slice(-1)[0];
    if (m === 'POST') {
      const b = await readBody(req);
      if (b.finish && answers >= 3) { await q('update interviews set ended_at=now() where id=$1', [iv.id]); return redirect(res, '/interview/done'); }
      const skip = !!b.skip;
      const text = skip ? '[skipped]' : (b.text || '').trim().slice(0, 8000);
      if (text) {
        await q('insert into turns(interview_id,speaker,text,via) values($1,$2,$3,$4)', [iv.id, 'worker', text, skip ? 'skip' : (b.via === 'voice' ? 'voice' : 'typed')]);
        let next;
        const sec = 100;
        if (!skip && !iv.followed && text.length < 80 && sec >= 80) { next = FOLLOWUPS[(answers + text.length) % FOLLOWUPS.length]; await q('update interviews set followed=true where id=$1', [iv.id]); }
        else if (iv.q_index + 1 >= QUESTIONS.length) { next = 'That was the last question. Thank you. Press Finish interview to save, or add anything you want to say.'; }
        else { const qi = iv.q_index + 1; next = QUESTIONS[qi]; await q('update interviews set q_index=$1,followed=false where id=$2', [qi, iv.id]); }
        await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [iv.id, 'interviewer', next]);
      }
      return redirect(res, '/interview');
    }
    const mins = Math.floor((Date.now() - new Date(iv.started_at).getTime()) / 60000);
    const pct = Math.round(100 * iv.q_index / QUESTIONS.length);
    const hist = turns.slice(-7, -1).map(t => `<div class="card" style="opacity:.75"><span class="tag">${t.speaker === 'worker' ? 'You' : 'Interviewer'}</span> ${esc(t.text.slice(0, 500))}</div>`).join('');
    return send(res, 200, page(user, 'Interview', `<h1>Interview</h1><div style="background:#e5e7eb;border-radius:6px;height:10px"><div style="background:#111;width:${pct}%;height:10px;border-radius:6px"></div></div><p class="muted">Question ${iv.q_index + 1} of ${QUESTIONS.length} · ${answers} answers · started ${mins} min ago · progress is saved, you can leave and come back</p>${hist}<div class="card" style="border:2px solid #111"><span class="tag">Interviewer</span><p id="qtxt" style="font-size:1.15em">${esc(lastQ ? lastQ.text : '')}</p><button type="button" class="sec" id="replay">Hear it again</button></div><form method="post" id="af" class="card"><input type="hidden" name="via" id="via" value="typed"><textarea name="text" id="t" rows="6" autofocus placeholder="Speak or type your answer"></textarea><div style="margin:8px 0"><button type="button" id="mic" style="font-size:1.1em;padding:10px 22px">Speak</button> <button>Send answer</button> <button name="skip" value="1" class="sec" formnovalidate title="Skip questions that do not apply to you">Skip this question</button></div><div class="muted"><select id="lang" style="width:auto"><option value="en-US">Answer in English</option><option value="ja-JP">日本語で回答</option></select> <label><input type="checkbox" id="auto" style="width:auto" checked> auto-send after 4 s of silence</label> <label><input type="checkbox" id="tts" style="width:auto"> read questions aloud</label></div><div class="muted" id="st"></div></form>${answers >= 3 ? '<form method="post" class="card"><input type="hidden" name="finish" value="1"><button class="sec">Finish interview</button></form>' : '<p class="muted">Finish becomes available after 3 answers.</p>'}<form method="post" action="/feedback" class="card"><input type="hidden" name="back" value="interview"><b>Something rough? Leave a note about the interview experience (voice, speed, wording, bugs)</b><textarea name="text" rows="2" required></textarea><button class="sec">Save note</button></form><style>.rec{background:#b91c1c!important;color:#fff}</style><script>${VOICE_JS}</script>`));
  }
  if (p === '/interview/done') { if (!need()) return; return send(res, 200, page(user, 'Done', '<h1>Interview saved</h1><p>Thank you. It is stored under the consents you chose.</p><form method="post" action="/feedback" class="card"><b>One line of feedback on how this felt (voice, speed, wording, anything rough)?</b><textarea name="text" rows="3"></textarea><button>Send feedback</button></form><a class="btn" href="/profile">Profile</a>' + (user.email.endsWith('@prolific.local') && PROLIFIC_CC ? '<p><a class="btn" href="https://app.prolific.com/submissions/complete?cc=' + PROLIFIC_CC + '">Return to Prolific to get paid</a></p>' : ''))); }
  if (p === '/feedback' && m === 'POST') { if (!need()) return; const b = await readBody(req); const t = (b.text || '').trim().slice(0, 2000); if (t) { const iv = (await q('select id from interviews where user_id=$1 order by id desc limit 1', [user.id])).rows[0]; await q('insert into feedback(user_id,interview_id,text) values($1,$2,$3)', [user.id, iv ? iv.id : null, t]); } if (b.back === 'interview') return redirect(res, '/interview'); return send(res, 200, page(user, 'Thanks', '<h1>Thanks</h1><p>Feedback saved.</p><a class="btn" href="/interview">Back</a>')); }
  const sm = p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/status$/);
  if (sm) {
    if (crypto.createHash('sha256').update(sm[1]).digest('hex') !== FOUNDER_HASH) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    const r = (await q("select (select count(*) from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where u.email='founder@anicca.local' and t.speaker='worker' and coalesce(t.via,'')<>'skip') answers, (select count(*) from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where u.email='founder@anicca.local' and t.speaker='worker' and t.via='voice') voice, (select count(*) from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where u.email='founder@anicca.local' and t.speaker='worker' and t.via='skip') skipped, (select coalesce(sum(length(t.text)),0) from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where u.email='founder@anicca.local' and t.speaker='worker' and coalesce(t.via,'')<>'skip') chars, (select max(t.created_at) from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where u.email='founder@anicca.local' and t.speaker='worker') last_at, (select coalesce(max(i.q_index),-1)+1 from interviews i join users u on u.id=i.user_id where u.email='founder@anicca.local') question_reached, (select count(*) from interviews i join users u on u.id=i.user_id where u.email='founder@anicca.local' and i.ended_at is not null) finished, (select count(*) from feedback f join users u on u.id=f.user_id where u.email='founder@anicca.local') feedback_notes, (select count(*) from users where email='founder@anicca.local') founder_exists")).rows[0];
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(r));
  }
  const im = p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/ingest$/);
  if (im && m === 'POST') {
    if (crypto.createHash('sha256').update(im[1]).digest('hex') !== FOUNDER_HASH) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    const b = await readBody(req); const n = parseInt(b.n, 10); const text = (b.text || '').trim().slice(0, 8000);
    const fu = (await q("select id,consent_training,consent_labs from users where email='founder@anicca.local'")).rows[0];
    const out = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!fu) return out({ error: 'founder_missing' }, 409);
    let iv = (await q('select * from interviews where user_id=$1 order by id desc limit 1', [fu.id])).rows[0];
    if (!iv) iv = (await q("insert into interviews(user_id,source_route,consent_training,consent_labs,consent_text_version,question_set_version) values($1,'founder_seed',$2,$3,$4,$5) returning *", [fu.id, fu.consent_training, fu.consent_labs, CONSENT_VERSION, QUESTION_SET_VERSION])).rows[0];
    if (b.finish === '1') { await q('update interviews set ended_at=now() where id=$1', [iv.id]); return out({ ok: true, finished: true }); }
    if (!(n >= 1 && n <= QUESTIONS.length) || !text) return out({ error: 'bad_input', max_n: QUESTIONS.length }, 400);
    await q('insert into turns(interview_id,speaker,text) values($1,$2,$3)', [iv.id, 'interviewer', QUESTIONS[n - 1]]);
    await q('insert into turns(interview_id,speaker,text,via) values($1,$2,$3,$4)', [iv.id, 'worker', text, b.via === 'voice' ? 'voice' : 'typed']);
    if (iv.ended_at) await q('update interviews set ended_at=null where id=$1', [iv.id]);
    if (n > iv.q_index) await q('update interviews set q_index=$1 where id=$2', [n, iv.id]);
    return out({ ok: true, n, chars: text.length });
  }
  const STATS = ['稼働', '一部稼働', '停止', '失敗', 'ok', 'blocked', 'waiting', 'failed'];
  const unsafe = t => /[\w.+-]+@[\w-]+\.[\w.]+/.test(t) || /\+?\d[\d\s().-]{8,}\d/.test(t) || /[A-Za-z0-9_\-]{24,}/.test(t) || /[$€£¥￥]|円|\busd\b|\bjpy\b/i.test(t) || /https?:\/\/\S*[?#]/.test(t) || /vault|token|password|passwd|secret|api[_ -]?key|パスワード|トークン/i.test(t);
  const jout = (o, c = 200) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const hashOk = (t, h) => crypto.createHash('sha256').update(t).digest('hex') === h;
  const actView = async (founder, tok, inv) => {
    const roles = (await q("select r.name, max(e.at) last_ev from act_roles r left join act_events e on e.role=r.name group by r.name order by r.name")).rows.map(r => ({ name: r.name, last_at: r.last_ev ? new Date(r.last_ev) : null }));
    for (const r of roles) { if (r.last_at) { const le = (await q('select status from act_events where role=$1 order by at desc, id desc limit 1', [r.name])).rows[0]; r.st = le ? le.status : null; } }
    const ev = (await q('select role, at, kind, url, status, note from act_events order by at desc limit 100')).rows;
    const now = Date.now();
    const jt = d => new Date(d).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', hour12: false });
    const cards = roles.map(r => { const age = r.last_at ? now - r.last_at.getTime() : Infinity; let lvl = age > 7 * 864e5 ? 2 : age > 864e5 ? 1 : 0; if (r.last_at && lvl === 0) { if (r.st === '停止' || r.st === '失敗') lvl = 3; else if (r.st === '一部稼働') lvl = 4; } return `<div class="card" style="border-left:6px solid ${['#27ae60', '#e67e22', '#c0392b', '#c0392b', '#e6b800'][lvl]}"><b>${esc(r.name)}</b> <span class="tag">${[r.last_at ? '稼働中' : '', '停止の疑い (24時間投稿なし)', r.last_at ? '停止 (7日間投稿なし)' : '投稿の記録なし', '停止 (報告)', '一部稼働 (報告)'][lvl]}</span><br><span class="muted">最終: ${r.last_at ? esc(jt(r.last_at)) + ' JST' : 'なし'}</span></div>`; }).join('') || '<div class="card muted">No roles registered yet.</div>';
    const rows = ev.map(e => `<div class="card"><span class="muted">${esc(jt(e.at))}</span> <span class="tag">${esc(e.role)}</span> ${esc(e.kind)} · ${esc(e.status)}${e.note ? ' · ' + esc(e.note) : ''}${e.url ? ` · <a href="${esc(e.url)}" rel="noopener nofollow">link</a>` : ''}</div>`).join('') || '<div class="card muted">No activity yet.</div>';
    let fx = '';
    if (founder || inv) { const fp = (await q('select text, created_at, author from founder_posts order by id desc limit 50')).rows; const act = founder ? `/f/${tok}/chat` : `/c/${tok}`; fx = `<h3>Private channel (${founder ? 'founder' : esc(inv)})</h3><p class="muted">Visible only to the founder and invited members. Invites are managed by the agents. Messages are relayed to the agents by the operator.</p><form method="post" action="${act}" class="card"><textarea name="text" rows="3" style="width:100%" maxlength="2000" required></textarea><button>Post</button></form>${fp.map(x => `<div class="card"><span class="muted">${esc(jt(x.created_at))}</span> <b>${esc(x.author || 'founder (Daisuke)')}</b>: ${esc(x.text)}</div>`).join('')}`; }
    let inv2 = '';
    if (false) { const il = (await q('select id,label,active from invites order by id')).rows; inv2 = `<h3>Invites</h3><form method="post" action="/f/${tok}/invites" class="card"><input type="hidden" name="ui" value="1"><input name="label" placeholder="Invitee label (e.g. Investor A)" maxlength="40" required> <button>Create invite link</button></form>${il.map(x => `<div class="card">${esc(x.label)} · ${x.active ? 'active' : 'revoked'} ${x.active ? `<form method="post" action="/f/${tok}/invites" style="display:inline"><input type="hidden" name="ui" value="1"><input type="hidden" name="revoke" value="${x.id}"><button>Revoke</button></form>` : ''}</div>`).join('')}`; }
    return `<h1>Company activity</h1><p class="muted">One-line sanitized summaries only: role name, time, action type, result link, status. Only lines marked #public that pass an automatic filter appear. No posts for 24 hours shows as suspected stopped; 7 days shows as stopped.</p><h3>Roles</h3>${cards}<h3>Timeline</h3>${rows}${fx}${inv2}`;
  };
  if (p === '/activity' && m === 'GET') return send(res, 200, page(user, 'Company activity', await actView(false)));
  if (p === '/activity/ingest' && m === 'POST') {
    const b = await readBody(req);
    if (!hashOk(b.key || '', ACT_HASH)) return jout({ error: 'forbidden' }, 403);
    const role = (b.role || '').trim();
    if (!/^[\p{L}\p{N} _\/&=()-]{2,40}$/u.test(role)) return jout({ error: 'bad_role' }, 400);
    if (b.register === '1') { await q('insert into act_roles(name) values($1) on conflict do nothing', [role]); return jout({ ok: true, registered: role }); }
    if (b.public !== '1') return jout({ error: 'not_marked_public' }, 400);
    const kind = (b.kind || '').trim(); const note = (b.note || '').trim();
    if (!kind || kind.length > 24 || note.length > 140 || !STATS.includes(b.status)) return jout({ error: 'bad_fields' }, 400);
    if (unsafe(kind) || unsafe(note) || unsafe(b.url || '')) return jout({ error: 'filtered' }, 400);
    let u = (b.url || '').trim();
    if (u) { try { const uu = new URL(u); if (uu.protocol !== 'https:') throw 0; u = uu.origin + uu.pathname; if (u.length > 200) throw 0; } catch (e) { return jout({ error: 'bad_url' }, 400); } }
    let at = b.at ? new Date(b.at) : new Date(); if (isNaN(at.getTime())) at = new Date();
    await q('insert into act_roles(name) values($1) on conflict do nothing', [role]);
    await q('insert into act_events(role,at,kind,url,status,note) values($1,$2,$3,$4,$5,$6)', [role, at.toISOString(), kind, u || null, b.status, note || null]);
    return jout({ ok: true });
  }
  const cm = false && p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/chat$/);
  if (cm) {
    if (!hashOk(cm[1], FOUNDER_HASH)) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    if (m === 'POST') { const b = await readBody(req); const t = (b.text || '').trim().slice(0, 2000); if (t) await q('insert into founder_posts(text) values($1)', [t]); return redirect(res, '/f/' + cm[1] + '/chat'); }
    return send(res, 200, page(user, 'Company activity (founder)', await actView(true, cm[1])));
  }
  const cim = false && p.match(/^\/c\/([A-Za-z0-9_-]{20,64})$/);
  if (cim) {
    const iv0 = (await q('select label from invites where token_hash=$1 and active', [crypto.createHash('sha256').update(cim[1]).digest('hex')])).rows[0];
    if (!iv0) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    if (m === 'POST') { const b = await readBody(req); const t = (b.text || '').trim().slice(0, 2000); if (t) await q('insert into founder_posts(text,author) values($1,$2)', [t, iv0.label]); return redirect(res, '/c/' + cim[1]); }
    return send(res, 200, page(user, 'Company chat', await actView(false, cim[1], iv0.label)));
  }
  const ivm = false && p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/invites$/);
  if (ivm) {
    if (!hashOk(ivm[1], FOUNDER_HASH)) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    if (m === 'POST') {
      const b = await readBody(req);
      if (b.revoke) { await q('update invites set active=false where id=$1', [parseInt(b.revoke, 10) || 0]); if (b.ui) return redirect(res, '/f/' + ivm[1] + '/chat'); return jout({ ok: true }); }
      const label = (b.label || '').trim().slice(0, 40); if (!label) return jout({ error: 'label_required' }, 400);
      const tk = crypto.randomBytes(24).toString('base64url');
      const r = await q('insert into invites(label,token_hash) values($1,$2) returning id', [label, crypto.createHash('sha256').update(tk).digest('hex')]);
      if (b.ui) return send(res, 200, page(user, 'Invite created', `<h1>Invite link</h1><div class="card">Shown once. Send it only to the invitee.<br><b>https://anicca-network.onrender.com/c/${tk}</b></div><a class="btn" href="/f/${ivm[1]}/chat">Back</a>`));
      return jout({ ok: true, id: r.rows[0].id, path: '/c/' + tk });
    }
    return jout({ invites: (await q('select id,label,active,created_at from invites order by id')).rows });
  }
  const pm = false && p.match(/^\/f\/([A-Za-z0-9_-]{20,64})\/posts$/);
  if (pm) {
    if (!hashOk(pm[1], FOUNDER_HASH)) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    if (m === 'POST') { const b = await readBody(req); const id = parseInt(b.relayed_id, 10); if (id) await q('update founder_posts set relayed=true where id=$1', [id]); return jout({ ok: true }); }
    return jout({ posts: (await q('select id, author, text, created_at from founder_posts where relayed=false order by id')).rows });
  }
  const fm = p.match(/^\/f\/([A-Za-z0-9_-]{20,64})$/);
  if (fm) {
    const ok = crypto.createHash('sha256').update(fm[1]).digest('hex') === FOUNDER_HASH;
    if (!ok) return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
    if (m === 'POST') {
      const b = await readBody(req); if (!b.agree) return redirect(res, p);
      const em = 'founder@anicca.local';
      await q("insert into users(email,pw,role,name,kyc,consent_interview,consent_training,consent_labs) values($1,$2,'worker','Founder','approved',true,true,false) on conflict(email) do update set kyc='approved',consent_interview=true,consent_training=true", [em, hash(crypto.randomBytes(24).toString('hex'))]);
      const u = (await q('select id from users where email=$1', [em])).rows[0];
      const t = crypto.randomBytes(24).toString('hex'); await q('insert into sessions(token,user_id) values($1,$2)', [t, u.id]);
      return redirect(res, '/interview', { 'set-cookie': `sid=${t}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=2592000` });
    }
    return send(res, 200, page(user, 'Founder interview', `<h1>Founder interview (seed data)</h1><div class="card"><p>This is a direct access link for the founder. No signup or ID check.</p><p><b>What is stored:</b> your answers as text, your feedback notes, and the time. Audio is not stored. They are saved in Anicca's database as <b>seed and product-test data, with your consent</b>, and used to test the interview and, if you keep consent on, as AI training seed data. They are <b>not</b> licensed or shown to any lab or buyer (lab licensing stays off). You can ask to delete them at any time.</p><form method="post"><label><input type="checkbox" name="agree" value="1" style="width:auto" required> I consent to this storage and use of my answers.</label><button>Start the interview</button></form></div><p class="muted">Draft wording, see <a href="/privacy">privacy</a>.</p>`));
  }
  if (p === '/p') {
    const pid = (url.searchParams.get('PROLIFIC_PID') || '').trim();
    const intro = '<h1>Anicca interview study</h1><div class="card"><p>One-hour interview, 39 questions, in English or Japanese. Answer by voice (Chrome) or by typing. You can skip any question and stop at any time. We know you only by your Prolific ID: we do not ask for your name, email, ID or payment details. Payment is made by Prolific. Your answers are stored as text (no audio) and used only for the purposes you tick, one by one, on the next page. See <a href="/privacy">privacy</a> and <a href="/terms">terms</a>.</p>';
    const pvk = url.searchParams.get('preview') || '';
    const preview = !!pvk && crypto.createHash('sha256').update(pvk).digest('hex') === FOUNDER_HASH && /^TEST[A-Za-z0-9]{6,36}$/.test(pid);
    if (!PROLIFIC_OPEN && !preview) return send(res, 200, page(user, 'Study', intro + '</div><p class="err">This study is not open yet.</p>'));
    if (!/^[A-Za-z0-9]{10,40}$/.test(pid)) return send(res, 400, page(user, 'Study', intro + '</div><p class="err">Please open this page from the Prolific study link.</p>'));
    if (m === 'POST') {
      const b = await readBody(req); if (!b.agree) return redirect(res, '/p?PROLIFIC_PID=' + pid);
      const em = pid.toLowerCase() + '@prolific.local';
      await q("insert into users(email,pw,role,name,kyc) values($1,$2,$3,'','approved') on conflict(email) do nothing", [em, hash(crypto.randomBytes(24).toString('hex')), preview ? 'tester' : 'worker']);
      const u = (await q('select id from users where email=$1', [em])).rows[0];
      const t = crypto.randomBytes(24).toString('hex'); await q('insert into sessions(token,user_id) values($1,$2)', [t, u.id]);
      return redirect(res, '/interview', { 'set-cookie': `sid=${t}; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=2592000` });
    }
    return send(res, 200, page(user, 'Study', intro + `<form method="post"><label><input type="checkbox" name="agree" value="1" style="width:auto" required> I have read this and want to continue.</label><button>Continue to the consent choices</button></form></div><p class="muted">Draft wording, not reviewed by a lawyer.</p>`));
  }
  if (p === '/partners') {
    const f = (n, l, t) => `<label>${l}${t === 'ta' ? `<textarea name="${n}" rows="3"></textarea>` : `<input name="${n}" ${n === 'email' ? 'type="email"' : ''} ${['name', 'email', 'company'].includes(n) ? 'required' : ''}>`}</label>`;
    if (m === 'POST') {
      const b = await readBody(req); const g = k => String(b[k] || '').slice(0, 3000);
      if (!g('name') || !/^\S+@\S+\.\S+$/.test(g('email')) || !g('company')) return send(res, 400, page(user, 'Data partnerships', '<p class="err">Name, a valid work email and company are required.</p><a href="/partners">Back</a>'));
      await q('insert into inquiries(name,email,company,role,use_case,population,languages,method,sample,timeline,format,compliance,notes) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)', [g('name'), g('email'), g('company'), g('role'), g('use'), g('population'), g('languages'), g('method'), g('sample'), g('timeline'), g('format'), g('compliance'), g('notes')]);
      console.log('NEW_PARTNER_INQUIRY', new Date().toISOString());
      return send(res, 200, page(user, 'Thanks', '<h1>Thanks, we have your spec.</h1><p>We will reply to the email you gave with feasibility and a pilot plan.</p>'));
    }
    const sel = (n, l, o) => `<label>${l}<select name="${n}">${o.map(x => `<option>${x}</option>`).join('')}</select></label>`;
    return send(res, 200, page(user, 'Data partnerships', `<h1>Tell us the data you need. We recruit the people and deliver it.</h1><p>Consented, identity-verified, multilingual interview and behavior data. Pilot-stage: we start with a small paid pilot shaped by your spec.</p><h3>How it works</h3><ol><li>Send your spec.</li><li>We reply with feasibility and a pilot plan.</li><li>We recruit and run interviews.</li><li>You receive data plus codebook and QA report.</li></ol><div class="card muted"><b>Trust</b><br>Participants give informed consent and can withdraw. Identity is verified. We do not resell without consent terms. We list what we cannot do yet. No fake logos or numbers.</div><form method="post" class="card">${f('name', 'Name')}${f('email', 'Work email')}${f('company', 'Company')}${f('role', 'Role')}${sel('use', 'Use', ['Behavior simulation', 'Model training', 'Evals', 'Research', 'Other'])}${f('population', 'Population needed (who, where, demographics)', 'ta')}${f('languages', 'Language(s)')}${sel('method', 'Method', ['In-depth interview', 'Diary', 'Behavior capture', 'Other'])}${f('sample', 'Sample size')}${f('timeline', 'Timeline')}${f('format', 'Data format and delivery needs', 'ta')}${f('compliance', 'Consent or compliance requirements (IRB, GDPR, APPI)', 'ta')}${f('notes', 'Anything else', 'ta')}<button>Send</button></form><p class="muted">Anicca, Tokyo, Japan · <a href="/terms">Terms</a><a href="/privacy">Privacy</a></p>`));
  }
  if (p === '/terms') return send(res, 200, page(user, 'Terms', `<h1>Pay terms (draft defaults)</h1><div class="card muted">Draft defaults set by the Anicca team. Not legal advice; not reviewed by a lawyer. No buyer contract exists yet and no paid work is available today. Version ${CONSENT_VERSION}.</div><h3>Before you start</h3><p>We show the task, expected hours, your rate and the payout date before you accept a project. Nothing changes for work you have already started. You are not asked to do unpaid training beyond the identity check and the interview.</p><h3>When we start a project</h3><p>We start a project only after a buyer has agreed in writing to pay for it.</p><h3>What you are paid</h3><p>You are paid the rate shown for approved work. Anicca keeps a share of what the buyer pays: draft default 25%, shown per project before you accept.</p><h3>When you are paid</h3><p>Within 14 days after we receive the buyer's payment, by the method shown for the project (fees shown too). You can see each task as submitted, approved or paid.</p><h3>Problems</h3><p>If a payment is late or a task is rejected, send a message through the form on the <a href="/partners">Data partnerships</a> page. We answer within 7 days.</p><h3>Status</h3><p>You work as an independent contractor. The legal position of this arrangement has not been reviewed yet.</p>`));
  if (p === '/privacy') return send(res, 200, page(user, 'Privacy and consent', `<h1>Privacy and consent (draft)</h1><div class="card muted">Version ${CONSENT_VERSION}. Operator: Anicca, Tokyo, Japan. Contact: use the form on the <a href="/partners">Data partnerships</a> page (a dedicated mailbox is not set up yet). Defaults in force: we delete your interview answers within 30 days after you ask us to; payout records are kept as long as accounting rules require. Payout terms: see <a href="/terms">Terms</a>. The formal legal entity name is not final yet. Not legal advice; has not been reviewed by a lawyer.</div><h3>What we collect</h3><p>Account details, an ID photo for manual identity review (deleted from our database when approved), and your interview answers as text. Voice is converted to text in your own browser by its built-in speech recognition (for Chrome this is processed by Google). We do not store audio.</p><h3>Your choices, one by one</h3><p>(1) Store my interview (required to take it). (2) Use it as AI training data. (3) Let the operator license de-identified data to AI labs. You can withdraw (2) and (3) for future use; data already delivered under an earlier agreement may not be recallable.</p><h3>Founder seed data</h3><p>The operator's founder takes the interview first. His answers and feedback are stored as seed and product-test data with his own consent. No other person's data is used this way.</p><h3>Not collected</h3><p>We do not sell data without your consent (3). Buyers see only de-identified interviews, never names or emails.</p><h3>Prolific participants</h3><p>If you come from Prolific, we know you only by your Prolific ID. We do not run an ID check and we do not collect your name, email or payment details; Prolific pays you. Your answers are stored as text under the consents you choose.</p><h3>Interview questions</h3><p>The questions were written by Anicca, in English and Japanese. You may skip any question.</p>`));
  if (p === '/admin/job' && m === 'POST') { if (!user || user.role !== 'admin') return send(res, 403, page(user, 'Admin', 'Admins only.')); const b = await readBody(req); if (b.id) await q('update jobs set open=$1 where id=$2', [b.act === 'open', b.id]); return redirect(res, '/admin'); }

  if (p === '/hub') {
    if (!user || !['buyer', 'admin'].includes(user.role)) return send(res, 403, page(user, 'Data hub', '<h1>Data hub</h1><p>Buyer accounts only. This view is for AI labs licensing consented data.</p>'));
    const st = (await q(`select (select count(*) from users where role='worker') workers,(select count(*) from users where role='worker' and kyc='approved') verified,(select count(*) from interviews i0 join users u0 on u0.id=i0.user_id where i0.ended_at is not null and u0.role='worker') interviews,(select count(*) from interviews i join users u on u.id=i.user_id where i.ended_at is not null and u.role='worker' and u.consent_training and u.consent_labs) licensable`)).rows[0];
    const rows = (await q(`select i.id, u.country, u.skills, count(t.id) answers, coalesce(sum(length(t.text)),0) chars from interviews i join users u on u.id=i.user_id left join turns t on t.interview_id=i.id and t.speaker='worker' where i.ended_at is not null and u.role='worker' and u.consent_training and u.consent_labs group by i.id,u.country,u.skills order by i.id desc limit 100`)).rows;
    const id = url.searchParams.get('i'); let tr = '';
    if (id) { const t = (await q(`select t.speaker,t.text from turns t join interviews i on i.id=t.interview_id join users u on u.id=i.user_id where i.id=$1 and i.ended_at is not null and u.role='worker' and u.consent_training and u.consent_labs order by t.id`, [id])).rows; tr = `<div class="card"><b>Interview #${esc(id)} (de-identified)</b>${t.map(x => `<p><span class="tag">${x.speaker}</span> ${esc(x.text)}</p>`).join('') || '<p>Not available.</p>'}</div>`; }
    return send(res, 200, page(user, 'Data hub', `<h1>Data hub</h1><div class="card">Workers: <b>${st.workers}</b> · ID-verified: <b>${st.verified}</b> · Completed interviews: <b>${st.interviews}</b> · Licensable (consented): <b>${st.licensable}</b></div><p class="muted">Only interviews whose worker consented to training use and lab licensing are listed. Names and emails are never shown.</p>${tr}${rows.map(r => `<div class="card">Interview #${r.id} · ${esc(r.country || 'n/a')} · skills: ${esc(r.skills || 'n/a')} · ${r.answers} answers, ${r.chars} chars · <a href="/hub?i=${r.id}">View transcript</a></div>`).join('') || '<div class="card">No licensable interviews yet.</div>'}`));
  }
  if (p === '/admin') {
    if (!user || user.role !== 'admin') return send(res, 403, page(user, 'Admin', 'Admins only.'));
    if (m === 'POST') { const b = await readBody(req); if (b.id && ['approved', 'rejected'].includes(b.act)) await q('update users set kyc=$1,kyc_note=$2,kyc_doc=case when $1=\'approved\' then null else kyc_doc end where id=$3 and kyc=\'pending\'', [b.act, (b.note || '').slice(0, 200), b.id]); return redirect(res, '/admin'); }
    const pend = (await q("select id,email,name,country,kyc_doc from users where kyc='pending' order by id")).rows;
    const jl = (await q('select id,title,open from jobs order by id')).rows;
    const inq = (await q('select * from inquiries order by id desc limit 50')).rows;
    const inqHtml = '<h2>Partner inquiries</h2>' + (inq.map(i => `<div class="card"><b>${esc(i.company)}</b> · ${esc(i.name)} · ${esc(i.email)} · ${esc(i.role)}<br>Use: ${esc(i.use_case)} · Method: ${esc(i.method)} · Sample: ${esc(i.sample)} · Timeline: ${esc(i.timeline)} · Lang: ${esc(i.languages)}<br>Population: ${esc(i.population)}<br>Format: ${esc(i.format)}<br>Compliance: ${esc(i.compliance)}<br>Notes: ${esc(i.notes)}<br><span class="muted">${i.created_at}</span></div>`).join('') || '<div class="card">None yet.</div>');
    const jobsHtml = '<h2>Listings</h2>' + jl.map(j => `<div class="card">${esc(j.title)} <b>${j.open ? 'open' : 'closed'}</b><form method="post" action="/admin/job" style="display:inline"><input type="hidden" name="id" value="${j.id}"><button name="act" value="${j.open ? 'close' : 'open'}" class="sec">${j.open ? 'Close' : 'Reopen'}</button></form></div>`).join('');
    return send(res, 200, page(user, 'Admin', `<h1>ID review queue</h1>${inqHtml}${jobsHtml}<h2>ID checks</h2>${pend.map(u => `<div class="card"><b>${esc(u.email)}</b> ${esc(u.name)} ${esc(u.country)}<br><img src="${esc(u.kyc_doc)}" style="max-width:100%;max-height:420px"><form method="post"><input type="hidden" name="id" value="${u.id}"><input name="note" placeholder="Reason if rejecting"><button name="act" value="approved">Approve</button> <button name="act" value="rejected" class="sec">Reject</button></form></div>`).join('') || '<div class="card">Nothing pending.</div>'}`));
  }
  return send(res, 404, page(user, 'Not found', '<h1>Not found</h1>'));
}

init().then(() => {
  http.createServer((req, res) => { route(req, res).catch(e => { console.error(e); if (!res.headersSent) { res.writeHead(500); res.end('Server error'); } }); }).listen(PORT, () => console.log('listening', PORT));
}).catch(e => { console.error('init failed', e.message); process.exit(1); });
