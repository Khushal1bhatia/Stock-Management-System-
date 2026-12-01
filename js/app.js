"use strict";

/* ------------------------------------------------------------------ */
/* Appearance                                                         */
/* ------------------------------------------------------------------ */

function themeStorageKey() {
  return currentUser ? `${THEME_STORAGE_KEY}:${currentUser.username}` : THEME_STORAGE_KEY;
}

function canUseDarkTheme() {
  return isAdministrator();
}

/* Actions that change data. The dispatcher blocks them for read-only users. */
const WRITE_ACTIONS = new Set([
  "add-product", "edit-product", "adjust-stock", "delete-product",
  "add-centre", "edit-centre", "delete-centre",
  "add-document", "save-document-no", "upload-document-pdf", "delete-document",
  "add-catalogue-item", "edit-catalogue-item", "delete-catalogue-item",
  "log-movement", "add-user", "edit-user", "delete-user", "change-user-password"
]);

function applyPermissionChrome() {
  const canEdit = canManageData();
  document.querySelectorAll("[data-action]").forEach((element) => {
    const action = element.dataset.action;
    if (!canEdit && (WRITE_ACTIONS.has(action) || action === "row-menu")) element.hidden = true;
  });
  const usersNav = document.querySelector("[data-nav='users']");
  if (usersNav) usersNav.hidden = !canViewUsers();
  if (isCentreUser()) {
    document.querySelectorAll("[data-action='open-search'], .notif-wrap, .side-attention").forEach((element) => {
      element.hidden = true;
    });
  }
}

/* Centre logins are pinned to their own centre page. */
function centreUserHash() {
  return `#/centres/${centreSlug(currentUser.centre)}`;
}

function enforceCentreScope() {
  if (!isCentreUser()) return false;
  const home = centreUserHash();
  if (location.hash !== home) history.replaceState(null, "", home);
  ui.route = "centres";
  ui.centreSlug = centreSlug(currentUser.centre);
  ui.itemSlug = null;
  ui.departmentSlug = null;
  return true;
}

function getTheme() {
  if (!canUseDarkTheme()) return "light";
  try {
    return localStorage.getItem(themeStorageKey()) === "dark" ? "dark" : "light";
  } catch (error) {
    return "light";
  }
}

function applyTheme(theme) {
  const next = theme === "dark" && canUseDarkTheme() ? "dark" : "light";
  const dark = next === "dark";
  document.documentElement.dataset.theme = next;

  const meta = document.getElementById("meta-theme-color");
  if (meta) meta.setAttribute("content", dark ? "#0f1511" : "#f2ebdc");

  document.querySelectorAll("[data-action='toggle-theme']").forEach((toggle) => {
    toggle.setAttribute("aria-checked", String(dark));
    toggle.setAttribute("aria-label", "Dark theme");
    toggle.setAttribute("title", dark ? "Pull the cord for light theme" : "Pull the cord for dark theme");
  });

  document.querySelectorAll("[data-action='set-theme']").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeValue === next));
  });
}

function setTheme(theme) {
  if (!canUseDarkTheme()) {
    applyTheme("light");
    return;
  }
  const next = theme === "dark" ? "dark" : "light";
  try {
    localStorage.setItem(themeStorageKey(), next);
  } catch (error) {
    console.warn("Could not save the appearance setting.", error);
  }
  applyTheme(next);
}

function toggleTheme() {
  setTheme(getTheme() === "dark" ? "light" : "dark");
}

/* ------------------------------------------------------------------ */
/* Notifications                                                      */
/* ------------------------------------------------------------------ */

function closeNotifications() {
  const panel = document.getElementById("notif-panel");
  const button = document.querySelector("[data-action='toggle-notifications']");
  if (panel) panel.hidden = true;
  if (button) button.setAttribute("aria-expanded", "false");
}

function toggleNotifications() {
  const panel = document.getElementById("notif-panel");
  const button = document.querySelector("[data-action='toggle-notifications']");
  if (!panel || !button) return;
  if (panel.hidden) {
    closeAccountMenu();
    renderNotifications();
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
  } else {
    closeNotifications();
  }
}

