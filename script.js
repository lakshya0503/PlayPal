/* PlayPal: front-end only lobby & chat
   - Lobbies stored in localStorage
   - Real-time chat via BroadcastChannel per lobby code
   - Shareable link with ?code=XXXXXX
*/

const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];

const state = {
  me: getOrCreateUser(),
  filters: { sport:"", city:"", skill:"", time:"" },
  onlyMine: false,
  lobbies: loadLobbies(),
};

const els = {
  list: $("#lobbyList"),
  empty: $("#emptyState"),
  onlyMine: $("#toggleMine"),
  filterForm: $("#filterForm"),
  filterSport: $("#filterSport"),
  filterCity: $("#filterCity"),
  filterSkill: $("#filterSkill"),
  filterTime: $("#filterTime"),
  clearFilters: $("#clearFilters"),
  openCreate: $("#openCreate"),
  openJoin: $("#openJoin"),
  openAbout: $("#openAbout"),
  createModal: $("#createModal"),
  createForm: $("#createForm"),
  createSport: $("#createSport"),
  createCity: $("#createCity"),
  createSkill: $("#createSkill"),
  createTime: $("#createTime"),
  createSpot: $("#createSpot"),
  createNotes: $("#createNotes"),
  joinModal: $("#joinModal"),
  joinForm: $("#joinForm"),
  joinCode: $("#joinCode"),
  aboutModal: $("#aboutModal"),
  aboutClose: $("#aboutClose"),
  drawer: $("#drawer"),
  drawerContent: $("#drawerContent"),
  closeDrawer: $("#closeDrawer"),
};

init();

function init(){
  // Wire UI
  els.onlyMine.addEventListener("change", () => {
    state.onlyMine = els.onlyMine.checked;
    renderList();
  });

  els.filterForm.addEventListener("submit", e => {
    e.preventDefault();
    state.filters = {
      sport: els.filterSport.value.trim(),
      city: els.filterCity.value.trim(),
      skill: els.filterSkill.value.trim(),
      time: els.filterTime.value.trim(),
    };
    renderList();
  });

  els.clearFilters.addEventListener("click", () => {
    els.filterSport.value = "";
    els.filterCity.value = "";
    els.filterSkill.value = "";
    els.filterTime.value = "";
    state.filters = { sport:"", city:"", skill:"", time:"" };
    renderList();
  });

  // Modals
  $("#openCreate").addEventListener("click", () => els.createModal.showModal());
  $("#openJoin").addEventListener("click", () => els.joinModal.showModal());
  $("#openAbout").addEventListener("click", () => els.aboutModal.showModal());
  $("#aboutClose").addEventListener("click", () => els.aboutModal.close());

  els.createForm.addEventListener("close", () => {});
  $("#createSubmit").addEventListener("click", (e) => {
    if (!els.createSport.value || !els.createCity.value || !els.createSkill.value || !els.createTime.value) return;
  });

  els.createForm.addEventListener("submit", e => e.preventDefault());
  els.createForm.addEventListener("click", (e) => {
    if (e.target?.value === "create") handleCreateLobby();
  });

  els.joinForm.addEventListener("submit", e => e.preventDefault());
  $("#joinSubmit").addEventListener("click", () => {
    const code = els.joinCode.value.trim().toUpperCase();
    if (!code) return;
    openLobby(code);
  });

  // Drawer
  $("#closeDrawer").addEventListener("click", closeDrawer);
  els.drawer.addEventListener("click", (e) => {
    if (e.target === els.drawer) closeDrawer();
  });

  // If URL includes code, open it
  const url = new URL(location.href);
  const code = url.searchParams.get("code");
  if (code) openLobby(code.toUpperCase(), { fromUrl: true });

  renderList();
}

/* ----------------- Data ------------------ */

function getOrCreateUser(){
  let me = JSON.parse(localStorage.getItem("playpal:me") || "null");
  if (!me) {
    me = {
      id: cryptoRandomId(10),
      name: `Guest${Math.floor(Math.random()*900+100)}`,
      createdAt: Date.now()
    };
    localStorage.setItem("playpal:me", JSON.stringify(me));
  }
  return me;
}

