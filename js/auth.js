"use strict";

/* ------------------------------------------------------------------ */
/* ASO Users access                                                   */
/*                                                                    */
/* This is a client-side access gate, not server-side authentication. */
/* User records live in localStorage so the superadmin can add users, */
/* change passwords, and grant edit access to read-only viewers.      */
/* ------------------------------------------------------------------ */

const AUTH_STORAGE_KEY = "stockroom.auth.v1";
const USERS_STORAGE_KEY = "stockroom.users.v1";
const LOGIN_DOCUMENT_TITLE = "Sign in · Stock Management System — ASO Inventory Control";

const USER_ROLES = ["Superadmin", "Admin", "CRUD", "ASO Viewer", "Centre"];
const CENTRE_USER_PASSWORD = "Centre@2026";

function userRoleLabel(role) {
  return role === "CRUD" ? "CRUD (Full Access)" : role;
}

function centreLoginName(centreName) {
  return centreSlug(centreName).replace(/-/g, "_");
}

function centreDisplayName(centreName) {
  return String(centreName).toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

function seedUsers() {
  return [
    { username: "superadmin", password: "Super@2026", name: "Superadmin", role: "Superadmin", centre: "", canEdit: true },
    { username: "aso.admin", password: "Admin@2026", name: "Khushal Bhatia.1", role: "Admin", centre: "", canEdit: true },
    { username: "aso.user", password: "Stock@2026", name: "ASO", role: "CRUD", centre: "", canEdit: true },
    { username: "aso.viewer", password: "Viewer@2026", name: "ASO Viewer", role: "ASO Viewer", centre: "", canEdit: false },
    ...CENTRE_NAMES.map((centre) => ({
      username: centreLoginName(centre),
      password: CENTRE_USER_PASSWORD,
      name: centreDisplayName(centre),
      role: "Centre",
      centre,
      canEdit: false
    }))
  ];
}

let currentUser = null;

/* Seed accounts are only written once, so later edits and deletions stick. */
let userAccounts = [];

function validUser(account) {
  return Boolean(account && account.username && USER_ROLES.includes(account.role));
}

function normaliseUser(account) {
  const role = USER_ROLES.includes(account.role) ? account.role : "CRUD";
  return {
    username: String(account.username || "").trim().toLowerCase(),
    password: String(account.password || ""),
    name: String(account.name || "").trim(),
    role,
    centre: role === "Centre" ? String(account.centre || "").trim() : "",
    canEdit: role === "ASO Viewer" ? Boolean(account.canEdit) : role !== "Centre"
  };
}

function saveUsers() {
  try {
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(userAccounts));
  } catch (error) {
    console.warn("Could not save user accounts.", error);
  }
}

function loadUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const users = Array.isArray(parsed) ? parsed.filter(validUser).map(normaliseUser) : [];
      if (users.length) {
        userAccounts = users;
        return;
      }
    }
  } catch (error) {
    console.warn("Could not read user accounts.", error);
  }
  userAccounts = seedUsers().map(normaliseUser);
  saveUsers();
}

loadUsers();

function listUsers() {
  return userAccounts.slice();
}

function findAccount(username) {
  return userAccounts.find((account) => account.username === String(username || "").trim().toLowerCase()) || null;
}

function readSession() {
  try {
    const raw = sessionStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw);
    return session && typeof session.username === "string" ? session : null;
  } catch (error) {
    console.warn("Could not read the sign-in session.", error);
    return null;
  }
}

function saveSession(account) {
  try {
    sessionStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({
      username: account.username,
      isAdmin: account.role === "Superadmin" || account.role === "Admin",
      signedInAt: new Date().toISOString()
    }));
  } catch (error) {
    console.warn("Could not save the sign-in session.", error);
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (error) {
    console.warn("Could not clear the sign-in session.", error);
  }
}

function authenticate(username, password) {
  const account = findAccount(username);
  return account && account.password === password ? account : null;
}

