const loginView = document.querySelector("#login-view");
const appView = document.querySelector("#app-view");
const equipmentList = document.querySelector("#equipment-list");
const dialog = document.querySelector("#equipment-dialog");
const equipmentForm = document.querySelector("#equipment-form");
const toast = document.querySelector("#toast");
let equipment = [];
let currentFilter = "All";
let editingId = null;
let socket = null;
let toastTimer;

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  if (response.status === 401) {
    showLogin();
    throw new Error("Your login has expired. Please sign in again.");
  }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "Something went wrong. Please try again.");
  }
  return response.status === 204 ? null : response.json();
}

function setAuthMode(mode) {
  const registering = mode === "register";
  document.querySelector("#login-form").hidden = registering;
  document.querySelector("#register-form").hidden = !registering;
  document.querySelector("#auth-title").textContent = registering ? "Create your account." : "Welcome back.";
  document.querySelector("#auth-description").textContent = registering
    ? "Register to access the equipment inventory."
    : "Sign in to manage your equipment inventory.";
  document.querySelector("#auth-switch-text").textContent = registering ? "Already registered?" : "New to EyeROV?";
  document.querySelector("#auth-switch-button").textContent = registering ? "Sign in" : "Create an account";
  document.querySelector("#auth-switch-button").dataset.mode = registering ? "login" : "register";
  document.querySelector("#login-error").textContent = "";
  document.querySelector("#register-error").textContent = "";
  document.querySelector("#auth-notice").textContent = "";
}

function showLogin(options = {}) {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  appView.hidden = true;
  loginView.hidden = false;
  setAuthMode("login");
  const loginForm = document.querySelector("#login-form");
  loginForm.elements.username.value = options.username || "";
  document.querySelector("#auth-notice").textContent = options.message || "";
  loginForm.elements.username.focus();
}

