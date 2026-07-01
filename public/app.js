const state = {
  currentUser: null,
  approvers: [],
  departments: [],
  workflowTemplates: [],
  users: [],
  auditLogs: [],
  documents: [],
  searchTerm: "",
  statusFilter: "ALL"
};

const elements = {
  loginView: document.querySelector("#login-view"),
  appFrame: document.querySelector("#app-frame"),
  sidebar: document.querySelector(".sidebar"),
  mainArea: document.querySelector(".main-area"),
  navItems: [...document.querySelectorAll(".main-nav .nav-item")],
  loadingOverlay: document.querySelector("#loading-overlay"),
  loadingTitle: document.querySelector("#loading-title"),
  loadingMessage: document.querySelector("#loading-message"),
  loginForm: document.querySelector("#login-form"),
  loginEmail: document.querySelector("#login-email"),
  loginPassword: document.querySelector("#login-password"),
  accountName: document.querySelector("#account-name"),
  logoutButton: document.querySelector("#logout-button"),
  suiteLauncherButton: document.querySelector("#suite-launcher-button"),
  appLauncherPanel: document.querySelector("#app-launcher-panel"),
  suiteSearchInput: document.querySelector("#suite-search-input"),
  suiteSettingsButton: document.querySelector("#suite-settings-button"),
  suiteHelpButton: document.querySelector("#suite-help-button"),
  suiteUserAvatar: document.querySelector("#suite-user-avatar"),
  suiteToast: document.querySelector("#suite-toast"),
  currentUser: document.querySelector("#current-user"),
  documentForm: document.querySelector("#document-form"),
  editingDocumentId: document.querySelector("#editing-document-id"),
  titleInput: document.querySelector("#title-input"),
  typeInput: document.querySelector("#type-input"),
  departmentInput: document.querySelector("#department-input"),
  workflowTemplateInput: document.querySelector("#workflow-template-input"),
  amountInput: document.querySelector("#amount-input"),
  vendorInput: document.querySelector("#vendor-input"),
  reasonInput: document.querySelector("#reason-input"),
  contentInput: document.querySelector("#content-input"),
  attachmentInput: document.querySelector("#attachment-input"),
  approverOptions: document.querySelector("#approver-options"),
  saveDocumentButton: document.querySelector("#save-document-button"),
  resetFormButton: document.querySelector("#reset-form-button"),
  documentList: document.querySelector("#document-list"),
  refreshButton: document.querySelector("#refresh-button"),
  commandRefreshButton: document.querySelector("#command-refresh-button"),
  statusMessage: document.querySelector("#status-message"),
  searchInput: document.querySelector("#search-input"),
  statusFilter: document.querySelector("#status-filter"),
  quickFilters: [...document.querySelectorAll("[data-status-filter]")],
  metricTotal: document.querySelector("#metric-total"),
  metricPending: document.querySelector("#metric-pending"),
  metricApproved: document.querySelector("#metric-approved"),
  metricRejected: document.querySelector("#metric-rejected"),
  adminPanel: document.querySelector("#admin-panel"),
  adminUsers: document.querySelector("#admin-users"),
  adminWorkflows: document.querySelector("#admin-workflows"),
  adminAudit: document.querySelector("#admin-audit"),
  dialog: document.querySelector("#document-dialog"),
  closeDialog: document.querySelector("#close-dialog"),
  detailStatus: document.querySelector("#detail-status"),
  detailTitle: document.querySelector("#detail-title"),
  detailContent: document.querySelector("#detail-content"),
  stepList: document.querySelector("#step-list"),
  auditList: document.querySelector("#audit-list")
};

setLoading(true, "Starting Workflow Approval", "กำลังเปิด workspace และตรวจสอบ session");

async function apiRequest(path, options = {}) {
  const headers = options.body instanceof FormData
    ? options.headers || {}
    : { "content-type": "application/json", ...(options.headers || {}) };

  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || "Request failed");
  }

  return payload.data;
}

function setStatus(message, isError = false) {
  elements.statusMessage.textContent = message;
  elements.statusMessage.style.color = isError ? "var(--danger)" : "var(--muted-strong)";
}

