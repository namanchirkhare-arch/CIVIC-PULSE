import {
  db, auth, collection, addDoc, serverTimestamp, query, orderBy, onSnapshot,
  doc, getDoc, updateDoc, deleteDoc, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "../backend/firebase.js";

const $ = id => document.getElementById(id);
const center = [21.1458, 79.0882];
let citizenMap, adminMap, citizenPin;
let complaints = [], stopListening = null, adminPins = [];

function show(id) {
  ["citizenSection", "loginSection", "adminSection"].forEach(x => $(x).classList.add("hidden"));
  $(id).classList.remove("hidden");
  setTimeout(() => { if (citizenMap) citizenMap.invalidateSize(); if (adminMap) adminMap.invalidateSize(); }, 250);
}
function say(id, message, isError = false) {
  $(id).className = "message" + (isError ? " error" : "");
  $(id).textContent = message;
}
function escapeHTML(v) {
  return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"})[c]);
}

$("citizenNav").onclick = () => show("citizenSection");
$("loginNav").onclick = () => show("loginSection");
$("dashboardNav").onclick = () => auth.currentUser ? show("adminSection") : show("loginSection");

function initCitizenMap() {
  if (!window.L) throw new Error("Map library could not load. Check your internet connection.");
  citizenMap = L.map("citizenMap").setView(center, 12);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles © Esri" }).addTo(citizenMap);
  citizenMap.on("click", e => {
    $("latitude").value = e.latlng.lat.toFixed(6);
    $("longitude").value = e.latlng.lng.toFixed(6);
    if (citizenPin) citizenMap.removeLayer(citizenPin);
    citizenPin = L.marker(e.latlng).addTo(citizenMap).bindPopup("Selected complaint location").openPopup();
  });
}

$("complaintForm").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("submitBtn"); btn.disabled = true; btn.textContent = "Submitting...";
  const lat = Number($("latitude").value), lng = Number($("longitude").value);
  const area = $("area").value.trim(), description = $("description").value.trim();
  if (!area || !description || !Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    say("citizenMessage", "Please fill all fields and select a valid location on the map.", true);
    btn.disabled = false; btn.textContent = "Submit Complaint"; return;
  }
  try {
    const result = await addDoc(collection(db, "complaints"), {
      category: $("category").value, area, priority: $("priority").value,
      latitude: lat, longitude: lng, description, status: "Pending", createdAt: serverTimestamp()
    });
    say("citizenMessage", "Complaint submitted successfully! Your complaint ID: " + result.id);
    $("complaintForm").reset();
    if (citizenPin) { citizenMap.removeLayer(citizenPin); citizenPin = null; }
  } catch (err) { console.error(err); say("citizenMessage", "Submission failed: " + err.message, true); }
  btn.disabled = false; btn.textContent = "Submit Complaint";
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault(); $("loginBtn").disabled = true; $("loginBtn").textContent = "Logging in...";
  try {
    const result = await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
    const admin = await getDoc(doc(db, "admins", result.user.uid));
    if (!admin.exists() || admin.data().role !== "admin") { await signOut(auth); throw new Error("This account does not have admin permission."); }
    $("welcomeText").textContent = "Logged in as " + result.user.email;
    say("loginMessage", "Login successful!"); startDashboard(); show("adminSection");
  } catch (err) { console.error(err); say("loginMessage", "Login failed: " + err.message, true); }
  $("loginBtn").disabled = false; $("loginBtn").textContent = "Login";
});