function isSuperadmin() {
  return Boolean(currentUser && currentUser.role === "Superadmin");
}

function isAdministrator() {
  return Boolean(currentUser && (currentUser.role === "Superadmin" || currentUser.role === "Admin"));
}

function canManageData() {
  if (!currentUser) return false;
  if (currentUser.role === "ASO Viewer") return Boolean(currentUser.canEdit);
  return currentUser.role !== "Centre";
}

function canLockSections() {
  return isSuperadmin();
}

function canViewUsers() {
  return isAdministrator();
}

function canManageUsers() {
  return isAdministrator();
}

function isAdminAccount() {
  return Boolean(currentUser && currentUser.role === "Admin");
}

/* Admin is protected from everyone. Superadmin is editable by admin only. */
function canManageUser(account) {
  if (!canManageUsers() || !account) return false;
  if (account.role === "Admin") return false;
  if (isAdminAccount()) return true;
  return account.role !== "Superadmin";
}

function isCentreUser() {
  return Boolean(currentUser && currentUser.role === "Centre" && currentUser.centre);
}

function currentUserCentre() {
  return isCentreUser() ? currentUser.centre : "";
}

function actorName() {
  return currentUser ? currentUser.name : "Unknown user";
}

function actorCode() {
  return currentUser ? currentUser.username : "";
}

function createUser(payload) {
  if (!canManageUsers()) return { error: "Only a superadmin or admin can create users." };
  const account = normaliseUser(payload);
  if (!account.username || !account.name) return { error: "Login ID and name are required." };
  if (findAccount(account.username)) return { error: "That login ID already exists." };
  if (!USER_ROLES.includes(account.role) || account.role === "Superadmin") return { error: "Choose a valid role." };
  if (account.role === "Admin" && !isAdminAccount()) return { error: "Only an admin can create another admin." };
  if (account.role === "Centre" && !account.centre) return { error: "Choose the centre this login can see." };
  userAccounts.push(account);
  saveUsers();
  return { user: account };
}

function updateUser(username, payload) {
  if (!canManageUsers()) return { error: "Only a superadmin or admin can change users." };
  const account = findAccount(username);
  if (!account) return { error: "That user no longer exists." };
  if (!canManageUser(account)) return { error: account.role === "Admin" ? "The admin account is protected from all changes." : "Only an admin can change the superadmin account." };
  const next = normaliseUser({ ...payload, username: account.username });
  if (!next.name) return { error: "Add the user's name." };
  if (next.role === "Admin" && !isAdminAccount()) return { error: "Only an admin can make another admin." };
  if (next.role === "Superadmin" && account.role !== "Superadmin") return { error: "Superadmin is reserved for the main superadmin account." };
  if (account.role === "Superadmin") next.role = "Superadmin";
  if (next.role === "Centre" && !next.centre) return { error: "Choose the centre this login can see." };
  if (!payload.password) next.password = account.password;
  Object.assign(account, next);
  saveUsers();
  if (currentUser && currentUser.username === account.username) {
    currentUser = account;
    applyUserChrome();
  }
  return { user: account };
}

function deleteUser(username) {
  const account = findAccount(username);
  if (!account) return { error: "That user no longer exists." };
  if (!canManageUsers()) return { error: "Only a superadmin or admin can delete users." };
  if (!canManageUser(account)) return { error: account.role === "Admin" ? "The admin account is protected from all changes." : "Only an admin can change the superadmin account." };
  if (account.role === "Superadmin") return { error: "Superadmin accounts are protected and cannot be deleted." };
  if (currentUser && currentUser.username === account.username) return { error: "You cannot delete your own login." };
  userAccounts = userAccounts.filter((entry) => entry.username !== account.username);
  saveUsers();
  return { user: account };
}