/* ------------------------------------------------------------------ */
/* Account menu                                                       */
/* ------------------------------------------------------------------ */

function closeAccountMenu() {
  const panel = document.getElementById("account-panel");
  const button = document.querySelector("[data-action='toggle-account']");
  if (panel) panel.hidden = true;
  if (button) button.setAttribute("aria-expanded", "false");
}

function toggleAccountMenu() {
  const panel = document.getElementById("account-panel");
  const button = document.querySelector("[data-action='toggle-account']");
  if (!panel || !button) return;
  const opening = panel.hidden;
  closeNotifications();
  closeRowMenu();
  panel.hidden = !opening;
  button.setAttribute("aria-expanded", String(opening));
}

/* ------------------------------------------------------------------ */
/* Export                                                             */
/* ------------------------------------------------------------------ */

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportInventoryCsv() {
  const products = inventoryFilteredProducts();
  if (!products.length) {
    showToast("Nothing to export", "Adjust the filters so at least one product is visible.", "error");
    return;
  }
  const header = ["Product", "SKU", "Category", "Supplier", "Unit", "On hand", "Reorder point", "Unit cost (INR)", "Sale price (INR)", "Stock value (INR)", "Status"];
  const rows = products.map((product) => [
    csvCell(product.name),
    csvCell(product.sku),
    csvCell(product.category),
    csvCell(product.supplier),
    csvCell(product.unit),
    product.stock,
    product.reorder,
    Number(product.cost).toFixed(2),
    Number(product.price).toFixed(2),
    (Number(product.stock) * Number(product.cost)).toFixed(2),
    csvCell(STATUS[statusOf(product)].label)
  ].join(","));
  const csv = `\ufeff${header.join(",")}\r\n${rows.join("\r\n")}\r\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `stock-management-inventory-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Inventory exported", `${products.length} ${plural(products.length, "product")} written to CSV`);
}

function exportCentresCsv() {
  const centres = centreMasterRows();
  if (!centres.length) {
    showToast("Nothing to export", "Adjust the search so at least one centre is visible.", "error");
    return;
  }
  const header = ["Centre", "Badge code", "Type", "Parent centre", "Area name", "Incharge name", "Incharge phone", "Email Id"];
  const rows = centres.map((centre) => [
    csvCell(centre.name),
    csvCell(centre.code),
    csvCell(CENTRE_TYPE_LABEL[centre.type] || centre.type),
    csvCell(centre.parent || ""),
    csvCell(centre.areaName || CENTRE_AREA_NAME),
    csvCell(centre.incharge || ""),
    csvCell(centre.inchargePhone || ""),
    csvCell(centre.gmail || "")
  ].join(","));
  const csv = `\ufeff${header.join(",")}\r\n${rows.join("\r\n")}\r\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `stockroom-centre-master-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Centre master exported", `${centres.length} ${plural(centres.length, "centre")} written to CSV`);
}

function exportDocumentsCsv() {
  const records = loadDocuments();
  if (!records.length) {
    showToast("Nothing to export", "Add a document before exporting the document master.", "error");
    return;
  }
  const header = ["Document code", "Document name", "Description", "Doc No.", "PDF"];
  const rows = records.map((record) => [
    csvCell(record.code),
    csvCell(record.name),
    csvCell(record.description || ""),
    csvCell(record.docNo || ""),
    csvCell(record.fileName || "")
  ].join(","));
  const csv = `\ufeff${header.join(",")}\r\n${rows.join("\r\n")}\r\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `stockroom-document-master-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Document master exported", `${records.length} ${plural(records.length, "document")} written to CSV`);
}

