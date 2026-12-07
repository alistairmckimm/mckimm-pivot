/* ================================================================
   McKimm Civil - Who can see which job (added 15 Nov 2026)
   - Users page: one row per person with their jobs, a timesheet switch and a
     personal phone link (replaces the old table that only showed an access count).
   - Job access: click the people icon next to a job in the sidebar to add or
     remove people from that job.
   - Personal phone link: McKimm-Field.html?user=Name opens the phone as that
     person and keeps it on them (they cannot pick another name).
   Edits are saved on this device straight away (see persistOperatorConfig in
   mckimm-core.js). Press "Publish changes to team" once to send them to the phones.
   Loaded after mckimm-core.js and mckimm-projects.js.
   ================================================================ */
(function(){
  if (typeof OPERATOR_CONFIG === "undefined" || typeof USERS === "undefined") return;

  const TS = "MCK-Daily-Timesheet";
  const jq = s => String(s).replace(/\\/g,"\\\\").replace(/'/g,"\\'");   // for onclick="fn('...')"
  const activeJobs = () => PROJECT_LOCATIONS.filter(p => p !== "Other (see comments)");
  const isRestricted = u => !!OPERATOR_CONFIG[u] && OPERATOR_CONFIG[u].fullAccess !== true;
  const jobsOf = u => isRestricted(u) ? (OPERATOR_CONFIG[u].projects || []) : activeJobs();

  ensureRestrictedDefaults();   // everyone except the owner starts restricted (see mckimm-core.js)

  /* ---------- personal phone link: open the phone as one person and keep it on them ---------- */
  function phoneLinkFor(u){
    let base;
    try { base = new URL("McKimm-Field.html", location.href).href; } catch(e){ base = "McKimm-Field.html"; }
    const sp = (window.MCK_SYNC && MCK_SYNC.linkParam) ? MCK_SYNC.linkParam() : "";
    return base + "?user=" + encodeURIComponent(u) + (sp ? "&" + sp : "");
  }
  try {
    const q = new URLSearchParams(location.search);
    const who = q.get("user");
    if (q.get("unlock") === "1") { delete STATE.lockedUser; save(); }
    else if (who && USERS.indexOf(who) > -1) { STATE.currentUser = who; STATE.lockedUser = who; save(); }
  } catch(e){}

  function copyPhoneLink(u){
    const link = phoneLinkFor(u);
    const done = () => toast("Phone link for " + u + " copied (it includes the sync key, so send it only to them). Ask them to open it once.");
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(link).then(done, () => window.prompt("Copy this link:", link)); return; }
    } catch(e){}
    window.prompt("Copy this link:", link);
  }

  /* ---------- changing access ---------- */
  function setUserJob(u, job, on){
    const c = OPERATOR_CONFIG[u];
    if (!c || c.fullAccess === true) return false;
    const set = new Set(c.projects || []);
    if (on) set.add(job); else set.delete(job);
    c.projects = Array.from(set);
    try {   // people on the onboarding gate also owe the SOPs for each job they are put on
      if (on && Array.isArray(c.requireOnboarding) && window.MCK_JOB && MCK_JOB.jobFor && MCK_JOB.requirements) {
        const jf = MCK_JOB.jobFor(job);
        if (jf) { const docs = MCK_JOB.requirements(jf).docs || []; c.requireSops = Array.from(new Set((c.requireSops || []).concat(docs))); c.templates = Array.from(new Set((c.templates || []).concat(docs))); }
      }
    } catch(e){}
    persistOperatorConfig();
    return true;
  }
  function setUserTimesheet(u, on){
    const c = OPERATOR_CONFIG[u];
    if (!c || c.fullAccess === true) return;
    const set = new Set(c.templates || []);
    if (on) set.add(TS); else set.delete(TS);
    c.templates = Array.from(set);
    persistOperatorConfig();
    toast(on ? u + " now has the timesheet" : u + " has the daily report only (no timesheet)");
    render();
  }
  function restrictUser(u){
    if (!confirm("Give " + u + " a restricted phone? They will only see the jobs and forms you choose, with no Admin or Supervisor menu.")) return;
    const w = OPERATOR_CONFIG["William Westaway"];
    const base = w && Array.isArray(w.templates) ? w.templates.filter(t => t !== TS) : ["MCK-Daily-Report"];
    const ob = (window.MCK_GATE && MCK_GATE.DEFAULT_ONBOARDING) || [];
    OPERATOR_CONFIG[u] = { projects: [], templates: base.concat(ob.filter(x => base.indexOf(x) < 0)), fullAccess: false, requireOnboarding: ob.slice(), requireSops: [] };
    persistOperatorConfig();
    toast(u + " is now a restricted phone user. Choose their jobs, then publish.");
    closeModal(); render(); openUserJobs(u);
  }
  function liftUserRestriction(u){
    if (!confirm("Give " + u + " full access (every job and form, with the Admin menu)?")) return;
    OPERATOR_CONFIG[u] = { projects: [], templates: [], fullAccess: true };
    persistOperatorConfig();
    closeModal(); render();
  }

  /* ---------- one job: who can see it ---------- */
  function jobAccessBody(job){
    const ordered = USERS.filter(isRestricted).concat(USERS.filter(u => !isRestricted(u)));
    const rows = ordered.map(u => {
      if (isRestricted(u)) {
        const on = (OPERATOR_CONFIG[u].projects || []).indexOf(job) > -1;
        return `<label style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--border,#e5e7eb);font-size:14px;cursor:pointer">
          <input type="checkbox" ${on ? "checked" : ""} onchange="MCK_ACCESS.toggleJob('${jq(u)}','${jq(job)}',this.checked)">
          <span style="flex:1"><strong>${esc(u)}</strong></span><span class="status ${on ? "ok" : ""}" id="ja-${esc(u).replace(/[^a-z0-9]/gi,"")}">${on ? "Can see it" : "Can't see it"}</span></label>`;
      }
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--border,#e5e7eb);font-size:14px;color:var(--muted)">
        <span style="flex:1">${esc(u)}</span><span class="status ok">Full access</span>
        <button class="btn sm" onclick="MCK_ACCESS.restrict('${jq(u)}')">Make restricted</button></div>`;
    }).join("");
    return `<p class="hint" style="margin:0 0 10px">Tick the people who should see <b>${esc(job)}</b> on their phone. Untick to take it off them. People with <b>Full access</b> see every job; use <b>Make restricted</b> to choose their jobs.</p>${rows}
      <p class="hint" style="margin:10px 0 0">Changes are saved here straight away. Press <b>Publish changes to team</b> to send them to the phones.</p>`;
  }
  function openJobAccess(job){
    showModal("Who can see: " + job, jobAccessBody(job),
      `<button class="btn" onclick="closeModal();publishTeam()">Publish changes to team</button><button class="btn primary" onclick="closeModal();render()">Done</button>`);
  }

  /* ---------- one person: which jobs they see ---------- */
  function openUserJobs(u){
    if (!isRestricted(u)) {
      showModal("Jobs: " + u, `<p>${esc(u)} has <b>full access</b> and sees every job. To choose their jobs, make their phone restricted.</p>`,
        `<button class="btn ghost" onclick="closeModal()">Close</button><button class="btn primary" onclick="MCK_ACCESS.restrict('${jq(u)}')">Make restricted</button>`);
      return;
    }
    const mine = OPERATOR_CONFIG[u].projects || [];
    const rows = activeJobs().map(j => `<label style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--border,#e5e7eb);font-size:14px;cursor:pointer">
        <input type="checkbox" ${mine.indexOf(j) > -1 ? "checked" : ""} onchange="MCK_ACCESS.toggleJob('${jq(u)}','${jq(j)}',this.checked)"> <span>${esc(j)}</span></label>`).join("");
    showModal("Jobs: " + u, `<p class="hint" style="margin:0 0 10px">Tick the jobs ${esc(u)} can pick on their phone. Changes are saved here straight away; press <b>Publish changes to team</b> to send them.</p>${rows}`,
      `<button class="btn" onclick="MCK_ACCESS.copyLink('${jq(u)}')">Copy phone link</button><button class="btn" onclick="MCK_ACCESS.liftRestriction('${jq(u)}')">Give full access</button><button class="btn primary" onclick="closeModal();render()">Done</button>`);
  }

  function toggleJob(u, job, on){
    if (setUserJob(u, job, on)) {
      const el = document.getElementById("ja-" + String(u).replace(/[^a-z0-9]/gi, ""));
      if (el) { el.textContent = on ? "Can see it" : "Can't see it"; el.className = "status" + (on ? " ok" : ""); }
      toast((on ? "Added " : "Removed ") + u + (on ? " to " : " from ") + job);
    }
  }

  /* ---------- Users page ---------- */
  function chips(u){
    const js = jobsOf(u);
    if (!isRestricted(u)) return `<span class="status ok">Every job</span>`;
    if (!js.length) return `<span class="status bad">No jobs yet</span>`;
    return js.map(j => `<span class="status" style="margin:0 4px 4px 0;display:inline-block">${esc(j)}</span>`).join("");
  }
  function userRow(u){
    const restricted = isRestricted(u);
    const c = OPERATOR_CONFIG[u];
    const hasTs = restricted && (c.templates || []).indexOf(TS) > -1;
    const q = jq(u);
    return `<tr>
      <td><strong>${esc(u)}</strong><div style="font-size:12px;color:var(--muted)">${STATE.forms.filter(f => f.createdBy === u).length} forms</div></td>
      <td style="min-width:200px">${chips(u)}</td>
      <td style="text-align:center">${restricted ? `<label title="Untick to give them the daily report only"><input type="checkbox" ${hasTs ? "checked" : ""} onchange="MCK_ACCESS.timesheet('${q}',this.checked)"> Timesheet</label>` : `<span style="color:var(--muted)">All forms</span>`}</td>
      <td style="white-space:nowrap">
        <button class="btn sm primary" onclick="MCK_ACCESS.userJobs('${q}')">${restricted ? "Jobs" : "Restrict / jobs"}</button>
        ${restricted ? `<button class="btn sm" onclick="MCK_ACCESS.copyLink('${q}')">Copy phone link</button>` : ``}
        <button class="btn sm" onclick="openOperatorAccessEditor('${q}')">Forms</button>
        <button class="btn sm" onclick="removeUser('${q}')">Remove</button></td></tr>`;
  }
  window.renderUsers = function(){
    const crew = USERS.filter(isRestricted), others = USERS.filter(u => !isRestricted(u));
    const table = list => `<div class="list"><table><thead><tr><th>Name</th><th>Jobs they see</th><th>Timesheet</th><th></th></tr></thead><tbody>${list.map(userRow).join("")}</tbody></table></div>`;
    return `
      <div class="crumbs"><span>McKimm Civil Pty Ltd</span><span class="sep">›</span><span>Users</span></div>
      <h1 class="page-title">Users</h1>
      <div class="notice notice-info" style="margin-bottom:14px"><b>Jobs</b> chooses which jobs a person sees on their phone, and you can also click the people icon next to any job in the sidebar. <b>Copy phone link</b> gives a personal link: when they open it, the phone is set to them and cannot be switched to anyone else. <b>Forms</b> chooses which forms they can fill out. Press <b>Publish changes to team</b> once when you have finished, and the phones update the next time they open the app.</div>
      <div class="toolbar">
        <div class="grow"></div>
        ${(OPERATOR_CONFIG_DIRTY || TEAM_CONFIG_DIRTY) ? `<span class="status wait" style="margin-right:8px">Unpublished changes</span>` : ``}
        <button class="btn" onclick="MCK_SYNC.copyCode()" title="Paste this into the red box on a phone that is not connected yet">Copy phone setup code</button>
        <button class="btn" onclick="addUser()">+ Add user</button>
        <button class="btn primary" onclick="publishTeam()">Publish changes to team</button>
      </div>
      <h2 class="section-title">Crew with a restricted phone</h2>
      ${crew.length ? table(crew) : `<p class="hint">Nobody yet. Use <b>Restrict / jobs</b> on a person below.</p>`}
      <h2 class="section-title" style="margin-top:22px">Everyone else (full access)</h2>
      ${others.length ? table(others) : `<p class="hint">Nobody.</p>`}`;
  };

  window.MCK_ACCESS = {
    phoneLinkFor, copyLink: copyPhoneLink, toggleJob, userJobs: openUserJobs, jobAccess: openJobAccess,
    timesheet: setUserTimesheet, restrict: restrictUser, liftRestriction: liftUserRestriction, jobsOf
  };
  window.openJobAccess = openJobAccess;


  /* ---------- Onboarding + read-and-sign gate (added 20 Nov 2026) ----------
     A person whose entry in operator-templates.json has  requireOnboarding: [...]  and/or  requireSops: [...]
     cannot start the Employee Timesheet or Daily Report until they have signed every listed document (current
     version): first the onboarding documents (timekeeping policy, conditions of employment, NDA, ...), then the
     SOPs for their job. Anything already signed elsewhere (e.g. in Dashpivot) is listed under  credited: { id: "note" }
     and does not have to be signed again. Safety forms (incident, pre-starts, the documents themselves) are never
     blocked. Signing is remembered on the phone in STATE.sopLedger, because a person's own forms drop off their phone
     after 24 hours. Full-access users are never blocked. */
  const GATED = ["MCK-Daily-Timesheet", "MCK-Daily-Report"];
  const TIME_ID = "MCK-POL-TIME-01";
  const DEFAULT_ONBOARDING = [TIME_ID, "MCK-Employee-COE", "MCK-Employee-NDA", "MCK-Email-COE", "MCK-HR-Pay"];
  const sigDone = x => !!(x && x.dataUrl);

  /* The first onboarding document: it is the worker's job to fill in the timesheet correctly each day */
  (function addTimekeepingPolicy(){
    if (typeof TEMPLATES === "undefined" || TEMPLATES.some(t => t.id === TIME_ID)) return;
    const N = (id, variant, html) => ({ id, label:"", type:"notice", variant, html });
    TEMPLATES.push({
      id:TIME_ID, name:"Policy - Timekeeping and McKimm Field Use (read this first)", category:"Induction", code:TIME_ID, version:"v1", icon:"⏱",
      workflow:{ type:"linear", columns:["Acknowledged"], default:"Acknowledged" },
      instructions:"Read this first. It explains that filling in your timesheet correctly every day is your job. Then sign at the bottom.",
      summary:{ titleField:"employee", subField:"ack_date" },
      prefillDefaults:{ employee:"@user", ack_date:"@today" },
      sections:[
        { id:"doc", title:"Timekeeping and McKimm Field Use", fields:[
          N("p_hdr", "info", "<p><strong>McKimm Civil Pty Ltd</strong> &nbsp;|&nbsp; Doc: <strong>" + TIME_ID + "</strong> &nbsp;|&nbsp; Version 1 &nbsp;|&nbsp; Owner: Alistair McKimm</p>"),
          N("p_job", "danger", "<h4>1. Your timesheet is your job</h4><p><strong>It is your job to fill in your timesheet correctly, every day you work.</strong> Your pay is worked out from your timesheet. If your timesheet is missing, late or wrong, the pay for those hours is held until it has been checked and corrected, and is then paid in the next pay run. Your pay is late because of it, so do it properly, on the day.</p>"),
          N("p_what", "info", "<h4>2. What goes on it, every day</h4><ul><li>Your <strong>start time</strong>, your <strong>lunch</strong> start and finish, and your <strong>finish time</strong>.</li><li>A <strong>photo of yourself when you arrive on site</strong> and a <strong>photo of yourself when you leave</strong>, taken with the camera. They are your proof that you arrived and left. The app stamps each photo with the date, time and your name.</li><li>At least <strong>3 photos of the work you did</strong> that day.</li><li>Every <strong>job or location</strong> you worked on and the <strong>hours</strong> at each.</li><li>A short <strong>summary of what you did</strong> (tap the microphone and talk), and photos of the work where asked.</li><li>Your <strong>signature</strong> at the bottom to say it is correct.</li></ul>"),
          N("p_when", "info", "<h4>3. When and how</h4><ul><li>Fill it in <strong>on the day you work it</strong>, before you go home. Do not leave it for later in the week.</li><li>Only record <strong>your own hours, and only hours you actually worked</strong>. Never fill in a timesheet for someone else.</li><li>More than 8 ordinary hours in a day, or more than 38 in a week, needs Al's approval first.</li></ul>"),
          N("p_fix", "warning", "<h4>4. If you forget or get it wrong</h4><p>Tell Al as soon as you notice, the same day if you can. Al will check the hours and correct the record. Repeated missed or incorrect timesheets lead to a reminder, then a written warning, then further action.</p>"),
          N("p_rec", "info", "<h4>5. What the app records</h4><p>McKimm Field records what you enter, the time you entered it, and your clock-in and clock-off photos. It does <strong>not</strong> track your location. You will be given at least 14 days' written notice before any location tracking is ever started.</p>"),
          N("p_gate", "info", "<h4>6. Before you can fill in a timesheet</h4><p>The app will not open the timesheet until you have read and signed the onboarding documents, then the SOPs and safe work procedures for your job. Do those first. They are in the list you will be shown.</p>")
        ]},
        { id:"ack", title:"Acknowledgement", fields:[
          { id:"employee", label:"Employee", type:"select", options:USERS, required:true },
          { id:"ack_date", label:"Date", type:"date", required:true },
          N("p_ack", "warning", "<p>I have read this policy. I understand that filling in my timesheet correctly each day is my job, and what happens to my pay if I do not.</p>"),
          { id:"ack_questions", label:"Questions (optional)", type:"textarea" },
          { id:"acknowledge_signature", label:"Employee signature", type:"signature", required:true }
        ]}
      ]
    });
  })();

  function firstSigId(t){ let id = null; ((t && t.sections) || []).forEach(s => (s.fields || []).forEach(f => { if (!id && f.type === "signature") id = f.id; })); return id; }
  function cfgOf(u){ const c = OPERATOR_CONFIG[u]; return c && c.fullAccess !== true ? c : null; }
  function onboardReq(u){ const c = cfgOf(u); return c && Array.isArray(c.requireOnboarding) ? c.requireOnboarding : []; }
  function sopReq(u){ const c = cfgOf(u); return c && Array.isArray(c.requireSops) ? c.requireSops : []; }
  function allReq(u){ return onboardReq(u).concat(sopReq(u)); }
  /* "Before you start" list (8 Dec 2026): the onboarding documents and job SOPs the gate needs, plus every SOP and SWMS on the person's
     form list. Only the first group blocks timesheets and daily reports; the rest is a visible to-do on the phone so people can work
     through it before they start a job. Documents with no signature field cannot be signed, so they are left off. */
  function todoList(u){
    const c = cfgOf(u); if (!c) return [];
    const ids = [].concat(onboardReq(u), sopReq(u), (c.templates || []).filter(id => /^MCK-(SOP|SWMS)-/.test(id)));
    const seen = {};
    return ids.filter(id => { if (seen[id]) return false; seen[id] = 1; const t = templateById(id); return !!(t && firstSigId(t)); });
  }
  function todoLeft(u){ return leftOf(u, todoList(u)); }
  function recordSops(){
    const u = STATE.currentUser, req = todoList(u); if (!req.length || !Array.isArray(STATE.forms)) return;
    const L = STATE.sopLedger = STATE.sopLedger || {}; L[u] = L[u] || {};
    req.forEach(tid => {
      const t = templateById(tid), sid = firstSigId(t); if (!sid) return;
      const mine = STATE.forms.filter(f => f.templateId === tid && sigDone((f.data || {})[sid]) && (f.createdBy === u || (f.data || {}).employee === u || ((f.data[sid]) || {}).by === u))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (mine.length) L[u][tid] = mine[0].templateVersion || "-";
    });
  }
  function leftOf(u, list){
    const c = cfgOf(u) || {}, cred = c.credited || {}, L = (STATE.sopLedger || {})[u] || {};
    return list.filter(tid => { const t = templateById(tid); if (!t || cred[tid]) return false; const v = L[tid]; return !(v && (v === "-" || !t.version || v === t.version)); });
  }
  function sopsLeft(u){ return leftOf(u, sopReq(u)); }
  function onboardLeft(u){ return leftOf(u, onboardReq(u)); }
  function gateModal(u){
    const ob = onboardLeft(u), left = ob.length ? ob : sopsLeft(u);
    const list = tids => tids.map(tid => { const t = templateById(tid) || {};
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--border,#e5e7eb)"><span style="font-size:14px">${esc(t.name || tid)}</span><button class="btn sm primary" onclick="closeModal();MCKT.open('${jq(tid)}')">Read &amp; sign</button></div>`; }).join("");
    const intro = ob.length
      ? `<p style="margin:0 0 6px"><strong>Step 1 of 2: onboarding.</strong> You can't start your timesheet until you have read and signed these ${ob.length}, starting at the top. The first one explains that filling in your timesheet correctly each day is your job.</p>`
      : `<p style="margin:0 0 6px"><strong>Step 2 of 2: your job's SOPs.</strong> You can't start your timesheet until you have read and signed these (${left.length} to go). Tap one, read it, sign it, then come back.</p>`;
    showModal("Read and sign first", intro + list(left), `<button class="btn primary" onclick="closeModal()">Close</button>`);
  }
  if (typeof startForm === "function") {
    const origStart = startForm;
    window.startForm = function(id, pre){
      try {
        const u = STATE.currentUser;
        if (GATED.indexOf(id) > -1 && allReq(u).length) { recordSops(); if (onboardLeft(u).length || sopsLeft(u).length) { gateModal(u); return; } }
      } catch(e){}
      return origStart.apply(this, arguments);
    };
  }
  if (typeof save === "function") {
    const origSave = save;
    window.save = function(){ try { recordSops(); } catch(e){} return origSave.apply(this, arguments); };
  }
  if (typeof pullSyncedForms === "function") {
    const origPull = pullSyncedForms;
    window.pullSyncedForms = function(){ try { recordSops(); } catch(e){} return origPull.apply(this, arguments); };
  }


  /* ---------- Timesheet evidence (added 1 Dec 2026) ----------
     Al: we need evidence of each person arriving on site and leaving site, and at least three photos of what they did.
     The arrival and leaving photos must be taken with the camera (no gallery), and the timesheet will not sign
     without: 1 arrival photo, 1 leaving photo, 3 photos of the work, plus the written summary it already needs. */
  (function tuneTimesheet(){
    const t = typeof TEMPLATES !== "undefined" && TEMPLATES.find(x => x.id === "MCK-Daily-Timesheet"); if (!t) return;
    const hours = t.sections.find(s => s.id === "hours"), tasks = t.sections.find(s => s.id === "tasks");
    if (hours && !hours.fields.some(f => f.cameraOnly)) {
      const cin = hours.fields.find(f => f.id === "photo_clock_in"), cout = hours.fields.find(f => f.id === "photo_clock_off");
      if (cin) { cin.label = "Photo when you ARRIVE on site (take it with the camera, with yourself in it)"; cin.cameraOnly = true; cin.capture = "user"; cin.required = true; }
      if (cout) { cout.label = "Photo when you LEAVE site (take it with the camera, with yourself in it)"; cout.cameraOnly = true; cout.capture = "user"; cout.required = true; }
      if (cin) { hours.fields = [cin].concat(hours.fields.filter(f => f !== cin)); }
      hours.info = "Take your arrival photo first, as soon as you get to site, then enter your start time. Take your leaving photo before you go. Each photo is stamped with the date, time and your name, and is your proof that you arrived and left.";
    }
    if (tasks && !tasks.fields.some(f => f.id === "work_photos")) {
      const i = tasks.fields.findIndex(f => f.id === "day_summary");
      tasks.fields.splice(i + 1, 0, { id:"work_photos", label:"Photos of the work you did today (at least 3)", type:"photos", required:true });
    }
    if (!/arrival photo/.test(t.instructions || "")) t.instructions = (t.instructions || "") + "\n\nEvidence: you cannot sign this timesheet without an arrival photo, a leaving photo (both taken with the camera) and at least 3 photos of the work you did today.";
  })();
  if (typeof signNow === "function") {
    const origSign = signNow;
    window.signNow = function(fid){
      try {
        if (CURRENT_FORM && CURRENT_FORM.templateId === "MCK-Daily-Timesheet" && fid === "employee_signoff") {
          const n = k => (Array.isArray(CURRENT_FORM.data[k]) ? CURRENT_FORM.data[k] : []).filter(p => typeof p === "string" && p.indexOf("data:image") === 0).length;
          if (n("photo_clock_in") < 1) { toast("Take your ARRIVAL photo first (top of the Hours section). It is your proof you arrived on site."); return; }
          if (n("photo_clock_off") < 1) { toast("Take your LEAVING photo first (Hours section). It is your proof you left site."); return; }
          if (n("work_photos") < 3) { toast("Add at least 3 photos of the work you did today (" + n("work_photos") + " so far)."); return; }
        }
      } catch(e){}
      return origSign.apply(this, arguments);
    };
  }

  /* Show the "Before you start" box on the McKimm Field home page. It is attached after the page is drawn, so the Field page itself is not touched. */
  if (typeof render === "function" && !window.__sopTodoWrapped) {
    window.__sopTodoWrapped = true;
    const origRender = render;
    window.render = function(){
      const r = origRender.apply(this, arguments);
      try {
        if (window.MCKIMM_APP === "field" && route && route.view === "operatorhome" && window.MCK_SOP_TODO) {
          const m = document.getElementById("main");
          if (m && !m.querySelector("#mckSopTodo")) {
            const html = MCK_SOP_TODO();
            const h1 = m.querySelector("h1.page-title");
            if (html && h1) {
              const nxt = h1.nextElementSibling;
              (nxt && nxt.classList && nxt.classList.contains("notice") ? nxt : h1).insertAdjacentHTML("afterend", `<div id="mckSopTodo">${html}</div>`);
            }
          }
        }
      } catch(e){}
      return r;
    };
  }

  /* a person added from now on starts on the onboarding gate */
  if (typeof saveNewUser === "function") {
    const origNew = saveNewUser;
    window.saveNewUser = function(){
      const before = USERS.slice();
      const r = origNew.apply(this, arguments);
      try {
        USERS.filter(u => before.indexOf(u) < 0).forEach(u => {
          const c = OPERATOR_CONFIG[u];
          if (c && c.fullAccess !== true && !Array.isArray(c.requireOnboarding)) {
            const ob = DEFAULT_ONBOARDING.slice();
            c.requireOnboarding = ob; c.requireSops = c.requireSops || [];
            c.templates = Array.from(new Set((c.templates || []).concat(ob)));
          }
        });
        persistOperatorConfig();
      } catch(e){}
      return r;
    };
  }
  window.MCK_GATE = { sopsLeft, onboardLeft, sopReq, onboardReq, recordSops, todoList, todoLeft, DEFAULT_ONBOARDING, TIME_ID };

  /* The "Before you start" box on the McKimm Field home page (restricted crew only; Al is never shown it) */
  window.MCK_SOP_TODO = function(){
    try {
      if (window.MCKIMM_APP !== "field") return "";
      const u = STATE.currentUser; if (!cfgOf(u)) return "";
      recordSops();
      const all = todoList(u); if (!all.length) return "";
      const left = todoLeft(u); if (!left.length) return `<div class="notice notice-info" style="margin-bottom:14px;font-size:13px"><strong>Your SOPs and onboarding are all signed</strong> (${all.length} of ${all.length}). Thanks.</div>`;
      const blocking = allReq(u).length > 0, signed = all.length - left.length, pct = Math.round(signed / all.length * 100);
      const row = tid => { const t = templateById(tid) || {};
        return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid rgba(0,0,0,.1)"><span style="font-size:14px;line-height:1.3">${esc(t.icon || "")} ${esc(t.name || tid)}</span><button class="btn sm primary" style="white-space:nowrap" onclick="MCKT.open('${jq(tid)}')">Read &amp; sign</button></div>`; };
      const first = left.slice(0, 4), rest = left.slice(4);
      return `<div class="notice ${blocking ? "notice-danger" : "notice-warning"}" style="margin-bottom:14px">
        <h3 style="margin:0 0 4px">Before you start: ${left.length} document${left.length === 1 ? "" : "s"} to read and sign</h3>
        <div style="font-size:13px;margin-bottom:8px">${blocking
          ? "You can't start a timesheet or daily report until the first ones are signed. Start at the top."
          : "These are the SOPs and safe work procedures for your work. Read each one and sign it before you start on a job. A few minutes now saves time later."}</div>
        <div style="height:8px;background:rgba(0,0,0,.12);border-radius:4px;overflow:hidden"><div style="height:100%;width:${pct}%;background:#16a34a"></div></div>
        <div style="font-size:12px;margin:3px 0 4px">${signed} of ${all.length} signed</div>
        ${first.map(row).join("")}
        ${rest.length ? `<details style="margin-top:2px"><summary style="cursor:pointer;font-size:13px;font-weight:600;padding:8px 0">Show the other ${rest.length}</summary>${rest.map(row).join("")}</details>` : ""}
      </div>`;
    } catch(e){ return ""; }
  };

  /* add "Who can see this job" to the job page (built in mckimm-jobstart.js) */
  try {
    const cv = window.CUSTOM_VIEWS || {};
    if (typeof cv.job === "function") {
      const origJob = cv.job;
      cv.job = function(m){
        origJob(m);
        const h1 = m.querySelector("h1");
        const job = STATE.activeFolder;
        if (h1 && job && !m.querySelector("#jobWho")) h1.insertAdjacentHTML("afterend",
          `<div id="jobWho" style="margin:0 0 10px"><button class="btn" onclick="openJobAccess('${jq(job)}')">&#128101; Who can see this job</button></div>`);
      };
    }
  } catch(e){}
})();
