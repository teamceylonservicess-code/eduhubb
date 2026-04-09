/* ============================================
   EXAM TRACKER - COMPLETE WORKING ENGINE
   ============================================ */
'use strict';

const EXAM_DATE = new Date('2026-08-10T00:00:00');
const PREP_START = new Date('2026-01-01T00:00:00');
const STORAGE = {
  tasks: 'examTasks',
  time: 'examTimeLogs',
  goals: 'examGoals',
  focus: 'examFocus',
  events: 'examEvents',
  theme: 'examTheme',
  sessions: 'examSessions'
};

// === SAFE HELPERS ===
const el = id => document.getElementById(id);
const txt = (id, v) => { const e = el(id); if(e) e.textContent = v; return e; };
const val = (id) => { const e = el(id); return e ? e.value : ''; };
const today = () => new Date().toISOString().split('T')[0];
const yesterday = () => { const d = new Date(); d.setDate(d.getDate()-1); return d.toISOString().split('T')[0]; };
const minToHM = m => m >= 60 ? `${Math.floor(m/60)}h ${m%60}m` : `${m}m`;
const shortDate = ds => new Date(ds+'T00:00:00').toLocaleDateString('en-US', {month:'short', day:'numeric'});
const fullDate = d => d.toLocaleDateString('en-US', {weekday:'long', year:'numeric', month:'long', day:'numeric'});
const load = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const toast = (msg, type='success') => {
  let c = el('toast-c'); 
  if(!c) { c = document.createElement('div'); c.id='toast-c'; c.style.cssText='position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;'; document.body.appendChild(c); }
  const t = document.createElement('div');
  t.style.cssText = `padding:12px 18px;border-radius:8px;color:#fff;font-weight:500;font-size:0.9rem;box-shadow:0 4px 12px rgba(0,0,0,0.3);animation:fadeIn 0.3s;background:${type==='success'?'#10b981':type==='error'?'#ef4444':'#3b82f6'};`;
  t.textContent = msg; c.appendChild(t); setTimeout(()=>t.remove(), 2500);
};

// === GLOBAL STATE ===
let tasks = load(STORAGE.tasks) || {};
let timeLogs = load(STORAGE.time) || {};
let goalConfig = load(STORAGE.goals) || { study: 4200, phone: 1440, task: 30, badge: null, badgeExp: null };
let eventsList = load(STORAGE.events) || [];
let focus = load(STORAGE.focus) || { running: false, phase: 'work', timeLeft: 1500, endTime: null };
let calDate = new Date();

// === INIT ===
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  txt('currentDate', fullDate(new Date()));
  
  const page = window.location.pathname.split('/').pop() || 'index.html';
  const pages = {
    'index.html': initDash,
    'tasks.html': initTasks,
    'time.html': initTime,
    'goals.html': initGoals,
    'admin.html': initAdmin,
    'focus.html': initFocus,
    'events.html': initEvents
  };
  if(pages[page]) pages[page]();
  
  initFloatingTimer();
  document.addEventListener('click', e => {
    const btn = el('menuToggle');
    const nav = el('sidebar');
    if(btn && nav && (btn.contains(e.target) || e.target.matches('.menu-toggle'))) nav.classList.toggle('open');
    if(nav && !nav.contains(e.target) && !btn.contains(e.target)) nav.classList.remove('open');
  });
});

function initTheme() {
  if(load(STORAGE.theme)==='light') document.body.classList.add('light-mode');
  const tgl = el('themeToggle');
  if(tgl) tgl.onclick = () => {
    const isL = document.body.classList.toggle('light-mode');
    save(STORAGE.theme, isL ? 'light' : 'dark');
    tgl.querySelector('i').className = isL ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    if(el('dashboardChart')) initChart();
    if(el('timeChart')) initLineChart();
  };
}

// ==========================================
// 1. DASHBOARD
// ==========================================
function initDash() {
  updateCounter(); updateTotalStudy(); updateYest(); updateTaskStats(); renderTasks(); renderBadge(); initChart();
}

function updateCounter() {
  const now = new Date(), diff = EXAM_DATE - now;
  if(diff <= 0) return;
  const d = Math.ceil(diff/864e5), w = (diff/6048e5).toFixed(1), h = Math.ceil(diff/36e5);
  txt('daysRemaining', d); txt('weeksRemaining', w); txt('hoursRemaining', h.toLocaleString());
  
  const total = Math.ceil((EXAM_DATE - PREP_START)/864e5);
  const elapsed = total - d;
  const pct = Math.max(0, Math.min(100, Math.round((elapsed/total)*100)));
  txt('progressPercent', pct+'%');
  if(el('progressFill')) el('progressFill').style.width = pct+'%';
  txt('startDate', PREP_START.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}));
}