function setLoading(isLoading, title = "Preparing workspace", message = "กำลังจัดเตรียมข้อมูลและสิทธิ์การใช้งาน") {
  if (!elements.loadingOverlay || !elements.loadingTitle || !elements.loadingMessage) {
    return;
  }

  elements.loadingTitle.textContent = title;
  elements.loadingMessage.textContent = message;
  elements.loadingOverlay.classList.toggle("is-visible", isLoading);
}

let toastTimer;
let navUpdateFrame = 0;

function showSuiteToast(message) {
  if (!elements.suiteToast) {
    setStatus(message);
    return;
  }

  window.clearTimeout(toastTimer);
  elements.suiteToast.textContent = message;
  elements.suiteToast.hidden = false;
  elements.suiteToast.classList.add("is-visible");

  toastTimer = window.setTimeout(() => {
    elements.suiteToast.classList.remove("is-visible");
    window.setTimeout(() => {
      elements.suiteToast.hidden = true;
    }, 180);
  }, 2600);
}

function closeAppLauncher() {
  elements.appLauncherPanel.hidden = true;
  elements.suiteLauncherButton.setAttribute("aria-expanded", "false");
}

function toggleAppLauncher() {
  const willOpen = elements.appLauncherPanel.hidden;
  elements.appLauncherPanel.hidden = !willOpen;
  elements.suiteLauncherButton.setAttribute("aria-expanded", String(willOpen));
}

function handleSidebarWheel(event) {
  if (!elements.mainArea || !elements.sidebar) {
    return;
  }

  const sidebarCanScroll = elements.sidebar.scrollHeight > elements.sidebar.clientHeight + 1;
  const sidebarAtTop = elements.sidebar.scrollTop <= 0;
  const sidebarAtBottom = elements.sidebar.scrollTop + elements.sidebar.clientHeight >= elements.sidebar.scrollHeight - 1;
  const shouldMoveMainArea = !sidebarCanScroll || (event.deltaY < 0 && sidebarAtTop) || (event.deltaY > 0 && sidebarAtBottom);

  if (!shouldMoveMainArea) {
    return;
  }

  event.preventDefault();
  elements.mainArea.scrollBy({
    top: event.deltaY,
    left: 0,
    behavior: "auto"
  });
}

function updateActiveNav() {
  if (!elements.mainArea || elements.navItems.length === 0) {
    return;
  }

  const sections = elements.navItems
    .map((item) => ({
      item,
      target: document.querySelector(item.getAttribute("href"))
    }))
    .filter(({ target }) => target);

  const activeSection = sections.reduce((current, section) => {
    const offset = Math.abs(section.target.getBoundingClientRect().top - 96);
    return !current || offset < current.offset ? { ...section, offset } : current;
  }, null);

  for (const item of elements.navItems) {
    item.classList.toggle("nav-item--active", item === activeSection?.item);
  }
}

function scheduleActiveNavUpdate() {
  if (navUpdateFrame) {
    return;
  }

  navUpdateFrame = window.requestAnimationFrame(() => {
    navUpdateFrame = 0;
    updateActiveNav();
  });
}

function syncStatusFilters(status) {
  state.statusFilter = status;
  elements.statusFilter.value = status;

  for (const filterButton of elements.quickFilters) {
    filterButton.classList.toggle("is-active", filterButton.dataset.statusFilter === status);
  }

  renderDocuments();
}

function showApp() {
  elements.loginView.hidden = true;
  elements.appFrame.hidden = false;
}

function showLogin() {
  elements.loginView.hidden = false;
  elements.appFrame.hidden = true;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function formatMoney(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB"
  }).format(Number(value));
}

function getStatusLabel(status) {
  const labels = {
    DRAFT: "Draft",
    PENDING: "Pending",
    APPROVED: "Approved",
    REJECTED: "Rejected",
    CANCELED: "Canceled"
  };

  return labels[status] || status;
}

function isCurrentApprover(documentItem) {
  const currentStep = documentItem.approvalSteps.find((step) => step.status === "WAITING");
  return Boolean(currentStep && currentStep.approverId === state.currentUser?.id);
}

