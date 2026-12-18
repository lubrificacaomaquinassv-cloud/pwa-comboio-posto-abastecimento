const STORAGE_KEY = "comboio-fuel-records";
const RECEIPTS_STORAGE_KEY = "comboio-fuel-receipts";
const PENDING_SYNC_STORAGE_KEY = "comboio-pending-sync-events";
const ORDER_SEQ_KEY = "comboio-order-seq";
const POST_FUEL_OPTIONS = [
  "Gasolina Comum",
  "Etanol Comum",
  "Diesel S-10",
  "Diesel S-500 Aditivado",
  "Diesel S-500 Comum",
];
const RECEIPT_FUEL_OPTIONS = [...POST_FUEL_OPTIONS];
const TRANSFER_FUEL_DB = "DIESEL S-500 ADITIVADO";
const POSTO_MODE_ABAST = "abastecimento";
const POSTO_MODE_TRANSF = "transferencia";
const API_BASE_URL = (window.APP_API_BASE_URL || "").replace(/\/$/, "");
const SUPABASE_URL = (window.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

/** URL POST de sync: Node usa /lancamentos; Google Apps Script usa so o URL /exec. */
function syncPostUrl() {
  if (!API_BASE_URL) return "";
  if (API_BASE_URL.indexOf("script.google.com") !== -1) return API_BASE_URL;
  return `${API_BASE_URL}/lancamentos`;
}

const form = document.getElementById("fuel-form");
const receiptForm = document.getElementById("receipt-form");
const workspacePosto = document.getElementById("workspace-posto");
const workspaceComboio = document.getElementById("workspace-comboio");
const trailingConfig = document.getElementById("trailing-config");
const trailingInforme = document.getElementById("trailing-informe");
const gateScreen = document.getElementById("gate-screen");
const appScreen = document.getElementById("app-screen");
const gatePostoButton = document.getElementById("gate-posto");
const gateComboioButton = document.getElementById("gate-comboio");
const changeAreaButton = document.getElementById("change-area");
const areaLabel = document.getElementById("area-label");
const appWorkflowHeading = document.getElementById("app-workflow-heading");
const appWorkflowSub = document.getElementById("app-workflow-sub");
const DOCUMENT_TITLE_DEFAULT = "CONTROLE DE ABASTECIMENTO DE FROTA";
const fuelDateTimeInput = document.getElementById("fuelDateTime");
const receiptDateTimeInput = document.getElementById("receiptDateTime");
const recentPostoList = document.getElementById("recent-posto-list");
const recentComboioList = document.getElementById("recent-comboio-list");
const nextOrderPreview = document.getElementById("next-order-preview");
const connectionStatus = document.getElementById("connection-status");
const dbSyncStatus = document.getElementById("db-sync-status");
const fuelTypeSelect = document.getElementById("fuelType");
const receiptFuelTypeSelect = document.getElementById("receiptFuelType");
const fuelSettingsForm = document.getElementById("fuel-settings-form");
const newFuelOptionInput = document.getElementById("new-fuel-option");
const fuelOptionsList = document.getElementById("fuel-options-list");
const lubeObservationWrap = document.getElementById("lube-observation-wrap");
const lubeObservationInput = document.getElementById("lubeObservation");
const postoModeAbastBtn = document.getElementById("posto-mode-abast");
const postoModeTransfBtn = document.getElementById("posto-mode-transf");
const postoModeHint = document.getElementById("posto-mode-hint");
const postoAbastFrota = document.getElementById("posto-abast-frota");
const postoAbastCampo = document.getElementById("posto-abast-campo");
const postoTransferFields = document.getElementById("posto-transfer-fields");
const vehicleInput = document.getElementById("vehicle");
const fuelSubmitBtn = document.getElementById("fuel-submit-btn");
const transferRemInput = document.getElementById("transferRem");
const transferOperatorInput = document.getElementById("transferOperator");
const transferAposAbastInput = document.getElementById("transferAposAbast");
const transferObsInput = document.getElementById("transferObs");
const frotaSuggestionsList = document.getElementById("frota-suggestions");
const FROTA_DATALIST_STATIC = ["GALAO", "DRONE", "TRANSFERENCIA"];

let postoLaunchMode = POSTO_MODE_ABAST;

function attachTrailingBlocks(mode) {
  if (mode === "posto") {
    workspacePosto.appendChild(trailingConfig);
    workspacePosto.appendChild(trailingInforme);
  } else {
    workspacePosto.appendChild(trailingConfig);
    workspaceComboio.appendChild(trailingInforme);
  }
}

function showGate() {
  document.title = DOCUMENT_TITLE_DEFAULT;
  gateScreen.classList.remove("hidden");
  appScreen.classList.add("hidden");
  window.scrollTo(0, 0);
}

function enterWorkspace(mode) {
  gateScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");
  const isPosto = mode === "posto";
  workspacePosto.classList.toggle("hidden", !isPosto);
  workspaceComboio.classList.toggle("hidden", isPosto);
  attachTrailingBlocks(mode);
  if (!isPosto) {
    updateOrderPreview();
  }
  areaLabel.textContent = isPosto
    ? "Fluxo do posto (escolhido no inicio). Nada do comboio nesta tela."
    : "Fluxo do comboio (escolhido no inicio). Nada do posto nesta tela.";
  if (appWorkflowHeading && appWorkflowSub) {
    appWorkflowHeading.textContent = isPosto ? "Posto de abastecimento" : "Comboio";
    appWorkflowSub.textContent = isPosto
      ? "Voce escolheu posto no inicio. Abaixo so entra lancamento do posto fixo."
      : "Voce escolheu comboio no inicio. Abaixo so entra recebimento e servico no campo.";
  }
  document.title = isPosto ? "Posto | Abastecimento frota" : "Comboio | Abastecimento frota";
  fillFuelSelects();
  renderFuelOptionsSettings();
  if (isPosto) {
    setPostoMode(postoLaunchMode);
    refreshFrotaSuggestions();
  }
  window.scrollTo(0, 0);
}

async function refreshFrotaSuggestions() {
  if (!frotaSuggestionsList) return;
  const seen = new Set(FROTA_DATALIST_STATIC.map((s) => s.toUpperCase()));
  const options = [...FROTA_DATALIST_STATIC];
  if (supabaseConfigured() && navigator.onLine) {
    try {
      const rows = await supabaseGet(
        "dim_frota?select=id_frota&ativo=eq.true&order=id_frota.asc&limit=500"
      );
      rows.forEach((r) => {
        const id = String(r.id_frota || "").trim();
        if (!id || seen.has(id.toUpperCase())) return;
        seen.add(id.toUpperCase());
        options.push(id);
      });
    } catch (err) {
      console.warn("Nao foi possivel carregar dim_frota:", err);
    }
  }
  frotaSuggestionsList.innerHTML = options
    .map((v) => `<option value="${escapeHtml(v)}"></option>`)
    .join("");
}

function supabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}