function updateTotalStudy() {
  let m = 0; Object.values(timeLogs).forEach(l => { if(l?.study) m += l.study; });
  txt('totalStudiedHours', minToHM(m));
}

function updateYest() {
  const l = timeLogs[yesterday()];
  const ys = txt('yesterdayStudyTime', l ? minToHM(l.study) : '--');
  const yp = txt('yesterdayPhoneTime', l ? minToHM(l.phone) : '--');
  if(ys) ys.style.color = l?.study ? 'var(--accent-green)' : 'var(--text-muted)';
  if(yp) yp.style.color = l?.phone ? 'var(--accent-red)' : 'var(--text-muted)';
}

function updateTaskStats() {
  const t = tasks[today()] || [], c = t.filter(x=>x.completed).length;
  txt('completedTasks', `${c}/${Math.max(t.length,10)}`);
  let s=0, d=new Date();
  while(true) { const k=d.toISOString().split('T')[0]; if(timeLogs[k]?.study>0){s++;d.setDate(d.getDate()-1);} else break; }
  txt('studyStreak', s);
}

function renderTasks() {
  const box = el('todayTasksPreview'); if(!box) return;
  const t = tasks[today()] || [];
  if(!t.length) { box.innerHTML='<p class="empty-state"><i class="fa-solid fa-inbox"></i> No tasks. <a href="tasks.html">Add →</a></p>'; return; }
  box.innerHTML = t.map((t,i)=>`<div class="task-preview-item ${t.completed?'completed':''}"><div class="task-check ${t.completed?'checked':''}" data-i="${i}"><i class="fa-solid fa-check"></i></div><span class="task-text">${t.text}</span></div>`).join('');
  box.querySelectorAll('.task-check').forEach(b => b.onclick = () => {
    tasks[today()][b.dataset.i].completed = !tasks[today()][b.dataset.i].completed;
    save(STORAGE.tasks, tasks); renderTasks(); updateTaskStats();
  });
}

function renderBadge() {
  const b = el('dashBadge'); if(!b) return;
  if(goalConfig.badge && new Date(goalConfig.badgeExp) > new Date()) {
    b.className = `badge-mini show ${goalConfig.badge}`;
    b.querySelector('span').textContent = goalConfig.badge.charAt(0).toUpperCase()+goalConfig.badge.slice(1)+' Badge';
  } else b.classList.remove('show');
}

function initChart() {
  const c = el('dashboardChart'); if(!c) return;
  const ctx = c.getContext('2d');
  if(window._dc) window._dc.destroy();
  const il = document.body.classList.contains('light-mode');
  const lbl=[], sd=[], pd=[];
  for(let i=9;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=d.toISOString().split('T')[0];lbl.push(shortDate(k));const l=timeLogs[k]||{study:0,phone:0};sd.push(l.study);pd.push(l.phone);}
  window._dc = new Chart(ctx, {
    type:'bar', data:{labels:lbl, datasets:[{label:'Study',data:sd,backgroundColor:'#34d399',borderRadius:6},{label:'Phone',data:pd,backgroundColor:'#f87171',borderRadius:6}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{labels:{color:il?'#555':'#aaa'}}}, scales:{x:{ticks:{color:il?'#555':'#aaa'},grid:{display:false}},y:{ticks:{color:il?'#555':'#aaa'},grid:{color:il?'#ddd':'#333'},beginAtZero:true}}}
  });
}

// ==========================================
// 2. TASKS PAGE
// ==========================================
function initTasks() {
  const inp = el('taskDate'); if(inp) inp.value = today();
  el('prevDay')?.addEventListener('click', ()=>shiftDate(-1));
  el('nextDay')?.addEventListener('click', ()=>shiftDate(1));
  el('addTaskBtn')?.addEventListener('click', addTask);
  el('taskInput')?.addEventListener('keypress', e=>{if(e.key==='Enter')addTask();});
  renderTaskList();
}

function shiftDate(d) {
  const i = el('taskDate'); if(!i) return;
  const dt = new Date(i.value+'T00:00:00'); dt.setDate(dt.getDate()+d); i.value = dt.toISOString().split('T')[0]; renderTaskList();
}