function showApplication(username) {
  loginView.hidden = true;
  appView.hidden = false;
  document.querySelector("#profile-name").textContent = username;
  document.querySelector("#current-date").textContent = new Intl.DateTimeFormat("en", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(new Date());
  if (!socket) {
    socket = io();
    socket.on("connect", () => setConnection(true));
    socket.on("disconnect", () => setConnection(false));
    socket.on("connect_error", () => setConnection(false));
    socket.on("equipment:changed", (event) => {
      loadEquipment();
      if (event.action === "updated") showToast("Equipment details updated");
      if (event.action === "created") showToast("Equipment added to inventory");
      if (event.action === "deleted") showToast("Equipment removed from inventory");
    });
  }
  loadEquipment();
}

function setConnection(connected) {
  document.querySelector("#connection-dot").classList.toggle("offline", !connected);
  document.querySelector("#connection-label").textContent = connected ? "Live updates on" : "Reconnecting";
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function formattedDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
}

function render() {
  const query = document.querySelector("#search-input").value.trim().toLowerCase();
  const filtered = equipment.filter((item) => {
    const matchesStatus = currentFilter === "All" || item.status === currentFilter;
    const matchesQuery = `${item.name} ${item.type}`.toLowerCase().includes(query);
    return matchesStatus && matchesQuery;
  });
  equipmentList.replaceChildren(...filtered.map((item) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td><div class="equipment-name"><span class="equipment-avatar">${escapeHtml(initials(item.name))}</span><strong>${escapeHtml(item.name)}</strong></div></td>
      <td><span class="type-label">${escapeHtml(item.type)}</span></td>
      <td><span class="status-badge status-${item.status.toLowerCase().replaceAll(" ", "-")}"><span></span>${escapeHtml(item.status)}</span></td>
      <td><span class="updated-date">${escapeHtml(formattedDate(item.updated_at))}</span></td>
      <td><div class="row-actions"><button class="row-action edit-action" data-action="edit" data-id="${item.id}" type="button" aria-label="Edit ${escapeHtml(item.name)}" title="Edit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.5 16 4 20Z"></path></svg></button><button class="row-action delete-action" data-action="delete" data-id="${item.id}" type="button" aria-label="Delete ${escapeHtml(item.name)}" title="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 13h12l1-13M9 7V4h6v3"></path></svg></button></div></td>`;
    return row;
  }));
  const available = equipment.filter((item) => item.status === "Available").length;
  const inUse = equipment.filter((item) => item.status === "In Use").length;
  const maintenance = equipment.filter((item) => item.status === "Maintenance").length;
  document.querySelector("#total-count").textContent = equipment.length;
  document.querySelector("#available-count").textContent = available;
  document.querySelector("#in-use-count").textContent = inUse;
  document.querySelector("#maintenance-count").textContent = maintenance;
  document.querySelector("#item-count").textContent = equipment.length;
  document.querySelector("#filter-all-count").textContent = equipment.length;
  document.querySelector("#showing-count").textContent = `Showing ${filtered.length} of ${equipment.length} equipment`;
  document.querySelector("#empty-state").hidden = equipment.length !== 0;
  document.querySelector("#no-results").hidden = equipment.length === 0 || filtered.length !== 0;
  document.querySelector(".table-wrap table").hidden = equipment.length === 0 || filtered.length === 0;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

async function loadEquipment() {
  try {
    equipment = await request("/api/equipment");
    render();
  } catch (error) {
    if (!loginView.hidden) return;
    showToast(error.message);
  }
}

function openDialog(item = null) {
  editingId = item ? item.id : null;
  document.querySelector("#dialog-title").textContent = item ? "Edit equipment" : "Add equipment";
  document.querySelector("#save-button").textContent = item ? "Save changes" : "Save equipment";
  document.querySelector("#name-input").value = item ? item.name : "";
  document.querySelector("#type-input").value = item ? item.type : "";
  document.querySelector("#status-input").value = item ? item.status : "Available";
  document.querySelector("#form-error").textContent = "";
  dialog.showModal();
  document.querySelector("#name-input").focus();
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const loginForm = event.currentTarget;
  const form = new FormData(loginForm);
  const error = document.querySelector("#login-error");
  error.textContent = "";
  try {
    const result = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: form.get("username"), password: form.get("password") })
    });
    loginForm.reset();
    showApplication(result.username);
  } catch (loginError) {
    error.textContent = loginError.message;
  }
});

document.querySelector("#auth-switch-button").addEventListener("click", (event) => {
  const mode = event.currentTarget.dataset.mode;
  setAuthMode(mode);
  if (mode === "register") {
    document.querySelector("#register-form").elements.username.focus();
  } else {
    document.querySelector("#login-form").elements.username.focus();
  }
});

document.querySelector("#register-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const registerForm = event.currentTarget;
  const form = new FormData(registerForm);
  const username = form.get("username");
  const password = form.get("password");
  const error = document.querySelector("#register-error");
  error.textContent = "";
  if (password !== form.get("confirmPassword")) {
    error.textContent = "Passwords do not match.";
    return;
  }
  try {
    const result = await request("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });
    registerForm.reset();
    showLogin({
      username: result.username,
      message: "Account created. Sign in with your new credentials."
    });
  } catch (registrationError) {
    error.textContent = registrationError.message;
  }
});

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    await request("/api/auth/logout", { method: "POST" });
    showLogin();
  } catch (error) {
    showToast(error.message);
  }
});

document.querySelector("#add-button").addEventListener("click", () => openDialog());
document.querySelector("#empty-add-button").addEventListener("click", () => openDialog());
document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#search-input").addEventListener("input", render);

document.querySelectorAll(".filter-tab").forEach((button) => {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.toggle("active", tab === button));
    render();
  });
});

equipmentList.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const item = equipment.find((candidate) => String(candidate.id) === button.dataset.id);
  if (!item) return;
  if (button.dataset.action === "edit") {
    openDialog(item);
    return;
  }
  if (!window.confirm(`Remove "${item.name}" from your equipment? This cannot be undone.`)) return;
  try {
    await request(`/api/equipment/${item.id}`, { method: "DELETE" });
    await loadEquipment();
    showToast("Equipment removed from inventory");
  } catch (error) {
    showToast(error.message);
  }
});

equipmentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = {
    name: form.get("name"),
    type: form.get("type"),
    status: form.get("status")
  };
  const saveButton = document.querySelector("#save-button");
  saveButton.disabled = true;
  try {
    await request(editingId ? `/api/equipment/${editingId}` : "/api/equipment", {
      method: editingId ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    dialog.close();
    await loadEquipment();
    showToast(editingId ? "Equipment details updated" : "Equipment added to inventory");
  } catch (error) {
    document.querySelector("#form-error").textContent = error.message;
  } finally {
    saveButton.disabled = false;
  }
});

async function initialize() {
  try {
    const auth = await request("/api/auth/me");
    if (auth.authenticated) showApplication(auth.username);
    else showLogin();
  } catch (error) {
    document.querySelector("#login-error").textContent = error.message;
    showLogin();
  }
}

initialize();