function setPostoMode(mode) {
  postoLaunchMode = mode === POSTO_MODE_TRANSF ? POSTO_MODE_TRANSF : POSTO_MODE_ABAST;
  const isTransf = postoLaunchMode === POSTO_MODE_TRANSF;
  postoModeAbastBtn?.classList.toggle("active", !isTransf);
  postoModeTransfBtn?.classList.toggle("active", isTransf);
  postoAbastFrota?.classList.toggle("hidden", isTransf);
  postoAbastCampo?.classList.toggle("hidden", isTransf);
  postoTransferFields?.classList.toggle("hidden", !isTransf);
  if (postoModeHint) {
    postoModeHint.textContent = isTransf
      ? "Transferência de Diesel S-500 do tanque do posto para o comboio (não é abastecimento de frota)."
      : "Abastecimento de frota no posto. Para carregar o comboio, use Transferência → Comboio.";
  }
  if (fuelSubmitBtn) {
    fuelSubmitBtn.textContent = isTransf ? "Registrar transferência" : "Salvar abastecimento";
  }
  if (vehicleInput) {
    vehicleInput.required = !isTransf;
    if (isTransf) {
      vehicleInput.value = "TRANSFERENCIA";
    } else if (vehicleInput.value.toUpperCase() === "TRANSFERENCIA") {
      vehicleInput.value = "";
    }
  }
  if (fuelTypeSelect) {
    fuelTypeSelect.required = !isTransf;
  }
  const hr = document.getElementById("hourmeterOdometer");
  const wf = document.getElementById("workFront");
  const wt = document.getElementById("workType");
  const op = document.getElementById("operatorDriver");
  if (hr) hr.required = !isTransf;
  if (wf) wf.required = !isTransf;
  if (wt) wt.required = !isTransf;
  if (op) op.required = !isTransf;
  if (transferOperatorInput) {
    transferOperatorInput.required = isTransf;
  }
}