function loadLobbies(){
  return JSON.parse(localStorage.getItem("playpal:lobbies") || "[]");
}

function saveLobbies(){
  localStorage.setItem("playpal:lobbies", JSON.stringify(state.lobbies));
}

function cryptoRandomId(len=6){
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const arr = new Uint32Array(len);
  (self.crypto || window.crypto).getRandomValues(arr);
  return [...arr].map(n => alphabet[n % alphabet.length]).join("");
}

/* ----------------- Create / Join ------------------ */

function handleCreateLobby(){
  const lobby = {
    id: cryptoRandomId(6),
    sport: els.createSport.value,
    city: titleCase(els.createCity.value),
    skill: els.createSkill.value,
    time: els.createTime.value,
    spot: els.createSpot.value.trim(),
    notes: els.createNotes.value.trim(),
    hostId: state.me.id,
    createdAt: Date.now(),
    members: [{ id: state.me.id, name: state.me.name, host: true }],
    reports: 0,
    isActive: true,
  };
  state.lobbies.unshift(lobby);
  saveLobbies();
  els.createModal.close();
  // Open the lobby immediately
  openLobby(lobby.id, { newCreate: true });
  renderList();
}

function openLobby(code, opts={}){
  const lobby = state.lobbies.find(l => l.id === code);
  if (!lobby) {
    // If lobby not in local storage, create a placeholder entry so chat works cross-device
    // (Anyone can open the link and join; this adds it locally.)
    const ghost = {
      id: code,
      sport: "Unknown",
      city: "Unknown",
      skill: "",
      time: "",
      spot: "",
      notes: "",
      hostId: null,
      createdAt: Date.now(),
      members: [],
      reports: 0,
      isActive: true,
      ghost: true
    };
    state.lobbies.unshift(ghost);
    saveLobbies();
  }

  showDrawer();
  renderLobby(code);

  // If coming from a shared link or joining explicitly, auto-join as member (no duplicates)
  joinLobby(code, state.me);
  // Update URL
  const u = new URL(location.href);
  u.searchParams.set("code", code);
  history.replaceState({}, "", u.toString());
}

/* ----------------- Rendering ------------------ */

function renderList(){
  const list = state.lobbies.filter(l => l.isActive);
  const filtered = list.filter(l => {
    const f = state.filters;
    if (state.onlyMine && l.hostId !== state.me.id) return false;
    if (f.sport && l.sport.toLowerCase() !== f.sport.toLowerCase()) return false;
    if (f.city && !l.city.toLowerCase().includes(f.city.toLowerCase())) return false;
    if (f.skill && l.skill !== f.skill) return false;
    if (f.time && l.time !== f.time) return false;
    return true;
  });

  els.list.innerHTML = "";
  if (filtered.length === 0){
    els.empty.hidden = false;
    return;
  }
  els.empty.hidden = true;

  filtered.forEach(l => {
    const li = document.createElement("li");
    li.className = "card";
    li.innerHTML = `
      <div class="row">
        <h3>${escapeHtml(l.sport)} <small class="muted">in ${escapeHtml(l.city)}</small></h3>
        <span class="code-pill" title="Lobby Code">${l.id}</span>
      </div>
      <div class="meta">
        <span class="tag">Skill: ${l.skill || "Any"}</span>
        <span class="tag">Time: ${l.time || "Any"}</span>
        ${l.spot ? `<span class="tag">Spot: ${escapeHtml(l.spot)}</span>` : ""}
      </div>
      ${l.notes ? `<p>${escapeHtml(l.notes)}</p>` : ""}
      <div class="row">
        <small>Members: ${l.members.length}</small>
        <div class="split">
          <button class="btn" data-copy="${l.id}" title="Copy lobby link">Copy Link</button>
          <button class="btn primary" data-open="${l.id}">Open</button>
        </div>
      </div>
    `;
    li.addEventListener("click", (e) => {
      const id = e.target?.dataset?.open || e.target?.dataset?.copy;
      if (!id) return;
      if (e.target.dataset.copy) {
        copyLobbyLink(id);
        e.stopPropagation();
      } else if (e.target.dataset.open) {
        openLobby(id);
      }
    });
    els.list.appendChild(li);
  });
}