function getFilteredDocuments() {
  const term = state.searchTerm.trim().toLowerCase();

  return state.documents.filter((documentItem) => {
    const matchesStatus = state.statusFilter === "ALL" || documentItem.status === state.statusFilter;
    const matchesSearch = !term
      || documentItem.title.toLowerCase().includes(term)
      || documentItem.content.toLowerCase().includes(term)
      || documentItem.requester.fullName.toLowerCase().includes(term);

    return matchesStatus && matchesSearch;
  });
}

function renderMetrics() {
  elements.metricTotal.textContent = String(state.documents.length);
  elements.metricPending.textContent = String(state.documents.filter((doc) => doc.status === "PENDING").length);
  elements.metricApproved.textContent = String(state.documents.filter((doc) => doc.status === "APPROVED").length);
  elements.metricRejected.textContent = String(state.documents.filter((doc) => doc.status === "REJECTED").length);
}

function renderDepartments() {
  elements.departmentInput.replaceChildren();

  for (const department of state.departments) {
    const option = document.createElement("option");
    option.value = department.id;
    option.textContent = `${department.name} (${department.code})`;
    elements.departmentInput.append(option);
  }

  if (state.currentUser?.departmentId) {
    elements.departmentInput.value = state.currentUser.departmentId;
  }
}

function renderWorkflowTemplates() {
  elements.workflowTemplateInput.replaceChildren(new Option("เลือกอัตโนมัติ/กำหนดผู้อนุมัติเอง", ""));

  for (const template of state.workflowTemplates) {
    const option = document.createElement("option");
    option.value = template.id;
    option.textContent = `${template.name} · ${template.documentType}`;
    elements.workflowTemplateInput.append(option);
  }
}

function renderApprovers() {
  elements.approverOptions.replaceChildren();

  for (const approver of state.approvers) {
    const row = document.createElement("label");
    const input = document.createElement("input");
    const labelText = document.createElement("span");
    const meta = document.createElement("small");

    row.className = "check-row";
    input.type = "checkbox";
    input.name = "approverIds";
    input.value = approver.id;
    labelText.textContent = approver.fullName;
    meta.textContent = `${approver.role} · ${approver.email}`;
    labelText.append(meta);
    row.append(input, labelText);
    elements.approverOptions.append(row);
  }
}

function renderAdminPanel() {
  const isAdmin = state.currentUser?.role === "ADMIN";
  elements.adminPanel.hidden = !isAdmin;

  if (!isAdmin) {
    return;
  }

  elements.adminUsers.replaceChildren(...state.users.map((user) => {
    const item = document.createElement("article");
    item.className = "admin-item";
    item.innerHTML = `<strong>${escapeHtml(user.fullName)}</strong><span>${escapeHtml(user.email)} · ${user.role} · ${user.isActive ? "Active" : "Inactive"}</span>`;
    return item;
  }));

  elements.adminWorkflows.replaceChildren(...state.workflowTemplates.map((template) => {
    const item = document.createElement("article");
    item.className = "admin-item";
    item.innerHTML = `<strong>${escapeHtml(template.name)}</strong><span>${template.documentType} · ${template.department?.name || "All departments"} · ${template.steps.length} step(s)</span>`;
    return item;
  }));

  elements.adminAudit.replaceChildren(...state.auditLogs.map((audit) => {
    const item = document.createElement("article");
    item.className = "admin-item";
    item.innerHTML = `<strong>${escapeHtml(audit.action)}</strong><span>${formatDate(audit.createdAt)} · ${escapeHtml(audit.actor.fullName)} · ${escapeHtml(audit.document.title)}</span>`;
    return item;
  }));
}