function localDayBoundsFromDateTimeLocal(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return {
      start: new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString(),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString(),
    };
  }
  return {
    start: new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString(),
    end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).toISOString(),
  };
}

async function supabaseGet(pathQuery) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathQuery}`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

async function resolveTransferCreatedAt(dateTimeLocal, aposAbast) {
  const fallback = toIsoFromDateTimeLocal(dateTimeLocal);
  if (!supabaseConfigured() || !navigator.onLine) {
    return fallback;
  }
  const { start, end } = localDayBoundsFromDateTimeLocal(dateTimeLocal);
  const enc = encodeURIComponent;
  try {
    if (aposAbast) {
      const rows = await supabaseGet(
        `comboio_v2?select=created_at&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&order=created_at.desc&limit=1`
      );
      if (rows[0]?.created_at) {
        return new Date(new Date(rows[0].created_at).getTime() + 60000).toISOString();
      }
      return fallback;
    }
    const rows = await supabaseGet(
      `comboio_v2?select=created_at&created_at=gte.${enc(start)}&created_at=lt.${enc(end)}&order=created_at.asc&limit=1`
    );
    if (rows[0]?.created_at) {
      return new Date(new Date(rows[0].created_at).getTime() - 60000).toISOString();
    }
  } catch (err) {
    console.warn("Nao foi possivel ordenar transferencia vs comboio:", err);
  }
  return fallback;
}

async function transferAlreadyRecorded(payload) {
  const data = String(payload.data || String(payload.dateTimeLocal || payload.createdAt || "").slice(0, 10));
  const liters = Number(payload.liters);
  if (!data || !Number.isFinite(liters) || liters <= 0) return false;
  const enc = encodeURIComponent;
  try {
    const rows = await supabaseGet(
      `combustivel_transferencia?select=observacao&data=eq.${enc(data)}&origem=eq.POSTO&destino=eq.COMBOIO&quantidade_l=eq.${enc(String(liters))}&limit=20`
    );
    const marker = payload.id ? `app:${payload.id}` : "";
    return rows.some((row) => {
      const obs = String(row.observacao || "");
      if (marker && obs.includes(marker)) return true;
      return false;
    });
  } catch (err) {
    console.warn("Nao foi possivel checar transferencia duplicada:", err);
    return false;
  }
}

async function syncTransferenciaSupabase(payload) {
  if (!supabaseConfigured()) {
    throw new Error("Supabase nao configurado");
  }
  if (await transferAlreadyRecorded(payload)) {
    return;
  }
  const createdAt = await resolveTransferCreatedAt(
    payload.dateTimeLocal || payload.createdAt,
    Boolean(payload.aposAbastecimentosHoje)
  );
  const obsParts = [];
  if (payload.operator) {
    obsParts.push(`Responsavel: ${payload.operator}`);
  }
  if (payload.observacao) {
    obsParts.push(payload.observacao);
  }
  if (payload.aposAbastecimentosHoje) {
    obsParts.push("Carga apos abastecimentos comboio no dia (PWA posto)");
  }
  if (payload.id) {
    obsParts.push(`app:${payload.id}`);
  }
  const row = {
    data: String(payload.data || createdAt.slice(0, 10)),
    combustivel: TRANSFER_FUEL_DB,
    origem: "POSTO",
    destino: "COMBOIO",
    quantidade_l: Number(payload.liters),
    saldo_remanescente_l:
      payload.remanescenteL != null && payload.remanescenteL !== ""
        ? Number(payload.remanescenteL)
        : null,
    observacao: obsParts.length ? obsParts.join(" | ") : null,
    created_at: createdAt,
  };
  const response = await fetch(`${SUPABASE_URL}/rest/v1/combustivel_transferencia`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
}

function buildPostoAbastRow(payload) {
  const createdAt = toIsoFromDateTimeLocal(
    payload.dateTimeLocal || payload.createdAt || payload.fuelDateTime
  );
  const vehicle = String(payload.vehicle || "").trim();
  const fuelType = String(payload.fuelType || "").trim();
  const liters = Number(payload.liters);
  return {
    id: payload.id,
    vehicle,
    fuel_type: fuelType,
    liters,
    operator: String(payload.operatorDriver || payload.operator || "").trim() || null,
    hourmeter: String(payload.hourmeterOdometer || payload.hourmeter || "").trim() || null,
    work_front: String(payload.workFront || "").trim() || null,
    work_type: String(payload.workType || "").trim() || null,
    frente_trabalho: String(payload.workFront || "").trim() || null,
    created_at: createdAt,
    origem: "POSTO",
  };
}

async function syncAbastecimentoPostoSupabase(payload) {
  if (!supabaseConfigured()) {
    throw new Error("Supabase nao configurado");
  }
  const row = buildPostoAbastRow(payload);
  if (!row.vehicle || !row.fuel_type || Number.isNaN(row.liters) || row.liters <= 0) {
    throw new Error("Payload de abastecimento incompleto");
  }
  // View public.posto ja define origem no trigger; evita conflito de coluna.
  delete row.origem;
  const response = await fetch(`${SUPABASE_URL}/rest/v1/posto`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify(row),
  });
  if (response.ok || response.status === 201) {
    return;
  }
  const body = await response.text();
  if (response.status === 409 && /duplicate|unique/i.test(body)) {
    return;
  }
  throw new Error(body || `HTTP ${response.status}`);
}

function getNowLocalDateTimeInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

function toIsoFromDateTimeLocal(value) {
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return new Date().toISOString();
  return date.toISOString();
}

function setDefaultDateTimes() {
  if (!fuelDateTimeInput.value) {
    fuelDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
  if (!receiptDateTimeInput.value) {
    receiptDateTimeInput.value = getNowLocalDateTimeInputValue();
  }
}

function peekNextOrderNumber() {
  const n = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0") + 1;
  return `COM-${String(n).padStart(5, "0")}`;
}

function assignNextOrderNumber() {
  const n = Number(localStorage.getItem(ORDER_SEQ_KEY) || "0") + 1;
  localStorage.setItem(ORDER_SEQ_KEY, String(n));
  return `COM-${String(n).padStart(5, "0")}`;
}

function updateOrderPreview() {
  nextOrderPreview.textContent = `Proxima ordem ao salvar: ${peekNextOrderNumber()}`;
}

function toggleLubeObservationField() {
  const actions = [...receiptForm.querySelectorAll('input[name="lubeActions"]:checked')].map(
    (node) => node.value
  );
  const requiresObservation =
    actions.includes("corretiva") || actions.includes("completar_nivel");
  lubeObservationWrap.classList.toggle("hidden", !requiresObservation);
  lubeObservationInput.required = requiresObservation;
  if (!requiresObservation) lubeObservationInput.value = "";
}

function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function getRecords() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveRecords(records) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function getReceipts() {
  const raw = localStorage.getItem(RECEIPTS_STORAGE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function saveReceipts(receipts) {
  localStorage.setItem(RECEIPTS_STORAGE_KEY, JSON.stringify(receipts));
}

function getPendingSyncEvents() {
  const raw = localStorage.getItem(PENDING_SYNC_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingSyncEvents(events) {
  localStorage.setItem(PENDING_SYNC_STORAGE_KEY, JSON.stringify(events));
}

function canSyncEventType(type) {
  if (type === "transferencia" || type === "abastecimento") {
    return supabaseConfigured();
  }
  return Boolean(API_BASE_URL);
}

function updateDbSyncStatus(customText) {
  const queue = getPendingSyncEvents();
  const pending = queue.length;
  const canPostoSb = supabaseConfigured();
  const canComboioApi = Boolean(API_BASE_URL);
  if (!canPostoSb && !canComboioApi) {
    dbSyncStatus.textContent =
      "Banco: configure Supabase em config.js (posto) ou APP_API_BASE_URL (comboio).";
    dbSyncStatus.className = "connection-status offline";
    return;
  }
  if (
    pending > 0 &&
    queue.every((ev) => !canSyncEventType(ev.type)) &&
    queue.some((ev) => ev.type === "recebimento")
  ) {
    dbSyncStatus.textContent = `${pending} lancamento(s) de comboio aguardam APP_API_BASE_URL.`;
    dbSyncStatus.className = "connection-status offline";
    return;
  }
  if (pending === 0) {
    dbSyncStatus.textContent = customText || "Sincronizacao com banco em dia.";
    dbSyncStatus.className = "connection-status online";
    return;
  }
  dbSyncStatus.textContent = `${pending} lancamento(s) aguardando envio ao banco.`;
  dbSyncStatus.className = "connection-status offline";
}

async function postLegacySync(event) {
  const url = syncPostUrl() + "?payload=" + encodeURIComponent(JSON.stringify(event));
  const response = await fetch(url);
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    return false;
  }
  if (!data || data.ok === false) {
    console.error("Sync recusado:", data && data.error);
    return false;
  }
  return true;
}

/**
 * Envia a fila pendente. Critico: um item com erro NAO pode travar os demais
 * (ex.: transferencia falha e bloqueia todos os abastecimentos atras).
 */
async function processPendingSyncEvents() {
  if (!navigator.onLine) {
    updateDbSyncStatus();
    return;
  }
  const queue = getPendingSyncEvents();
  if (!queue.length) {
    updateDbSyncStatus();
    return;
  }
  const remaining = [];
  let lastError = "";

  for (const event of queue) {
    try {
      if (event.type === "transferencia") {
        if (!supabaseConfigured()) {
          remaining.push(event);
          continue;
        }
        await syncTransferenciaSupabase(event.payload);
      } else if (event.type === "abastecimento") {
        if (supabaseConfigured()) {
          await syncAbastecimentoPostoSupabase(event.payload);
        } else if (!API_BASE_URL) {
          remaining.push(event);
          continue;
        } else {
          const delivered = await postLegacySync(event);
          if (!delivered) {
            remaining.push(event);
            lastError = "Envio legado falhou";
            continue;
          }
        }
      } else if (!API_BASE_URL) {
        remaining.push(event);
        continue;
      } else {
        const delivered = await postLegacySync(event);
        if (!delivered) {
          remaining.push(event);
          lastError = "Envio legado falhou";
          continue;
        }
      }
    } catch (err) {
      console.error("Sync falhou:", event.type, err);
      lastError = err && err.message ? String(err.message) : String(err);
      remaining.push(event);
      continue;
    }
  }

  savePendingSyncEvents(remaining);
  if (lastError && remaining.length) {
    updateDbSyncStatus(`Envio ao banco falhou: ${lastError.slice(0, 120)}`);
  } else {
    updateDbSyncStatus();
  }
}

function enqueueSyncEvent(type, payload) {
  const queue = getPendingSyncEvents();
  const ev = {
    id: makeId(),
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
  const shSecret = typeof window !== "undefined" && window.SHEETS_SYNC_SECRET;
  if (shSecret && String(shSecret).trim()) {
    ev.secret = String(shSecret).trim();
  }
  queue.push(ev);
  savePendingSyncEvents(queue);
  updateDbSyncStatus();
  processPendingSyncEvents();
}

function getUniqueFuelOptions() {
  const records = getRecords();
  const receipts = getReceipts();
  const dynamicOptions = records.map((record) => record.fuelType);
  const dynamicReceiptOptions = receipts.map((receipt) => receipt.fuelType);
  return [
    ...new Set([
      ...POST_FUEL_OPTIONS,
      ...RECEIPT_FUEL_OPTIONS,
      ...dynamicOptions,
      ...dynamicReceiptOptions,
    ]),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function renderFuelOptionsSettings() {
  const options = getUniqueFuelOptions();
  fuelOptionsList.innerHTML = "";

  if (!options.length) {
    fuelOptionsList.innerHTML =
      "<li class='fuel-option-item'><span>Nenhum combustivel cadastrado.</span></li>";
    return;
  }

  options.forEach((fuel) => {
    const item = document.createElement("li");
    item.className = "fuel-option-item";
    item.innerHTML = `
      <span>${fuel}</span>
      <span>Regra fixa</span>
    `;

    fuelOptionsList.appendChild(item);
  });
}

function fillFuelSelects() {
  if (!fuelTypeSelect || !receiptFuelTypeSelect) {
    console.warn("fillFuelSelects: select de combustivel nao encontrado no DOM.");
    return;
  }
  const selectedFuelType = fuelTypeSelect.value;
  const selectedReceiptFuelType = receiptFuelTypeSelect.value;

  fuelTypeSelect.innerHTML = "<option value=''>Selecione</option>";
  POST_FUEL_OPTIONS.forEach((fuelType) => {
    const option = document.createElement("option");
    option.value = fuelType;
    option.textContent = fuelType;
    fuelTypeSelect.appendChild(option);
  });

  receiptFuelTypeSelect.innerHTML = "<option value=''>Selecione</option>";
  RECEIPT_FUEL_OPTIONS.forEach((fuelType) => {
    const option = document.createElement("option");
    option.value = fuelType;
    option.textContent = fuelType;
    receiptFuelTypeSelect.appendChild(option);
  });

  if (selectedFuelType && POST_FUEL_OPTIONS.includes(selectedFuelType)) {
    fuelTypeSelect.value = selectedFuelType;
  }
  if (selectedReceiptFuelType && RECEIPT_FUEL_OPTIONS.includes(selectedReceiptFuelType)) {
    receiptFuelTypeSelect.value = selectedReceiptFuelType;
  }
}

function renderRecentPosto() {
  const postoRecords = getRecords().filter((r) => r.source === "posto" || !r.source);
  recentPostoList.innerHTML = "";
  const last5 = postoRecords.slice(-5).reverse();
  if (!last5.length) {
    recentPostoList.innerHTML =
      "<li class='recent-item recent-empty'><span class='recent-cell'>Nenhum abastecimento ainda.</span></li>";
    return;
  }
  last5.forEach((record) => {
    const li = document.createElement("li");
    li.className = "recent-item";
    li.setAttribute("role", "row");
    const isTr = record.kind === POSTO_MODE_TRANSF;
    const frota = isTr ? "TRANSFERENCIA" : String(record.vehicle || "-");
    const comb = isTr ? "→ Comboio S-500" : String(record.fuelType || "-");
    li.innerHTML = `
      <span class="recent-cell">${escapeHtml(frota)}</span>
      <span class="recent-cell">${escapeHtml(comb)}</span>
      <span class="recent-cell">${escapeHtml(String(record.liters || "0"))} L</span>
    `;
    recentPostoList.appendChild(li);
  });
}

function renderRecentComboio() {
  const receipts = getReceipts();
  recentComboioList.innerHTML = "";
  const last5 = receipts.slice(-5).reverse();
  if (!last5.length) {
    recentComboioList.innerHTML =
      "<li class='recent-item recent-item-4 recent-empty'><span class='recent-cell'>Nenhum servico ainda.</span></li>";
    return;
  }
  last5.forEach((receipt) => {
    const li = document.createElement("li");
    li.className = "recent-item recent-item-4";
    li.setAttribute("role", "row");
    const ord = escapeHtml(String(receipt.orderNumber || "-"));
    const veh = escapeHtml(String(receipt.vehicle || "-"));
    const fuel = escapeHtml(String(receipt.fuelType || "-"));
    const qty = escapeHtml(String(receipt.liters || "0"));
    li.innerHTML = `
      <span class="recent-cell">${ord}</span>
      <span class="recent-cell">${veh}</span>
      <span class="recent-cell">${fuel}</span>
      <span class="recent-cell">${qty} L</span>
    `;
    recentComboioList.appendChild(li);
  });
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function renderAll() {
  renderRecentPosto();
  renderRecentComboio();
}

function updateConnectionStatus() {
  if (navigator.onLine) {
    connectionStatus.textContent = "Online";
    connectionStatus.className = "connection-status online";
  } else {
    connectionStatus.textContent = "Offline - os dados continuam salvos localmente";
    connectionStatus.className = "connection-status offline";
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(form);
  const dateTimeLocal = String(formData.get("fuelDateTime") || "");
  const liters = Number(formData.get("liters"));
  if (Number.isNaN(liters) || liters <= 0) return;

  if (postoLaunchMode === POSTO_MODE_TRANSF) {
    const operator = String(formData.get("transferOperator") || "").trim();
    if (!operator) return;
    const remRaw = String(formData.get("transferRem") || "").trim();
    const remanescenteL = remRaw === "" ? null : Number(remRaw);
    if (remanescenteL != null && (Number.isNaN(remanescenteL) || remanescenteL < 0)) return;
    const record = {
      id: makeId(),
      kind: POSTO_MODE_TRANSF,
      vehicle: "TRANSFERENCIA",
      fuelType: TRANSFER_FUEL_DB,
      liters: liters.toFixed(1),
      operator,
      remanescenteL,
      aposAbastecimentosHoje: Boolean(formData.get("transferAposAbast")),
      observacao: String(formData.get("transferObs") || "").trim(),
      dateTimeLocal,
      data: dateTimeLocal.slice(0, 10),
      source: "posto",
      createdAt: toIsoFromDateTimeLocal(dateTimeLocal),
    };
    const records = getRecords();
    records.push(record);
    saveRecords(records);
    enqueueSyncEvent("transferencia", record);
    form.reset();
    fuelDateTimeInput.value = getNowLocalDateTimeInputValue();
    setPostoMode(POSTO_MODE_TRANSF);
    renderAll();
    return;
  }

  const fuelType = String(formData.get("fuelType") || "").trim();
  if (!POST_FUEL_OPTIONS.includes(fuelType)) return;

  const record = {
    id: makeId(),
    kind: POSTO_MODE_ABAST,
    vehicle: formData.get("vehicle"),
    fuelType,
    liters: liters.toFixed(1),
    operatorDriver: String(formData.get("operatorDriver") || "").trim(),
    hourmeterOdometer: String(formData.get("hourmeterOdometer") || "").trim(),
    workFront: String(formData.get("workFront") || "").trim(),
    workType: String(formData.get("workType") || "").trim(),
    dateTimeLocal,
    source: "posto",
    createdAt: toIsoFromDateTimeLocal(dateTimeLocal),
  };

  const records = getRecords();
  records.push(record);
  saveRecords(records);
  enqueueSyncEvent("abastecimento", record);
  form.reset();
  fuelDateTimeInput.value = getNowLocalDateTimeInputValue();
  fillFuelSelects();
  renderFuelOptionsSettings();
  setPostoMode(POSTO_MODE_ABAST);
  renderAll();
});

receiptForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(receiptForm);
  const fuelType = String(formData.get("receiptFuelType") || "").trim();
  if (!RECEIPT_FUEL_OPTIONS.includes(fuelType)) return;
  const lubeActions = formData.getAll("lubeActions");
  const requiresObservation =
    lubeActions.includes("corretiva") || lubeActions.includes("completar_nivel");
  const lubeObservation = String(formData.get("lubeObservation") || "").trim();
  if (requiresObservation && !lubeObservation) return;

  const oilLine1 = String(formData.get("lubeOilType1") || "").trim();
  const oilLine2 = String(formData.get("lubeOilType2") || "").trim();
  const filterLine1 = String(formData.get("lubeFilterType1") || "").trim();
  const filterLine2 = String(formData.get("lubeFilterType2") || "").trim();

  const orderNumber = assignNextOrderNumber();
  const vehicle = String(formData.get("receiptVehicle") || "").trim();
  const operatorDriverComboio = String(formData.get("receiptOperatorDriver") || "").trim();

  const receipt = {
    id: makeId(),
    orderNumber,
    vehicle,
    operatorDriver: operatorDriverComboio,
    fuelType,
    liters: Number(formData.get("receiptLiters")).toFixed(1),
    location: String(formData.get("receiptLocation") || "").trim(),
    workType: String(formData.get("receiptWorkType") || "").trim(),
    lubrication: {
      actions: lubeActions,
      oilLine1,
      oilLine2,
      filterLine1,
      filterLine2,
      observation: lubeObservation,
    },
    source: "comboio",
    createdAt: toIsoFromDateTimeLocal(String(formData.get("receiptDateTime") || "")),
  };

  const receipts = getReceipts();
  receipts.push(receipt);
  saveReceipts(receipts);
  enqueueSyncEvent("recebimento", receipt);
  receiptForm.reset();
  receiptDateTimeInput.value = getNowLocalDateTimeInputValue();
  toggleLubeObservationField();
  updateOrderPreview();
  fillFuelSelects();
  renderFuelOptionsSettings();
  renderAll();
});

fuelSettingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  window.alert("Acao bloqueada: configuracoes so podem ser conciliadas pelo responsavel.");
  newFuelOptionInput.value = "";
});

gatePostoButton.addEventListener("click", () => enterWorkspace("posto"));
gateComboioButton.addEventListener("click", () => enterWorkspace("comboio"));
changeAreaButton.addEventListener("click", () => showGate());
postoModeAbastBtn?.addEventListener("click", () => setPostoMode(POSTO_MODE_ABAST));
postoModeTransfBtn?.addEventListener("click", () => setPostoMode(POSTO_MODE_TRANSF));
vehicleInput?.addEventListener("input", () => {
  if (String(vehicleInput.value || "").trim().toUpperCase() === "TRANSFERENCIA") {
    setPostoMode(POSTO_MODE_TRANSF);
  }
});
receiptForm.querySelectorAll('input[name="lubeActions"]').forEach((checkbox) => {
  checkbox.addEventListener("change", toggleLubeObservationField);
});
window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
window.addEventListener("online", processPendingSyncEvents);

const SW_URL = "./sw.js?v=25";

document.getElementById("btn-sync-now")?.addEventListener("click", async () => {
  updateDbSyncStatus("Reenviando pendentes...");
  await processPendingSyncEvents();
  const left = getPendingSyncEvents().length;
  if (left === 0) {
    updateDbSyncStatus("Sincronizacao com banco em dia.");
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const reg = await navigator.serviceWorker.register(SW_URL, {
        updateViaCache: "none",
      });
      reg.update();
      // Força troca de SW antigo (PWA zombie) quando houver worker esperando.
      if (reg.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        // Evita loop: só recarrega uma vez por sessão após update.
        if (sessionStorage.getItem("sw-refreshed-v25")) return;
        sessionStorage.setItem("sw-refreshed-v25", "1");
        location.reload();
      });
    } catch (error) {
      console.error("Falha ao registrar service worker:", error);
    }
  });
}

fillFuelSelects();
renderFuelOptionsSettings();
setPostoMode(POSTO_MODE_ABAST);
setDefaultDateTimes();
toggleLubeObservationField();
updateOrderPreview();
updateConnectionStatus();
updateDbSyncStatus();
processPendingSyncEvents();
renderAll();