function renderTaskList() {
  const list = el('taskList'); const cnt = el('taskCount');
  const d = el('taskDate')?.value || today(); const t = tasks[d] || [];
  if(cnt) cnt.textContent = t.length;
  const btn = el('addTaskBtn'); if(btn) btn.disabled = t.length >= 10;
  
  if(!t.length) { list.innerHTML='<div class="empty-state full-empty"><i class="fa-regular fa-clipboard"></i><p>No tasks</p></div>'; }
  else {
    list.innerHTML = t.map((t,i)=>`<div class="task-item ${t.completed?'completed':''}"><span class="task-number">${i+1}</span><div class="task-check-lg ${t.completed?'checked':''}" data-t="${i}"><i class="fa-solid fa-check"></i></div><span class="task-text-content">${t.text}</span><button class="task-delete" data-d="${i}"><i class="fa-solid fa-trash"></i></button></div>`).join('');
    list.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{tasks[d][b.dataset.t].completed=!tasks[d][b.dataset.t].completed;save(STORAGE.tasks,tasks);renderTaskList();});
    list.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{tasks[d].splice(b.dataset.d,1);save(STORAGE.tasks,tasks);renderTaskList();});
  }
  
  const done=t.filter(x=>x.completed).length;
  txt('totalCompleted', done); txt('totalPending', t.length-done); txt('completionRate', t.length?Math.round(done/t.length*100)+'%':'0%');
}

function addTask() {
  const i = el('taskInput'); if(!i) return; const t = i.value.trim(); if(!t) return;
  const d = el('taskDate').value || today(); if(!tasks[d]) tasks[d]=[];
  if(tasks[d].length>=10) return toast('Max 10 tasks/day','error');
  tasks[d].push({text:t,completed:false}); save(STORAGE.tasks,tasks); i.value=''; renderTaskList(); toast('Task added');
}

// ==========================================
// 3. TIME & CALENDAR PAGE
// ==========================================
function initTime() {
  el('saveTimeBtn')?.addEventListener('click', saveTimeEntry);
  if(el('timeDate')) el('timeDate').value = today();
  const t = timeLogs[today()]; if(t) { txt('studyHours',Math.floor(t.study/60)); txt('studyMinutes',t.study%60); txt('phoneHours',Math.floor(t.phone/60)); txt('phoneMinutes',t.phone%60); }
  el('prevMonth')?.addEventListener('click', ()=>{calDate.setMonth(calDate.getMonth()-1);renderCal();});
  el('nextMonth')?.addEventListener('click', ()=>{calDate.setMonth(calDate.getMonth()+1);renderCal();});
  initLineChart(); renderCal(); updateTimeStats();
}

function saveTimeEntry() {
  const d = el('timeDate').value;
  const s = (parseInt(el('studyHours').value)||0)*60 + (parseInt(el('studyMinutes').value)||0);
  const p = (parseInt(el('phoneHours').value)||0)*60 + (parseInt(el('phoneMinutes').value)||0);
  if(s===0 && p===0) return toast('Enter time first','error');
  timeLogs[d]={study:s,phone:p}; save(STORAGE.time,timeLogs); toast('Saved!'); initLineChart(); renderCal(); updateTimeStats();
}

function initLineChart() {
  const c = el('timeChart'); if(!c) return; const ctx=c.getContext('2d');
  if(window._lc) window._lc.destroy();
  const il=document.body.classList.contains('light-mode');
  const lbl=[],sd=[],pd=[];
  for(let i=9;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=d.toISOString().split('T')[0];lbl.push(shortDate(k));const l=timeLogs[k]||{study:0,phone:0};sd.push(l.study);pd.push(l.phone);}
  window._lc = new Chart(ctx, {
    type:'line', data:{labels:lbl,datasets:[{label:'Study',data:sd,borderColor:'#34d399',backgroundColor:'rgba(52,211,153,0.1)',tension:0.4,fill:true},{label:'Phone',data:pd,borderColor:'#f87171',backgroundColor:'rgba(248,113,113,0.1)',tension:0.4,fill:true}]},
    options:{responsive:true, maintainAspectRatio:false, plugins:{legend:{labels:{color:il?'#555':'#aaa'}}}, scales:{x:{ticks:{color:il?'#555':'#aaa'},grid:{display:false}},y:{ticks:{color:il?'#555':'#aaa'},grid:{color:il?'#ddd':'#333'},beginAtZero:true}}}
  });
}