function renderDocuments() {
  const documents = getFilteredDocuments();
  elements.documentList.replaceChildren();

  if (documents.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.innerHTML = `
      <strong>ยังไม่มีรายการที่ตรงกับมุมมองนี้</strong>
      <span>ลองเปลี่ยนสถานะ คำค้นหา หรือสร้าง Draft ใหม่จากแผงด้านซ้าย</span>
    `;
    elements.documentList.append(emptyState);
    renderMetrics();
    return;
  }

  for (const documentItem of documents) {
    const card = document.createElement("article");
    card.className = "document-card";

    const main = document.createElement("div");
    main.className = "document-main";
    main.innerHTML = `
      <h3>${escapeHtml(documentItem.title)}</h3>
      <p>${escapeHtml(documentItem.type)} · ${formatMoney(documentItem.amount)} · ${escapeHtml(documentItem.content).slice(0, 90)}</p>
    `;

    const status = document.createElement("span");
    status.className = "badge";
    status.dataset.status = documentItem.status;
    status.textContent = getStatusLabel(documentItem.status);

    const requester = document.createElement("div");
    requester.className = "document-meta";
    requester.textContent = documentItem.requester.fullName;

    const updatedAt = document.createElement("div");
    updatedAt.className = "document-meta";
    updatedAt.textContent = formatDate(documentItem.updatedAt);

    const actions = document.createElement("div");
    actions.className = "document-actions";
    actions.append(createActionButton("รายละเอียด", "ghost-button", () => openDetail(documentItem.id)));

    if (documentItem.status === "DRAFT" && (documentItem.requesterId === state.currentUser?.id || state.currentUser?.role === "ADMIN")) {
      actions.append(createActionButton("แก้ไข", "ghost-button", () => editDraft(documentItem)));
      actions.append(createActionButton("ส่งอนุมัติ", "primary-button", () => submitDocument(documentItem.id)));
      actions.append(createActionButton("ยกเลิก", "danger-button", () => cancelDocument(documentItem.id)));
    }

    if (documentItem.status === "PENDING" && (state.currentUser?.role === "ADMIN" || isCurrentApprover(documentItem))) {
      actions.append(createActionButton("อนุมัติ", "primary-button", () => reviewDocument(documentItem.id, "APPROVE")));
      actions.append(createActionButton("ปฏิเสธ", "danger-button", () => reviewDocument(documentItem.id, "REJECT")));
    }

    card.append(main, status, requester, updatedAt, actions);
    elements.documentList.append(card);
  }

  renderMetrics();
}

function createActionButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function login(event) {
  event.preventDefault();
  setLoading(true, "Signing you in", "กำลังตรวจสอบบัญชีและโหลด workspace");

  try {
    const user = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: elements.loginEmail.value,
        password: elements.loginPassword.value
      })
    });

    state.currentUser = user;
    showApp();
    await loadDashboard();
  } catch (error) {
    alert(error.message);
  } finally {
    setLoading(false);
  }
}

async function logout() {
  setLoading(true, "Signing out", "กำลังปิด session อย่างปลอดภัย");
  await apiRequest("/api/auth/logout", { method: "POST" }).catch(() => null);
  state.currentUser = null;
  showLogin();
  setLoading(false);
}

async function loadDashboard() {
  setLoading(true, "Loading workspace", "กำลังโหลดเอกสาร สิทธิ์ และรายการอนุมัติ");
  setStatus("กำลังโหลดข้อมูล...");

  try {
    const baseRequests = [
      apiRequest("/api/me"),
      apiRequest("/api/users/approvers"),
      apiRequest("/api/departments"),
      apiRequest("/api/workflow-templates"),
      apiRequest("/api/documents")
    ];

    const [currentUser, approvers, departments, workflowTemplates, documents] = await Promise.all(baseRequests);
    state.currentUser = currentUser;
    state.approvers = approvers;
    state.departments = departments;
    state.workflowTemplates = workflowTemplates;
    state.documents = documents;

    if (currentUser.role === "ADMIN") {
      const [users, auditLogs] = await Promise.all([
        apiRequest("/api/users"),
        apiRequest("/api/audit-logs")
      ]);
      state.users = users;
      state.auditLogs = auditLogs;
    }

    elements.accountName.textContent = `${currentUser.fullName} · ${currentUser.role}`;
    elements.suiteUserAvatar.textContent = currentUser.fullName
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    elements.currentUser.textContent = `${currentUser.fullName} · ${currentUser.role}${currentUser.department ? ` · ${currentUser.department.name}` : ""}`;
    renderDepartments();
    renderWorkflowTemplates();
    renderApprovers();
    renderDocuments();
    renderAdminPanel();
    setStatus("System online");
  } catch (error) {
    if (error.message.includes("Authentication")) {
      showLogin();
      return;
    }

    setStatus(error.message, true);
  } finally {
    setLoading(false);
  }
}