/* --------------- Drawer / Lobby view ---------------- */

function showDrawer(){ els.drawer.setAttribute("aria-hidden", "false"); }
function closeDrawer(){
  els.drawer.setAttribute("aria-hidden", "true");
  const u = new URL(location.href);
  u.searchParams.delete("code");
  history.replaceState({}, "", u.toString());
}

function renderLobby(code){
  const lobby = state.lobbies.find(l => l.id === code);
  if (!lobby) return;

  els.drawerContent.innerHTML = `
    <div class="lobby-head">
      <div>
        <h3 class="lobby-title">Lobby • <span class="code-pill">${lobby.id}</span></h3>
        <div class="meta" style="margin-top:8px">
          <span class="tag">${escapeHtml(lobby.sport)}</span>
          <span class="tag">${escapeHtml(lobby.city)}</span>
          <span class="tag">${lobby.skill || "Any"}</span>
          <span class="tag">${lobby.time || "Any"}</span>
        </div>
      </div>
      <div class="split">
        <button class="btn" id="shareBtn">Share</button>
        <button class="btn" id="copyBtn">Copy Link</button>
        <button class="btn" id="reportBtn" style="border-color:#3a2030;color:#ffb3b3">Report</button>
      </div>
    </div>

    <div class="kv">
      ${lobby.spot ? `<div><b>Meeting spot</b>${escapeHtml(lobby.spot)}</div>` : ""}
      <div><b>Host</b>${hostName(lobby) || "Unknown"}</div>
      <div><b>Created</b>${timeAgo(lobby.createdAt)}</div>
      <div><b>Members</b><span id="memberCount">${lobby.members.length}</span></div>
    </div>

    ${lobby.notes ? `<p style="margin-top:8px">${escapeHtml(lobby.notes)}</p>` : ""}

    <section class="chat" aria-label="Lobby chat">
      <div id="messages" class="chat-messages"></div>
      <div class="chat-input">
        <input id="chatInput" placeholder="Say hi and share your availability…" maxlength="240" />
        <button id="sendBtn" class="btn primary">Send</button>
      </div>
    </section>

    <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap">
      <button id="leaveBtn" class="btn">Leave lobby</button>
      ${lobby.hostId === state.me.id ? `<button id="closeLobbyBtn" class="btn" style="border-color:#2a3f28">Close lobby</button>` : ""}
    </div>
  `;

  // Wire actions
  $("#copyBtn").addEventListener("click", () => copyLobbyLink(code));
  $("#shareBtn").addEventListener("click", () => shareLobby(code));
  $("#reportBtn").addEventListener("click", () => reportLobby(code));
  $("#sendBtn").addEventListener("click", sendMessage);
  $("#chatInput").addEventListener("keydown", e => { if (e.key === "Enter") sendMessage(); });
  $("#leaveBtn").addEventListener("click", () => leaveLobby(code));
  const closeBtn = $("#closeLobbyBtn");
  if (closeBtn) closeBtn.addEventListener("click", () => closeLobby(code));

  // Load chat
  setupChannel(code);
  renderMessages(code);
}

function hostName(lobby){
  const host = lobby.members.find(m => m.id === lobby.hostId);
  return host?.name || null;
}

/* --------------- Membership ---------------- */

function joinLobby(code, user){
  const l = state.lobbies.find(x => x.id === code);
  if (!l) return;
  if (!l.members.some(m => m.id === user.id)) {
    l.members.push({ id:user.id, name:user.name, host: user.id === l.hostId });
    saveLobbies();
    $("#memberCount")?.replaceWith(createMemberCountEl(l.members.length));
  }
}
function createMemberCountEl(n){
  const span = document.createElement("span");
  span.id = "memberCount";
  span.textContent = String(n);
  return span;
}
function leaveLobby(code){
  const l = state.lobbies.find(x => x.id === code);
  if (!l) return;
  l.members = l.members.filter(m => m.id !== state.me.id);
  saveLobbies();
  closeDrawer();
  renderList();
}
function closeLobby(code){
  const l = state.lobbies.find(x => x.id === code);
  if (!l) return;
  if (l.hostId !== state.me.id) return;
  l.isActive = false;
  saveLobbies();
  closeDrawer();
  renderList();
}