function exportCatalogueCsv() {
  const items = catalogueSorted(catalogueFiltered());
  if (!items.length) {
    showToast("Nothing to export", "Adjust the search so at least one item is visible.", "error");
    return;
  }
  const header = ["Code", "Item name", "Standard name", "Description", "Category", "Subcategory", "Classification", "Sensitivity", "Remark"];
  const rows = items.map((item) => [
    csvCell(item.code),
    csvCell(item.name),
    csvCell(item.standardName),
    csvCell(item.description),
    csvCell(item.category),
    csvCell(item.subcategory),
    csvCell(item.classification),
    csvCell(item.sensitivity),
    csvCell(item.remark)
  ].join(","));
  const csv = `\ufeff${header.join(",")}\r\n${rows.join("\r\n")}\r\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `stockroom-item-catalogue-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  document.getElementById("catalogue-export")?.removeAttribute("open");
  showToast("Item catalogue exported", `${items.length} ${plural(items.length, "item")} written to CSV`);
}

function exportPhysicalStockCsv() {
  const data = physicalStockState.data;
  if (!data) {
    showToast("Register still loading", "Wait for the physical stock register to load, then export again.", "error");
    return;
  }
  const rows = physicalStockFiltered();
  if (!rows.length) {
    showToast("Nothing to export", "Adjust the search or filters so at least one stock line is visible.", "error");
    return;
  }
  const header = data.columns.map((column) => csvCell(column.label));
  const lines = rows.map((row) => data.columns.map((column) => csvCell(row[column.key])).join(","));
  const csv = `\ufeff${header.join(",")}\r\n${lines.join("\r\n")}\r\n`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `faridabad-physical-stock-${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast("Item master exported", `${rows.length} ${plural(rows.length, "stock line")} written to CSV`);
}

/* ------------------------------------------------------------------ */
/* Actions                                                            */
/* ------------------------------------------------------------------ */

function setInventoryStatus(status) {
  ui.inventory.status = status;
  renderInventoryTable();
}

function reviewAttention() {
  closeNotifications();
  ui.inventory = { q: "", category: "all", supplier: "all", status: "attention", sort: "name", dir: "asc" };
  navigate("inventory");
}

function clearInventoryFilters() {
  ui.inventory = { q: "", category: "all", supplier: "all", status: "all", sort: "name", dir: "asc" };
  render();
  setTimeout(() => document.getElementById("inventory-search")?.focus(), 20);
}

function requireUnlocked(actionLabel, sections = []) {
  const scope = [...new Set([ui.route, ...sections])];
  const lockedSection = scope.find((section) => LOCKABLE_SECTIONS.includes(section) && isSectionLocked(section));
  if (!lockedSection) return true;
  showToast(`${LOCK_SECTION_LABELS[lockedSection]} locked`, `${actionLabel} is disabled while a superadmin has this section locked.`, "error");
  return false;
}

function toggleSectionLock() {
  if (!canLockSections()) {
    showToast("Superadmin access required", "Only the superadmin can lock or unlock sections.", "error");
    return;
  }
  const section = ui.route;
  const label = LOCK_SECTION_LABELS[section] || "This section";
  const next = !isSectionLocked(section);
  setSectionLock(section, next);
  render();
  showToast(
    next ? `${label} locked` : `${label} unlocked`,
    next ? "Adding, editing, and removing records is paused for everyone." : "Editing access is restored for this section.",
    next ? "info" : "success"
  );
}

function confirmDelete(productId) {
  if (!requireUnlocked("Removing products", ["inventory"])) return;
  const product = getProduct(productId);
  if (!product) return;
  openConfirmDialog({
    title: "Remove product?",
    message: `“${product.name}” will be removed from inventory. Its past movements stay in the audit trail. This cannot be undone.`,
    label: "Remove product",
    onConfirm: () => {
      state.products = state.products.filter((item) => item.id !== productId);
      saveState();
      render();
      showToast("Product removed", `${product.name} · movement history retained`, "info");
    }
  });
}

function confirmDeleteCentre(slug) {
  if (!requireUnlocked("Removing centres", ["centres"])) return;
  const centre = centreBySlug(slug);
  if (!centre) return;
  const branches = getCentreChildren(centre);
  if (branches.length) {
    showToast(
      "Centre has branches",
      `${centre.name} still has ${branches.length} ${plural(branches.length, "branch", "branches")}. Move or remove them first.`,
      "error"
    );
    return;
  }
  openConfirmDialog({
    title: "Remove centre?",
    message: `“${centre.name}” will be removed from the centre master along with its requirement lines. This cannot be undone.`,
    label: "Remove centre",
    onConfirm: () => {
      if (!removeCentre(centre.name)) {
        showToast("Could not remove centre", "Move or remove its branches first.", "error");
        return;
      }
      render();
      showToast("Centre removed", `${centre.name} · centre master updated`, "info");
    }
  });
}

/* ------------------------------------------------------------------ */
/* Document Master actions                                            */
/* ------------------------------------------------------------------ */

function saveDocumentNumber(id, inputElement = null) {
  const record = documentById(id);
  if (!record) return;
  const input = inputElement || document.querySelector(`[data-doc-no="${CSS.escape(id)}"]`);
  const value = input ? input.value.trim() : "";
  if (!value) {
    showToast("Doc No. required", `Enter the document number for ${record.code}.`, "error");
    if (input) input.focus();
    return;
  }
  updateDocumentDocNo(id, value);
  showToast("Doc No. saved", `${record.code} · ${value}`);
}

function requestDocumentUpload(id) {
  const input = document.querySelector(`[data-doc-file="${CSS.escape(id)}"]`);
  if (input) input.click();
}

async function uploadDocumentPdf(id, file) {
  const record = documentById(id);
  if (!record) return;
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name || "");
  if (!isPdf) {
    showToast("PDF required", "Choose a PDF file to upload.", "error");
    return;
  }
  if (file.size > MAX_DOCUMENT_PDF_BYTES) {
    showToast(
      "PDF too large",
      `Keep the upload under ${Math.round(MAX_DOCUMENT_PDF_BYTES / (1024 * 1024))} MB.`,
      "error"
    );
    return;
  }
  try {
    await saveDocumentPdf(id, file);
    updateDocumentPdf(id, {
      fileName: file.name,
      fileType: file.type || "application/pdf",
      fileSize: file.size
    });
    renderDocumentRows();
    showToast("PDF uploaded", `${record.code} · ${file.name}`);
  } catch (error) {
    console.error("Could not store the PDF.", error);
    showToast("PDF not saved", "This browser could not store the file. Try a smaller PDF.", "error");
  }
}

async function openDocumentPdf(id) {
  const record = documentById(id);
  if (!record || !record.fileName) {
    showToast("No PDF uploaded", "Upload a PDF for this document first.", "error");
    return;
  }
  try {
    const file = await readDocumentPdf(id);
    if (!file) {
      showToast("PDF missing", "The stored file could not be found. Upload it again.", "error");
      return;
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    console.error("Could not open the stored PDF.", error);
    showToast("PDF not available", "This browser could not read the stored file.", "error");
  }
}

function confirmDeleteCatalogueItem(id) {
  const item = catalogueItemById(id);
  if (!item) return;
  openConfirmDialog({
    title: "Delete item?",
    message: `“${item.code} — ${item.name}” will be removed from the item master catalogue. This cannot be undone.`,
    label: "Delete item",
    onConfirm: () => {
      removeCatalogueItem(id);
      renderCatalogueRows();
      renderChrome();
      showToast("Item deleted", `${item.code} · ${item.name}`, "info");
    }
  });
}

function confirmDeleteUser(username) {
  const account = findAccount(username);
  if (!account) return;
  openConfirmDialog({
    title: "Delete user?",
    message: `“${account.username}” will lose access to the portal. This cannot be undone.`,
    label: "Delete user",
    onConfirm: () => {
      const result = deleteUser(username);
      if (result.error) {
        showToast("Could not delete user", result.error, "error");
        return;
      }
      renderUserRows();
      renderChrome();
      showToast("User deleted", account.username, "info");
    }
  });
}

function confirmDeleteDocument(id) {
  const record = documentById(id);
  if (!record) return;
  openConfirmDialog({
    title: "Delete document?",
    message: `“${record.code} — ${record.name}” will be removed from the document master${record.fileName ? " along with its uploaded PDF" : ""}. This cannot be undone.`,
    label: "Delete document",
    onConfirm: async () => {
      removeDocument(id);
      try {
        await deleteDocumentPdf(id);
      } catch (error) {
        console.warn("Could not remove the stored PDF.", error);
      }
      renderDocumentRows();
      showToast("Document deleted", `${record.code} · ${record.name}`, "info");
    }
  });
}

function handleAction(element) {
  const action = element.dataset.action;
  const id = element.dataset.id || element.dataset.doc || "";
  if (!action) return;

  if (WRITE_ACTIONS.has(action) && !canManageData()) {
    showToast("View-only access", "A superadmin has not given this account edit access.", "error");
    return;
  }

  if (element.closest("#row-menu") && !["adjust-stock", "edit-product", "delete-product"].includes(action)) {
    closeRowMenu();
  }

  switch (action) {
    case "toggle-section-lock":
      toggleSectionLock();
      break;
    case "toggle-masters":
      toggleMastersGroup();
      break;
    case "toggle-account":
      toggleAccountMenu();
      break;
    case "toggle-theme":
      toggleTheme();
      break;
    case "set-theme":
      setTheme(element.dataset.themeValue);
      break;
    case "logout":
      signOut();
      break;
    case "open-search":
      openSearch();
      break;
    case "toggle-notifications":
      toggleNotifications();
      break;
    case "close-notifications":
      closeNotifications();
      break;
    case "review-attention":
      reviewAttention();
      break;
    case "add-product":
      openProductDialog();
      break;
    case "edit-product":
      closeRowMenu();
      openProductDialog(id);
      break;
    case "adjust-stock":
      closeRowMenu();
      openAdjustDialog(id, "in");
      break;
    case "receive-stock":
      closeNotifications();
      closeRowMenu();
      openAdjustDialog(id, "in");
      break;
    case "delete-product":
      closeRowMenu();
      confirmDelete(id);
      break;
    case "row-menu":
      openRowMenu(element);
      break;
    case "export-csv":
      exportInventoryCsv();
      break;
    case "export-centres":
      exportCentresCsv();
      break;
    case "export-documents":
      exportDocumentsCsv();
      break;
    case "add-document":
      openDocumentDialog();
      break;
    case "save-document-no":
      saveDocumentNumber(id);
      break;
    case "upload-document-pdf":
      requestDocumentUpload(id);
      break;
    case "open-document-pdf":
      openDocumentPdf(id);
      break;
    case "delete-document":
      confirmDeleteDocument(id);
      break;
    case "add-centre":
      openCentreDialog();
      break;
    case "edit-centre":
      openCentreDialog(element.dataset.centre);
      break;
    case "delete-centre":
      confirmDeleteCentre(element.dataset.centre);
      break;
    case "sort-centres": {
      const sortKey = element.dataset.sort;
      if (ui.centres.sort === sortKey) ui.centres.dir = ui.centres.dir === "asc" ? "desc" : "asc";
      else {
        ui.centres.sort = sortKey;
        ui.centres.dir = "asc";
      }
      renderCentreMasterRows();
      break;
    }
    case "close-dialog": {
      const dialog = element.closest("dialog");
      if (dialog) closeDialog(dialog);
      break;
    }
    case "filter-status":
      setInventoryStatus(element.dataset.status);
      break;
    case "sort-inventory": {
      const sortKey = element.dataset.sort;
      if (ui.inventory.sort === sortKey) ui.inventory.dir = ui.inventory.dir === "asc" ? "desc" : "asc";
      else {
        ui.inventory.sort = sortKey;
        ui.inventory.dir = sortKey === "stock" ? "desc" : "asc";
      }
      renderInventoryTable();
      break;
    }
    case "clear-filters":
      clearInventoryFilters();
      break;
    case "view-supplier":
      ui.inventory = { q: "", category: "all", supplier: element.dataset.supplier || "all", status: "all", sort: "name", dir: "asc" };
      navigate("inventory");
      if (ui.route === "inventory") render();
      break;
    case "filter-centres":
      ui.centres.status = element.dataset.status || "all";
      renderCentresGrid();
      break;
    case "clear-centre-filters":
      ui.centres = { q: "", status: "all", type: "all", sort: "name", dir: "asc" };
      render();
      setTimeout(() => document.getElementById("centre-search")?.focus(), 20);
      break;
    case "clear-incharge": {
      const form = document.getElementById("centre-form");
      if (form) {
        form.elements.incharge.value = "";
        clearFieldError(form, "incharge");
        form.elements.incharge.focus();
      }
      break;
    }
    case "item-page": {
      const page = Number(element.dataset.page);
      if (Number.isFinite(page) && page > 0) {
        ui.items.page = Math.floor(page);
        renderPhysicalStockGrid();
      }
      break;
    }
    case "export-items":
      exportPhysicalStockCsv();
      break;
    case "retry-items":
      retryPhysicalStockPage();
      break;
    case "clear-item-filters":
      ui.items = { q: "", place: "all", differences: false, page: 1 };
      render();
      setTimeout(() => document.getElementById("item-search")?.focus(), 20);
      break;
    case "catalogue-page": {
      const page = Number(element.dataset.page);
      if (Number.isFinite(page) && page > 0) {
        ui.catalogue.page = Math.floor(page);
        renderCatalogueRows();
      }
      break;
    }
    case "catalogue-sort": {
      const sortKey = element.dataset.sort;
      if (ui.catalogue.sort === sortKey) ui.catalogue.dir = ui.catalogue.dir === "asc" ? "desc" : "asc";
      else {
        ui.catalogue.sort = sortKey;
        ui.catalogue.dir = "asc";
      }
      ui.catalogue.page = 1;
      renderCatalogueRows();
      break;
    }
    case "clear-catalogue-filters":
      ui.catalogue = { q: "", letter: "", sort: "code", dir: "asc", page: 1, perPage: 50 };
      render();
      setTimeout(() => document.getElementById("catalogue-search")?.focus(), 20);
      break;
    case "export-catalogue":
      exportCatalogueCsv();
      break;
    case "add-user":
      openUserDialog();
      break;
    case "edit-user":
      openUserDialog(element.dataset.user);
      break;
    case "delete-user":
      confirmDeleteUser(element.dataset.user);
      break;
    case "change-user-password":
      openPasswordDialog(element.dataset.user);
      break;
    case "add-catalogue-item":
      if (!itemCatalogueState.items) {
        loadItemCatalogue()
          .then(() => openCatalogueDialog())
          .catch(() => showToast("Catalogue unavailable", "The item list could not be loaded.", "error"));
      } else {
        openCatalogueDialog();
      }
      break;
    case "edit-catalogue-item":
      openCatalogueDialog(id);
      break;
    case "delete-catalogue-item":
      confirmDeleteCatalogueItem(id);
      break;
    case "retry-catalogue":
      itemCataloguePromise = null;
      itemCatalogueState.status = "idle";
      itemCatalogueState.error = null;
      loadCataloguePage();
      break;
    case "filter-departments":
      ui.departments.status = element.dataset.status || "all";
      renderDepartmentsGrid();
      break;
    case "clear-department-filters":
      ui.departments = { q: "", status: "all" };
      render();
      setTimeout(() => document.getElementById("department-search")?.focus(), 20);
      break;
    case "log-movement":
      openAdjustDialog(null, "in");
      break;
    case "filter-movements":
      ui.movements.type = element.dataset.type;
      renderMovementsTable();
      break;
    case "adjust-type":
      setAdjustType(element.dataset.type);
      break;
    case "qty-preset": {
      const qty = document.getElementById("adjust-qty");
      if (qty) {
        qty.value = element.dataset.qty || "";
        clearFieldError(document.getElementById("adjust-form"), "qty");
        updateAdjustPreview();
      }
      break;
    }
    default:
      break;
  }

  if (element.closest("#row-menu") && ["adjust-stock", "edit-product", "delete-product"].includes(action)) {
    closeRowMenu();
  }
}

/* ------------------------------------------------------------------ */
/* Wiring                                                             */
/* ------------------------------------------------------------------ */

function wireDialogs() {
  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      lockBodyForDialogs();
      if (dialog.id === "confirm-dialog") ui.pendingConfirm = null;
    });
  });

  const productForm = document.getElementById("product-form");
  productForm?.addEventListener("submit", submitProductForm);
  ["input", "change"].forEach((eventName) => {
    productForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(productForm, event.target.name);
    });
  });
  document.getElementById("product-category")?.addEventListener("change", (event) => {
    if (!productForm || productForm.elements.id.value) return;
    const sku = document.getElementById("product-sku");
    if (sku && (!sku.value || /^[A-Z]{3}-\d{4}$/.test(sku.value))) {
      sku.value = generateSku(event.target.value);
      clearFieldError(productForm, "sku");
    }
  });

  const centreForm = document.getElementById("centre-form");
  centreForm?.addEventListener("submit", submitCentreForm);
  document.getElementById("centre-type")?.addEventListener("change", () => syncCentreParentField(centreForm));
  document.getElementById("centre-code")?.addEventListener("input", (event) => {
    const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
    if (event.target.value !== digits) event.target.value = digits;
  });
  ["input", "change"].forEach((eventName) => {
    centreForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(centreForm, event.target.name);
    });
  });

  const documentForm = document.getElementById("document-form");
  documentForm?.addEventListener("submit", submitDocumentForm);
  ["input", "change"].forEach((eventName) => {
    documentForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(documentForm, event.target.name);
    });
  });

  const catalogueForm = document.getElementById("catalogue-form");
  catalogueForm?.addEventListener("submit", submitCatalogueForm);
  ["input", "change"].forEach((eventName) => {
    catalogueForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(catalogueForm, event.target.name);
    });
  });

  const userForm = document.getElementById("user-form");
  userForm?.addEventListener("submit", submitUserForm);
  userForm?.addEventListener("change", (event) => {
    if (event.target.name === "role") syncUserDialogFields();
  });
  ["input", "change"].forEach((eventName) => {
    userForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(userForm, event.target.name);
    });
  });

  const passwordForm = document.getElementById("password-form");
  passwordForm?.addEventListener("submit", submitPasswordForm);
  ["input", "change"].forEach((eventName) => {
    passwordForm?.addEventListener(eventName, (event) => {
      if (event.target?.name) clearFieldError(passwordForm, event.target.name);
    });
  });

  const adjustForm = document.getElementById("adjust-form");
  adjustForm?.addEventListener("submit", submitAdjustForm);  document.getElementById("adjust-qty")?.addEventListener("input", () => {
    clearFieldError(adjustForm, "qty");
    updateAdjustPreview();
  });
  document.getElementById("adjust-product")?.addEventListener("change", (event) => {
    ui.adjust.productId = event.target.value;
    updateAdjustUI({ setQty: ui.adjust.type === "set" });
    updateAdjustPreview();
    clearFormErrors(adjustForm);
  });

  document.getElementById("confirm-form")?.addEventListener("submit", submitConfirm);

  const searchInput = document.getElementById("palette-input");
  searchInput?.addEventListener("input", () => renderPalette(searchInput.value));
  searchInput?.addEventListener("keydown", handlePaletteKey);
  document.getElementById("palette-results")?.addEventListener("click", (event) => {
    const item = event.target.closest(".palette-item");
    if (item) selectPaletteProduct(Number(item.dataset.index));
  });

  document.getElementById("search-dialog")?.addEventListener("close", () => {
    const trigger = document.querySelector("[data-action='open-search']");
    if (trigger) trigger.focus();
  });
}

function wireGlobalEvents() {
  document.addEventListener("click", (event) => {
    const notificationPanel = document.getElementById("notif-panel");
    if (notificationPanel && !notificationPanel.hidden && !event.target.closest(".notif-wrap")) closeNotifications();
    const accountPanel = document.getElementById("account-panel");
    if (accountPanel && !accountPanel.hidden && !event.target.closest(".account-wrap")) closeAccountMenu();
    const rowMenu = document.getElementById("row-menu");
    if (rowMenu && !rowMenu.hidden && !event.target.closest("#row-menu") && !event.target.closest("[data-action='row-menu']")) closeRowMenu();

    const catalogueExport = document.getElementById("catalogue-export");
    if (catalogueExport && catalogueExport.open && !event.target.closest("#catalogue-export")) catalogueExport.removeAttribute("open");

    const actionElement = event.target.closest("[data-action]");
    if (!actionElement) return;
    if (actionElement.tagName === "A") event.preventDefault();
    handleAction(actionElement);
  });

  document.addEventListener("keydown", (event) => {
    const modifier = event.ctrlKey || event.metaKey;
    const target = event.target;
    const isTyping = target instanceof HTMLElement && (
      target.tagName === "INPUT" ||
      target.tagName === "SELECT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable
    );
    if (modifier && event.key.toLowerCase() === "k") {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === "/" && !isTyping && !document.querySelector("dialog[open]")) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === "Escape") {
      closeNotifications();
      closeAccountMenu();
      closeRowMenu();
    }
  });

  window.addEventListener("hashchange", () => {
    if (isCentreUser()) {
      enforceCentreScope();
      closeNotifications();
      closeRowMenu();
      render();
      window.scrollTo({ top: 0, behavior: "auto" });
      return;
    }
    const nextRoute = getRouteFromHash();
    const nextCentreSlug = getCentreSlugFromHash();
    const nextItemSlug = getItemSlugFromHash();
    const nextDepartmentSlug = getDepartmentSlugFromHash();
    const changed = nextRoute !== ui.route || nextCentreSlug !== ui.centreSlug || nextItemSlug !== ui.itemSlug || nextDepartmentSlug !== ui.departmentSlug;
    ui.route = nextRoute;
    ui.centreSlug = nextCentreSlug;
    ui.itemSlug = nextItemSlug;
    ui.departmentSlug = nextDepartmentSlug;
    closeNotifications();
    closeRowMenu();
    render();
    if (changed) window.scrollTo({ top: 0, behavior: "auto" });
  });

  window.addEventListener("resize", () => {
    closeRowMenu();
    closeAccountMenu();
  });
  window.addEventListener("scroll", () => {
    closeRowMenu();
    closeAccountMenu();
  }, true);
  window.addEventListener("storage", (event) => {
    if (event.key === themeStorageKey()) {
      applyTheme(getTheme());
      return;
    }
    if (event.key === LOCK_STORAGE_KEY) {
      sectionLocks = readSectionLocks();
      render();
      return;
    }
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try {
      const next = JSON.parse(event.newValue);
      if (validState(next)) {
        state = next;
        render();
        showToast("Inventory synced", "Another tab updated the inventory data.", "info");
      }
    } catch (error) {
      console.warn("Could not sync saved stock data.", error);
    }
  });
}

function setPlatformKeyHint() {
  const labels = document.querySelectorAll("[data-kbd]");
  const isApple = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
  const hint = isApple ? "⌘K" : "Ctrl K";
  labels.forEach((label) => { label.textContent = hint; });
  document.querySelector("[data-action='open-search']")?.setAttribute("aria-label", `Search stock ${hint}`);
}

let portalStarted = false;

function prefetchPhysicalStock() {
  const run = () => {
    loadPhysicalStock().catch(() => {});
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 2000 });
  } else {
    setTimeout(run, 600);
  }
}

function prefetchItemCatalogue() {
  const run = () => {
    loadItemCatalogue().catch(() => {});
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 2500 });
  } else {
    setTimeout(run, 900);
  }
}

function startPortal() {
  if (portalStarted) return;
  portalStarted = true;
  setPlatformKeyHint();
  applyTheme(getTheme());
  if (!location.hash) {
    history.replaceState(null, "", "#/overview");
  }
  ui.route = getRouteFromHash();
  ui.centreSlug = getCentreSlugFromHash();
  ui.itemSlug = getItemSlugFromHash();
  ui.departmentSlug = getDepartmentSlugFromHash();
  enforceCentreScope();
  wireDialogs();
  wireGlobalEvents();
  render();
  prefetchPhysicalStock();
  prefetchItemCatalogue();
}

function init() {
  if (initAuth()) {
    startPortal();
    return;
  }
  document.addEventListener("auth:success", startPortal, { once: true });
}

init();