function buildDocumentPayload() {
  const approverIds = [...document.querySelectorAll('input[name="approverIds"]:checked')].map((input) => input.value);

  return {
    title: elements.titleInput.value,
    content: elements.contentInput.value,
    type: elements.typeInput.value,
    amount: elements.amountInput.value ? Number(elements.amountInput.value) : undefined,
    vendor: elements.vendorInput.value || undefined,
    reason: elements.reasonInput.value || undefined,
    departmentId: elements.departmentInput.value || undefined,
    workflowTemplateId: elements.workflowTemplateInput.value || undefined,
    approverIds
  };
}

async function saveDocument(event) {
  event.preventDefault();
  setLoading(true, "Saving request", "กำลังบันทึก draft และตรวจสอบ workflow");

  const documentId = elements.editingDocumentId.value;
  const payload = buildDocumentPayload();

  try {
    const savedDocument = await apiRequest(documentId ? `/api/documents/${documentId}` : "/api/documents", {
      method: documentId ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });

    if (elements.attachmentInput.files.length > 0) {
      const formData = new FormData();
      formData.append("file", elements.attachmentInput.files[0]);
      await apiRequest(`/api/documents/${savedDocument.id}/attachments`, {
        method: "POST",
        body: formData
      });
    }

    resetDocumentForm();
    setStatus(documentId ? "แก้ไข Draft สำเร็จ" : "สร้าง Draft สำเร็จ");
    await loadDashboard();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setLoading(false);
  }
}

function editDraft(documentItem) {
  elements.editingDocumentId.value = documentItem.id;
  elements.titleInput.value = documentItem.title;
  elements.typeInput.value = documentItem.type;
  elements.departmentInput.value = documentItem.departmentId || "";
  elements.workflowTemplateInput.value = documentItem.workflowTemplateId || "";
  elements.amountInput.value = documentItem.amount || "";
  elements.vendorInput.value = documentItem.vendor || "";
  elements.reasonInput.value = documentItem.reason || "";
  elements.contentInput.value = documentItem.content;
  elements.saveDocumentButton.textContent = "บันทึก Draft";

  for (const input of document.querySelectorAll('input[name="approverIds"]')) {
    input.checked = documentItem.approvalSteps.some((step) => step.approverId === input.value);
  }

  document.querySelector("#request").scrollIntoView({ behavior: "auto", block: "start" });
}

function resetDocumentForm() {
  elements.documentForm.reset();
  elements.editingDocumentId.value = "";
  elements.saveDocumentButton.textContent = "สร้าง Draft";
  if (state.currentUser?.departmentId) {
    elements.departmentInput.value = state.currentUser.departmentId;
  }
}

async function submitDocument(documentId) {
  setLoading(true, "Submitting approval", "กำลังส่งคำขอเข้าสู่ลำดับอนุมัติ");
  try {
    await apiRequest(`/api/documents/${documentId}/submit`, { method: "POST" });
    setStatus("ส่งเอกสารเข้าอนุมัติแล้ว");
    await loadDashboard();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setLoading(false);
  }
}

async function cancelDocument(documentId) {
  if (!confirm("ต้องการยกเลิกเอกสารนี้ใช่ไหม")) {
    return;
  }

  try {
    await apiRequest(`/api/documents/${documentId}/cancel`, { method: "POST" });
    setStatus("ยกเลิกเอกสารเรียบร้อย");
    await loadDashboard();
  } catch (error) {
    setStatus(error.message, true);
  }
}

async function reviewDocument(documentId, action) {
  const comment = window.prompt(action === "APPROVE" ? "หมายเหตุการอนุมัติ" : "เหตุผลการปฏิเสธ") || "";
  setLoading(true, action === "APPROVE" ? "Approving request" : "Rejecting request", "กำลังบันทึกผลการพิจารณาและ audit trail");

  try {
    await apiRequest(`/api/documents/${documentId}/review`, {
      method: "PATCH",
      body: JSON.stringify({ action, comment })
    });

    setStatus(action === "APPROVE" ? "อนุมัติเรียบร้อย" : "ปฏิเสธเรียบร้อย");
    await loadDashboard();
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    setLoading(false);
  }
}