function changeUserPassword(username, password) {
  const account = findAccount(username);
  if (!account) return { error: "That user no longer exists." };
  if (!canManageUsers()) return { error: "Only a superadmin or admin can change passwords." };
  if (!canManageUser(account)) return { error: account.role === "Admin" ? "The admin account is protected from all changes." : "Only an admin can change the superadmin account." };
  if (String(password || "").length < 6) return { error: "Use at least 6 characters." };
  account.password = String(password);
  saveUsers();
  return { user: account };
}

function applyUserChrome() {
  if (!currentUser) return;
  const roleLabel = userRoleLabel(currentUser.role);
  document.querySelectorAll("[data-user-name]").forEach((element) => { element.textContent = currentUser.name; });
  document.querySelectorAll("[data-user-initials]").forEach((element) => { element.textContent = initials(currentUser.name); });
  document.querySelectorAll("[data-user-role]").forEach((element) => { element.textContent = roleLabel; });
  document.querySelectorAll("[data-user-scope]").forEach((element) => { element.textContent = isCentreUser() ? currentUser.centre : "ASO Users"; });
  document.querySelectorAll("[data-user-username]").forEach((element) => { element.textContent = currentUser.username; });

  const accountButton = document.querySelector("[data-action='toggle-account']");
  if (accountButton) {
    accountButton.setAttribute("aria-label", `Account menu for ${initials(currentUser.name)}, ${currentUser.name}, ${roleLabel}`);
    accountButton.title = `${currentUser.name} · ${roleLabel}`;
  }
  document.body.dataset.authRole = isCentreUser() ? "centre" : isAdministrator() ? "admin" : "aso";
  document.body.dataset.canEdit = String(canManageData());
}

function showLoginGate() {
  const gate = document.getElementById("login-gate");
  const app = document.getElementById("app-shell");
  if (gate) gate.hidden = false;
  if (app) app.hidden = true;
  document.title = LOGIN_DOCUMENT_TITLE;
}

function showPortal() {
  const gate = document.getElementById("login-gate");
  const app = document.getElementById("app-shell");
  if (gate) gate.hidden = true;
  if (app) app.hidden = false;
}

function setLoginError(message) {
  const error = document.getElementById("login-error");
  if (!error) return;
  error.textContent = message;
  error.hidden = !message;
}

function completeSignIn(account) {
  currentUser = account;
  saveSession(account);
  showPortal();
  applyUserChrome();
  document.dispatchEvent(new CustomEvent("auth:success"));
}

function wireLogin() {
  const form = document.getElementById("login-form");
  const username = document.getElementById("login-username");
  const password = document.getElementById("login-password");
  const passwordToggle = document.querySelector("[data-action='toggle-password']");
  if (!form || !username || !password) return;

  document.title = LOGIN_DOCUMENT_TITLE;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const account = authenticate(username.value, password.value);
    if (!account) {
      setLoginError("Incorrect username or password. Please try again.");
      username.setAttribute("aria-invalid", "true");
      password.setAttribute("aria-invalid", "true");
      password.value = "";
      password.focus();
      return;
    }
    setLoginError("");
    const submit = form.querySelector("button[type='submit']");
    if (submit) {
      submit.disabled = true;
      submit.textContent = "Signing in…";
    }
    completeSignIn(account);
  });

  [username, password].forEach((input) => {
    input.addEventListener("input", () => {
      setLoginError("");
      username.removeAttribute("aria-invalid");
      password.removeAttribute("aria-invalid");
    });
  });

  passwordToggle?.addEventListener("click", () => {
    const showing = password.type === "text";
    password.type = showing ? "password" : "text";
    passwordToggle.textContent = showing ? "Show" : "Hide";
    passwordToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    passwordToggle.setAttribute("aria-pressed", String(!showing));
    password.focus();
  });
}

function initAuth() {
  const session = readSession();
  const account = session ? findAccount(session.username) : null;
  if (!account) {
    if (session) clearSession();
    showLoginGate();
    wireLogin();
    return false;
  }
  currentUser = account;
  showPortal();
  applyUserChrome();
  return true;
}

function signOut() {
  clearSession();
  currentUser = null;
  window.location.reload();
}