/* --------------- Sharing / Copy / Report --------------- */

function lobbyUrl(code){
  const u = new URL(location.href);
  u.searchParams.set("code", code);
  return u.toString();
}
async function copyLobbyLink(code){
  const link = lobbyUrl(code);
  try{
    await navigator.clipboard.writeText(link);
    toast("Link copied");
  }catch{
    prompt("Copy this link:", link);
  }
}
async function shareLobby(code){
  const link = lobbyUrl(code);
  if (navigator.share){
    try{
      await navigator.share({ title:"Join my PlayPal lobby", text:"Let’s play!", url:link });
    }catch{}
  }else{
    copyLobbyLink(code);
  }
}
function reportLobby(code){
  const l = state.lobbies.find(x => x.id === code);
  if (!l) return;
  l.reports++;
  saveLobbies();
  toast("Thanks for the report. (Demo only)");
}

/* ----------------- Chat ------------------ */

const channels = {};
function setupChannel(code){
  if (channels[code]) return;
  const ch = new BroadcastChannel(`playpal:${code}`);
  ch.onmessage = (ev) => {
    const msg = ev.data;
    if (msg?.type === "chat") {
      const key = `playpal:chat:${code}`;
      const messages = JSON.parse(localStorage.getItem(key) || "[]");
      messages.push(msg.payload);
      localStorage.setItem(key, JSON.stringify(messages));
      renderMessages(code);
    }
  };
  channels[code] = ch;
}
function sendMessage(){
  const code = new URL(location.href).searchParams.get("code");
  if (!code) return;
  const input = $("#chatInput");
  const text = input.value.trim();
  if (!text) return;
  const message = {
    id: cryptoRandomId(8),
    userId: state.me.id,
    userName: state.me.name,
    text,
    at: Date.now()
  };
  // Persist
  const key = `playpal:chat:${code}`;
  const messages = JSON.parse(localStorage.getItem(key) || "[]");
  messages.push(message);
  localStorage.setItem(key, JSON.stringify(messages));
  // Broadcast to other tabs/devices on same code
  setupChannel(code);
  channels[code].postMessage({ type:"chat", payload: message });
  input.value = "";
  renderMessages(code);
}
function renderMessages(code){
  const key = `playpal:chat:${code}`;
  const messages = JSON.parse(localStorage.getItem(key) || "[]");
  const box = $("#messages");
  if (!box) return;
  box.innerHTML = "";
  messages.forEach(m => {
    const div = document.createElement("div");
    div.className = "msg" + (m.userId === state.me.id ? " me" : "");
    div.innerHTML = `<strong>${escapeHtml(m.userName)}:</strong> ${autoLink(escapeHtml(m.text))}<br><small class="muted">${timeAgo(m.at)}</small>`;
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

/* ----------------- Helpers ------------------ */

function titleCase(s){ return s.replace(/\w\S*/g, w => w[0].toUpperCase() + w.slice(1).toLowerCase()); }
function escapeHtml(s){ return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function autoLink(s){
  return s.replace(/(https?:\/\/\S+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
}
function timeAgo(ts){
  const secs = Math.floor((Date.now() - ts)/1000);
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs/60); if (mins<60) return `${mins}m ago`;
  const hrs = Math.floor(mins/60); if (hrs<24) return `${hrs}h ago`;
  const days = Math.floor(hrs/24); return `${days}d ago`;
}

let toastTimeout;
function toast(text){
  clearTimeout(toastTimeout);
  let el = $("#toast");
  if (!el){
    el = document.createElement("div");
    el.id = "toast";
    el.style.position = "fixed";
    el.style.bottom = "20px";
    el.style.left = "50%";
    el.style.transform = "translateX(-50%)";
    el.style.background = "rgba(0,0,0,.7)";
    el.style.color = "white";
    el.style.padding = "10px 14px";
    el.style.borderRadius = "10px";
    el.style.zIndex = "1000";
    document.body.appendChild(el);
  }
  el.textContent = text;
  el.style.opacity = "1";
  toastTimeout = setTimeout(()=> el.style.opacity = "0", 1800);
}