async function openDetail(documentId) {
  try {
    const documentDetail = await apiRequest(`/api/documents/${documentId}`);

    elements.detailStatus.textContent = getStatusLabel(documentDetail.status);
    elements.detailTitle.textContent = documentDetail.title;
    elements.detailContent.textContent = [
      documentDetail.content,
      documentDetail.reason ? `เหตุผล: ${documentDetail.reason}` : "",
      documentDetail.vendor ? `Vendor: ${documentDetail.vendor}` : "",
      `วงเงิน: ${formatMoney(documentDetail.amount)}`
    ].filter(Boolean).join("\n\n");
    elements.stepList.replaceChildren();
    elements.auditList.replaceChildren();

    for (const step of documentDetail.approvalSteps) {
      const item = document.createElement("li");
      item.textContent = `${step.stepOrder}. ${step.approver.fullName} · ${step.status}${step.comment ? ` · ${step.comment}` : ""}`;
      elements.stepList.append(item);
    }

    for (const audit of documentDetail.auditLogs) {
      const item = document.createElement("li");
      item.textContent = `${formatDate(audit.createdAt)} · ${audit.actor.fullName} · ${audit.action} · ${audit.fromStatus || "-"} -> ${audit.toStatus || "-"}`;
      elements.auditList.append(item);
    }

    elements.dialog.showModal();
  } catch (error) {
    setStatus(error.message, true);
  }
}

elements.loginForm.addEventListener("submit", login);
elements.logoutButton.addEventListener("click", logout);
elements.sidebar?.addEventListener("wheel", handleSidebarWheel, { passive: false });
elements.mainArea?.addEventListener("scroll", scheduleActiveNavUpdate, { passive: true });
window.addEventListener("hashchange", scheduleActiveNavUpdate);
elements.suiteLauncherButton.setAttribute("aria-expanded", "false");
elements.suiteLauncherButton.addEventListener("click", toggleAppLauncher);
elements.appLauncherPanel.addEventListener("click", (event) => {
  const launcherLink = event.target.closest("a");
  if (launcherLink) {
    closeAppLauncher();
    showSuiteToast(`เปิด ${launcherLink.textContent.trim()}`);
  }
});
elements.suiteSearchInput.addEventListener("input", (event) => {
  state.searchTerm = event.target.value;
  elements.searchInput.value = event.target.value;
  renderDocuments();
  showSuiteToast(event.target.value ? `ค้นหา "${event.target.value}"` : "ล้างคำค้นหาแล้ว");
});
elements.suiteSettingsButton.addEventListener("click", () => {
  const message = "Settings: พร้อมต่อยอดเป็น tenant, security policy และ approval rules";
  setStatus(message);
  showSuiteToast(message);
});
elements.suiteHelpButton.addEventListener("click", () => {
  const message = "Help: สร้าง Draft -> ส่งอนุมัติ -> พิจารณา -> ตรวจ Audit Log";
  setStatus(message);
  showSuiteToast(message);
});
document.addEventListener("click", (event) => {
  if (!elements.appLauncherPanel.hidden && !elements.appLauncherPanel.contains(event.target) && !elements.suiteLauncherButton.contains(event.target)) {
    closeAppLauncher();
  }
});
elements.searchInput.addEventListener("input", (event) => {
  state.searchTerm = event.target.value;
  elements.suiteSearchInput.value = event.target.value;
  renderDocuments();
});
elements.statusFilter.addEventListener("change", (event) => {
  syncStatusFilters(event.target.value);
});
for (const filterButton of elements.quickFilters) {
  filterButton.addEventListener("click", () => {
    syncStatusFilters(filterButton.dataset.statusFilter);
    showSuiteToast(`กรองรายการ: ${filterButton.textContent.trim()}`);
  });
}
elements.documentForm.addEventListener("submit", saveDocument);
elements.resetFormButton.addEventListener("click", resetDocumentForm);
elements.refreshButton.addEventListener("click", loadDashboard);
elements.commandRefreshButton?.addEventListener("click", loadDashboard);
elements.closeDialog.addEventListener("click", () => elements.dialog.close());

if ("serviceWorker" in navigator && (window.isSecureContext || window.location.hostname === "localhost")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/service-worker.js").catch(() => {
      setStatus("Service worker registration skipped", true);
    });
  });
}

updateActiveNav();
void loadDashboard();