function renderCal() {
  const g=el('calendarGrid'); const t=el('calendarMonthYear'); if(!g||!t) return;
  const y=calDate.getFullYear(), m=calDate.getMonth(); t.textContent=calDate.toLocaleDateString('en-US',{month:'long',year:'numeric'});
  let h='<div class="calendar-header-cell">Su</div><div class="calendar-header-cell">Mo</div><div class="calendar-header-cell">Tu</div><div class="calendar-header-cell">We</div><div class="calendar-header-cell">Th</div><div class="calendar-header-cell">Fr</div><div class="calendar-header-cell">Sa</div>';
  for(let i=0;i<new Date(y,m,1).getDay();i++) h+='<div class="calendar-cell empty"></div>';
  for(let d=1;d<=new Date(y,m+1,0).getDate();d++){
    const ds=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`, l=timeLogs[ds];
    h+=`<div class="calendar-cell ${ds===today()?'today':''} ${l?.study?'has-study':''} ${l?.phone?'has-phone':''}">${d}</div>`;
  }
  g.innerHTML=h;
}

function updateTimeStats() {
  let st=0,ph=0,bd=0,bs='--';
  for(let i=0;i<10;i++){const k=new Date();k.setDate(k.getDate()-i);const ds=k.toISOString().split('T')[0],l=timeLogs[ds];if(l){st+=l.study;ph+=l.phone;if(l.study>bd){bd=l.study;bs=shortDate(ds)+' ('+minToHM(l.study)+')';}}}
  txt('totalStudy',minToHM(st)); txt('totalPhone',minToHM(ph)); txt('ratioDisplay',ph?(st/ph).toFixed(1)+':1':'--'); txt('bestDay',bd?bs:'--');
}

// ==========================================
// 4. GOALS & BADGES PAGE
// ==========================================
function initGoals() { resetWeek(); updateGoalUI(); }

function resetWeek() {
  const now=new Date(), day=now.getDay(), diff=day===0?0:7-day;
  const nextSun=new Date(now); nextSun.setDate(nextSun.getDate()+diff); nextSun.setHours(12,0,0,0);
  if(!goalConfig.badgeExp || new Date(goalConfig.badgeExp)<now) {
    goalConfig.badgeExp = nextSun.toISOString(); goalConfig.badge = null;
    save(STORAGE.goals, goalConfig);
  }
}

function updateGoalUI() {
  const start = new Date(goalConfig.badgeExp); start.setDate(start.getDate()-7); // Approx week start
  let ws=0,wp=0,wt=0;
  Object.keys(timeLogs).forEach(d=>{const dt=new Date(d+'T00:00:00');if(dt>=start && dt<new Date()){ws+=timeLogs[d].study;wp+=timeLogs[d].phone;}});
  Object.keys(tasks).forEach(d=>{const dt=new Date(d+'T00:00:00');if(dt>=start && dt<new Date()){wt+=tasks[d].filter(t=>t.completed).length;}});
  
  let met=0; if(ws>=goalConfig.study) met++; if(wp<=goalConfig.phone) met++; if(wt>=goalConfig.task) met++;
  if(met===3 && !goalConfig.badge) goalConfig.badge='gold';
  else if(met===2 && !goalConfig.badge) goalConfig.badge='silver';
  else if(met===1 && !goalConfig.badge) goalConfig.badge='bronze';
  save(STORAGE.goals, goalConfig);

  txt('targetStudy',minToHM(goalConfig.study)); txt('targetPhone','< '+minToHM(goalConfig.phone)); txt('targetTasks','≥ '+goalConfig.task);
  txt('currentStudy',minToHM(ws)); txt('currentPhone',minToHM(wp)); txt('currentTasks',wt);
  if(el('progressStudy')) el('progressStudy').style.width=Math.min(ws/goalConfig.study*100,100)+'%';
  if(el('progressPhone')) el('progressPhone').style.width=Math.min(wp/goalConfig.phone*100,100)+'%';
  if(el('progressTasks')) el('progressTasks').style.width=Math.min(wt/goalConfig.task*100,100)+'%';
  
  const bc=el('currentBadge'); if(!bc) return;
  const bi=bc.querySelector('.badge-icon'); bi.className='fa-solid fa-medal badge-icon';
  if(goalConfig.badge) bi.classList.add('badge-'+goalConfig.badge); else bi.classList.add('badge-none');
  bc.querySelector('h3').textContent=goalConfig.badge?goalConfig.badge.charAt(0).toUpperCase()+goalConfig.badge.slice(1)+' Badge':'No Badge';
  bc.querySelector('p').textContent=`Valid until: ${new Date(goalConfig.badgeExp).toLocaleString()}`;
}

// ==========================================
// 5. ADMIN PAGE
// ==========================================
function initAdmin() {
  txt('adminStudy',goalConfig.study); txt('adminPhone',goalConfig.phone); txt('adminTasks',goalConfig.task);
  el('goalSettingsForm')?.addEventListener('submit', e=>{
    e.preventDefault();
    goalConfig.study=+el('adminStudy').value; goalConfig.phone=+el('adminPhone').value; goalConfig.task=+el('adminTasks').value;
    save(STORAGE.goals,goalConfig); toast('Goals Updated');
  });
  el('resetBadgeBtn')?.addEventListener('click', ()=>{goalConfig.badge=null;save(STORAGE.goals,goalConfig);toast('Badge Reset','info');});
  el('clearAllBtn')?.addEventListener('click', ()=>{if(confirm('Clear ALL data?')){localStorage.clear();location.reload();}});
  el('exportDataBtn')?.addEventListener('click', ()=>{
    const b=new Blob([JSON.stringify({tasks,timeLogs,goalConfig,events:eventsList})],{type:'application/json'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=`exam_backup_${today()}.json`; a.click();
  });
}

// ==========================================
// 6. FOCUS TIMER PAGE
// ==========================================
function initFocus() {
  document.querySelectorAll('.mode-btn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.mode-btn').forEach(x=>x.classList.remove('active')); b.classList.add('active');
    setFocusPhase(b.dataset.mode);
  });
  el('timerStart')?.addEventListener('click', toggleTimer);
  el('timerReset')?.addEventListener('click', resetTimer);
  el('timerMinimize')?.addEventListener('click', ()=>{save('focusMin','true');if(el('floatingTimer'))el('floatingTimer').classList.remove('hidden');});
  el('floatStart')?.addEventListener('click', toggleTimer);
  el('floatReset')?.addEventListener('click', resetTimer);
  el('restoreFloat')?.addEventListener('click', ()=>{save('focusMin','false');location.href='focus.html';});
  renderFocus(); setInterval(renderFocus, 1000); renderSessions();
}

function setFocusPhase(m) { focus={running:false,phase:m,timeLeft:m==='work'?1500:m==='short'?300:900,endTime:null}; save(STORAGE.focus,focus); renderFocus(); }
function toggleTimer() {
  if(focus.running) { focus.running=false; focus.endTime=null; }
  else { focus.endTime=Date.now()+focus.timeLeft*1000; focus.running=true; }
  save(STORAGE.focus,focus);
}
function resetTimer() { focus.running=false; focus.timeLeft=focus.phase==='work'?1500:focus.phase==='short'?300:900; focus.endTime=null; save(STORAGE.focus,focus); }

function renderFocus() {
  if(focus.running && focus.endTime) {
    focus.timeLeft = Math.max(0, Math.ceil((focus.endTime-Date.now())/1000));
    if(focus.timeLeft===0) { focus.running=false; focus.endTime=null; save(STORAGE.focus,focus); toast('Focus complete!'); logSession(); }
  }
  const m=focus.timeLeft, txtVal=`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  txt('timerText',txtVal); txt('timerStatus',focus.running?'Running...':'Ready');
  if(el('timerStart')) el('timerStart').innerHTML=focus.running?'<i class="fa-solid fa-pause"></i> Pause':'<i class="fa-solid fa-play"></i> Start';
  if(el('timerProgress')) { const prog=100-(focus.timeLeft/(focus.phase==='work'?1500:focus.phase==='short'?300:900))*100; el('timerProgress').style.strokeDashoffset=282.7-(282.7*prog/100); }
  txt('floatTime',txtVal); txt('floatMode',focus.phase==='work'?'Focus':focus.phase==='short'?'Short Break':'Long Break');
  if(el('floatStart')) el('floatStart').innerHTML=focus.running?'<i class="fa-solid fa-pause"></i>':'<i class="fa-solid fa-play"></i>';
}

function logSession() {
  const d=today(), s=load(STORAGE.sessions+d)||[]; s.push({time:new Date().toLocaleTimeString()}); save(STORAGE.sessions+d,s);
  if(!timeLogs[d]) timeLogs[d]={study:0,phone:0}; timeLogs[d].study+=25; save(STORAGE.time,timeLogs);
  renderSessions();
}

function renderSessions() { const l=el('sessionsList'); if(!l) return; const s=load(STORAGE.sessions+today())||[]; l.innerHTML=s.length?s.map(x=>`<div class="task-preview-item"><span>${x.time}</span> - 25m</div>`).join(''):'<p class="empty-state">No sessions today</p>'; }

// ==========================================
// 7. EVENTS PAGE
// ==========================================
function initEvents() {
  document.querySelectorAll('.tab-btn').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('.tab-btn').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(x=>x.classList.remove('active'));
    b.classList.add('active'); el(b.dataset.tab==='add'?'tabAdd':'tabView').classList.add('active');
    if(b.dataset.tab==='view') renderEvents();
  });
  el('eventForm')?.addEventListener('submit', e=>{
    e.preventDefault();
    eventsList.push({id:Date.now(), name:el('eventName').value, date:el('eventDate').value, time:el('eventTime').value});
    save(STORAGE.events, eventsList); e.target.reset(); renderEvents(); toast('Event Added');
  });
  renderEvents();
}