function startDashboard() {
  if (stopListening) stopListening();
  const q = query(collection(db, "complaints"), orderBy("createdAt", "desc"));
  stopListening = onSnapshot(q, snapshot => {
    complaints = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    updateStats(); renderRows(); renderAnalytics(); renderPins();
  }, err => { console.error(err); say("adminMessage", "Could not load complaints: " + err.message, true); });
  setTimeout(initAdminMap, 300);
}
function initAdminMap() {
  if (adminMap) { adminMap.invalidateSize(); renderPins(); return; }
  adminMap = L.map("adminMap").setView(center, 12);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", { attribution: "Tiles © Esri" }).addTo(adminMap);
  renderPins();
}
function renderPins() {
  if (!adminMap) return;
  adminPins.forEach(p => adminMap.removeLayer(p)); adminPins = [];
  complaints.forEach(c => {
    if (typeof c.latitude !== "number" || typeof c.longitude !== "number") return;
    adminPins.push(L.marker([c.latitude, c.longitude]).addTo(adminMap)
      .bindPopup("<b>" + escapeHTML(c.category) + "</b><br>" + escapeHTML(c.area) + "<br>" + escapeHTML(c.status)));
  });
}
function updateStats() {
  $("total").textContent = complaints.length;
  $("pending").textContent = complaints.filter(c => c.status === "Pending").length;
  $("progress").textContent = complaints.filter(c => c.status === "In Progress").length;
  $("resolved").textContent = complaints.filter(c => c.status === "Resolved").length;
  $("high").textContent = complaints.filter(c => ["High", "Urgent"].includes(c.priority)).length;
}
function renderRows() {
  const search = $("search").value.toLowerCase(), filter = $("filter").value;
  const list = complaints.filter(c => [c.area, c.category, c.description].join(" ").toLowerCase().includes(search) && (filter === "All" || c.status === filter));
  if (!list.length) { $("complaintRows").innerHTML = '<tr><td colspan="7">No complaints found.</td></tr>'; return; }
  $("complaintRows").innerHTML = list.map(c => {
    const date = c.createdAt?.toDate ? c.createdAt.toDate().toLocaleString() : "Just submitted";
    return `<tr><td>${escapeHTML(c.id)}</td><td>${escapeHTML(c.category)}</td><td>${escapeHTML(c.area)}</td><td>${escapeHTML(c.priority)}</td><td>${escapeHTML(c.status || "Pending")}</td><td>${escapeHTML(date)}</td><td><button class="smallbtn" data-action="status" data-id="${escapeHTML(c.id)}">Change status</button><button class="smallbtn secondary" data-action="map" data-id="${escapeHTML(c.id)}">Map</button><button class="smallbtn danger" data-action="delete" data-id="${escapeHTML(c.id)}">Delete</button></td></tr>`;
  }).join("");
}
$("search").addEventListener("input", renderRows);
$("filter").addEventListener("change", renderRows);
$("complaintRows").addEventListener("click", async e => {
  const button = e.target.closest("button[data-action]"); if (!button) return;
  const id = button.dataset.id, item = complaints.find(c => c.id === id); if (!item) return;
  try {
    if (button.dataset.action === "status") {
      const states = ["Pending", "In Progress", "Resolved"];
      await updateDoc(doc(db, "complaints", id), { status: states[(states.indexOf(item.status) + 1) % states.length] });
    }
    if (button.dataset.action === "delete" && confirm("Delete this complaint?")) await deleteDoc(doc(db, "complaints", id));
    if (button.dataset.action === "map") { show("adminSection"); setTimeout(() => { if (adminMap && typeof item.latitude === "number") adminMap.setView([item.latitude, item.longitude], 16); }, 300); }
  } catch (err) { alert("Action failed: " + err.message); }
});
function renderAnalytics() {
  const groups = [["Status", c => c.status || "Unknown"], ["Category", c => c.category || "Unknown"], ["Area", c => c.area || "Unknown"]];
  $("analytics").innerHTML = groups.map(([title, get]) => {
    const counts = {}; complaints.forEach(c => { const k = get(c); counts[k] = (counts[k] || 0) + 1; });
    return "<h3>" + title + "</h3>" + (Object.keys(counts).length ? Object.entries(counts).map(([k, v]) => `<p>${escapeHTML(k)}: <b>${v}</b></p>`).join("") : "<p>No data yet.</p>");
  }).join("<hr>");
}
$("csvBtn").onclick = () => {
  if (!complaints.length) { alert("No complaints to export."); return; }
  const headings = ["ID", "Category", "Area", "Priority", "Latitude", "Longitude", "Description", "Status", "Date"];
  const rows = complaints.map(c => [c.id, c.category, c.area, c.priority, c.latitude, c.longitude, c.description, c.status, c.createdAt?.toDate ? c.createdAt.toDate().toLocaleString() : ""]);
  const csv = [headings, ...rows].map(row => row.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = "CivicPulse_Complaints.csv"; a.click(); URL.revokeObjectURL(url);
};
$("logoutBtn").onclick = async () => {
  try { if (stopListening) { stopListening(); stopListening = null; } await signOut(auth); complaints = []; $("welcomeText").textContent = "Admin dashboard"; show("loginSection"); }
  catch (err) { alert("Logout failed: " + err.message); }
};
onAuthStateChanged(auth, async user => {
  if (!user) return;
  try { const admin = await getDoc(doc(db, "admins", user.uid)); if (admin.exists() && admin.data().role === "admin") { $("welcomeText").textContent = "Logged in as " + user.email; startDashboard(); } }
  catch (err) { console.error(err); }
});
try { initCitizenMap(); show("citizenSection"); console.log("CivicPulse Firebase application started."); }
catch (err) { console.error(err); say("citizenMessage", "Page setup error: " + err.message, true); }