function renderEvents() {
  const l=el('eventsList'); if(!l) return;
  if(!eventsList.length) { l.innerHTML='<p class="empty-state"><i class="fa-regular fa-calendar"></i>No events</p>'; return; }
  eventsList.sort((a,b)=>new Date(a.date+'T'+a.time)-new Date(b.date+'T'+b.time));
  l.innerHTML=eventsList.map(ev=>`<div class="event-card"><div class="event-info"><h3><i class="fa-solid fa-calendar-day"></i> ${ev.name}</h3><p class="text-muted">${ev.date} at ${ev.time}</p></div><div class="event-countdown" data-t="${ev.date}T${ev.time}"></div><button class="event-delete" data-id="${ev.id}"><i class="fa-solid fa-trash"></i></button></div>`).join('');
  l.querySelectorAll('.event-delete').forEach(b=>b.onclick=()=>{eventsList=eventsList.filter(e=>e.id!=b.dataset.id);save(STORAGE.events,eventsList);b.closest('.event-card').remove();toast('Deleted','info');});
  startCountdowns();
}

function startCountdowns() {
  const targets=document.querySelectorAll('.event-countdown');
  const upd=()=>{targets.forEach(el=>{const now=new Date(),t=new Date(el.dataset.t),d=t-now;if(d<=0){el.innerHTML='<span class="text-muted">Passed</span>';return;}const dd=Math.floor(d/864e5),hh=Math.floor((d%864e5)/36e5),mm=Math.floor((d%36e5)/6e4),ss=Math.floor((d%6e4)/1e3);el.innerHTML=`<div class="countdown-item"><span>${dd}</span><small>D</small></div><div class="countdown-item"><span>${String(hh).padStart(2,'0')}</span><small>H</small></div><div class="countdown-item"><span>${String(mm).padStart(2,'0')}</span><small>M</small></div><div class="countdown-item"><span>${String(ss).padStart(2,'0')}</span><small>S</small></div>`;});};
  upd(); setInterval(upd,1000);
}

// ==========================================
// 8. FLOATING TIMER (ALL PAGES)
// ==========================================
function initFloatingTimer() {
  if(localStorage.getItem('focusMin')!=='true' || !el('floatingTimer')) return;
  loadFocus(); setInterval(renderFocus,1000);
  el('restoreFloat')?.addEventListener('click',()=>{el('floatingTimer').classList.add('hidden');localStorage.setItem('focusMin','false');});
  // Drag logic
  let ox,oy,dr=false;
  const f=el('floatingTimer');
  f.onmousedown=e=>{dr=true;ox=e.clientX-f.offsetLeft;oy=e.clientY-f.offsetTop;f.style.cursor='grabbing';};
  window.onmousemove=e=>{if(dr){f.style.left=(e.clientX-ox)+'px';f.style.top=(e.clientY-oy)+'px';f.style.right='auto';f.style.bottom='auto';}};
  window.onmouseup=()=>{dr=false;f.style.cursor='grab';};
}

function loadFocus() { const f=load(STORAGE.focus); if(f) Object.assign(focus,f); }