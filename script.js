/* =====================================================
   STEPA MANAGEMENT — SCRIPT BUG-FREE 2026 (QR CODE ASLI)
   Deployment ID: AKfycbx6T3EIg5wWCBdkvsYByYwAmyhHfn3zPBrjsQ73HFWGkwhrfwiUYt3Nno1unDKNRDX0PQ
   ===================================================== */

const API_URL =
    "https://script.google.com/macros/s/AKfycbx6T3EIg5wWCBdkvsYByYwAmyhHfn3zPBrjsQ73HFWGkwhrfwiUYt3Nno1unDKNRDX0PQ/exec";

let currentUser = null;
let html5QrCode = null;
let isScannerRunning = false;

let data = {
    anggota: [],
    kas: [],
    absensi: []
};

function getDailyToken() {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, "0");
    const mth = String(d.getMonth() + 1).padStart(2, "0");
    const yr = d.getFullYear();
    return `STEPA-${day}${mth}${yr}`;
}

function renderDailyQrCode() {
    const token = getDailyToken();
    const tokenText = $("dailyTokenText");
    const qrContainer = $("qrcodeCanvas");

    if (tokenText) tokenText.textContent = token;
    if (!qrContainer) return;

    qrContainer.innerHTML = "";

    if (typeof QRCode === "undefined") {
        qrContainer.innerHTML = `<small style="color:var(--red);">Library QR code belum termuat.</small>`;
        return;
    }

    new QRCode(qrContainer, {
        text: token,
        width: 176,
        height: 176,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.M
    });
}

function $(id) {
    return document.getElementById(id);
}

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatRupiah(value) {
    const nominal = Number(value) || 0;
    return "Rp" + nominal.toLocaleString("id-ID");
}

function showToast(message) {
    const toast = $("toast");
    if (!toast) {
        alert(message);
        return;
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(window.stepaToastTimer);
    window.stepaToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3200);
}

function openModal(id) {
    const modal = $(id);
    if (modal) modal.classList.add("show");
}

function closeModal(id) {
    if (id === "scanBarcodeModal") {
        stopScannerCamera();
    }
    const modal = $(id);
    if (modal) modal.classList.remove("show");
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || "");
            const parts = result.split(",");
            resolve({
                base64: parts.length > 1 ? parts[1] : result,
                mimeType: file.type || "image/jpeg",
                fileName: file.name || "bukti.jpg",
                dataUrl: result
            });
        };
        reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
        reader.readAsDataURL(file);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    setupEventListeners();
    setupUploadFeature();
    checkSession();
    renderDailyQrCode();
});

function callAPI(action, params = {}) {
    return new Promise((resolve, reject) => {
        const callbackName = "stepa_cb_" + Date.now() + "_" + Math.floor(Math.random() * 100000);
        const cleanParams = {};
        Object.entries(params).forEach(([k, v]) => {
            if (v !== undefined && v !== null) cleanParams[k] = String(v);
        });
        cleanParams.action = action;
        cleanParams.callback = callbackName;

        const queryParams = new URLSearchParams(cleanParams);
        const url = API_URL + "?" + queryParams.toString();

        if (url.length > 7500) {
            reject(new Error("Ukuran data terlalu besar. Gunakan foto berukuran lebih kecil (< 2 MB)."));
            return;
        }

        const script = document.createElement("script");
        script.src = url;

        let finished = false;
        const cleanup = () => {
            if (window[callbackName]) delete window[callbackName];
            if (script.parentNode) script.parentNode.removeChild(script);
        };

        const timeout = setTimeout(() => {
            if (finished) return;
            finished = true;
            cleanup();
            reject(new Error("Waktu koneksi habis. Periksa koneksi atau deployment Google Apps Script."));
        }, 20000);

        window[callbackName] = (response) => {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);
            cleanup();
            if (response && response.success) {
                resolve(response);
            } else {
                reject(new Error(response?.message || "Gagal memproses data."));
            }
        };

        script.onerror = () => {
            if (finished) return;
            finished = true;
            clearTimeout(timeout);
            cleanup();
            reject(new Error("Gagal terhubung ke Google Apps Script."));
        };

        document.body.appendChild(script);
    });
}

function checkSession() {
    const saved = localStorage.getItem("stepa_user");
    if (!saved) {
        showLoginPage();
        return;
    }
    try {
        currentUser = JSON.parse(saved);
        if (!currentUser || !currentUser.username || !currentUser.password) {
            throw new Error("Session tidak lengkap.");
        }
        showMainApp();
    } catch (error) {
        localStorage.removeItem("stepa_user");
        currentUser = null;
        showLoginPage();
    }
}

function showLoginPage() {
    const loginPage = $("loginPage");
    const appPage = $("appPage");
    if (loginPage) loginPage.style.display = "flex";
    if (appPage) {
        appPage.classList.add("hidden");
        appPage.style.display = "none";
    }
}

function showMainApp() {
    const loginPage = $("loginPage");
    const appPage = $("appPage");
    if (loginPage) loginPage.style.display = "none";
    if (appPage) {
        appPage.classList.remove("hidden");
        appPage.style.display = "";
    }

    updateUserInfo();
    setupUserRoleUI();
    showPage("dashboard");
    loadAllData();
}

function updateUserInfo() {
    if (!currentUser) return;
    const nama = currentUser.nama || currentUser.username || "Pengguna";
    const role = currentUser.role || "Anggota";

    const anggotaRole = String(role).trim().toLowerCase() === "anggota";
    document.body.classList.toggle("role-anggota", anggotaRole);
    document.body.classList.toggle("role-pengurus", !anggotaRole);

    if ($("userName")) $("userName").textContent = nama;
    if ($("userRole")) $("userRole").textContent = role;
    if ($("userAvatar")) $("userAvatar").textContent = nama.charAt(0).toUpperCase();
}

function isPengurus() {
    return String(currentUser?.role || "").trim().toLowerCase() === "pengurus";
}

function setupUserRoleUI() {
    const pengurus = isPengurus();
    document.querySelectorAll(".pengurus-only").forEach(el => {
        el.style.display = pengurus ? "" : "none";
    });
}

function showPage(pageName) {
    const pages = ["dashboard", "kas", "absensi", "anggota", "akun"];
    if (!pages.includes(pageName)) pageName = "dashboard";

    document.querySelectorAll(".page").forEach(p => p.classList.remove("active-page"));
    const targetPage = $(pageName + "Page");
    if (targetPage) targetPage.classList.add("active-page");

    document.querySelectorAll(".nav-item").forEach(item => {
        item.classList.toggle("active", item.dataset.page === pageName);
    });

    const titles = {
        dashboard: { title: "Dashboard", subtitle: "Ringkasan kegiatan STEPA" },
        kas: { title: "Kas & Keuangan", subtitle: "Kelola kas harian, bulanan, dan pembayaran QRIS" },
        absensi: { title: "Absensi & Barcode", subtitle: "Absensi scan kamera belakang dan foto bukti" },
        anggota: { title: "Calon Anggota", subtitle: "Data calon anggota STEPA" },
        akun: { title: "Manajemen Akun", subtitle: "Kelola pengguna dan akses sistem" }
    };

    const info = titles[pageName];
    if ($("pageTitle")) $("pageTitle").textContent = info.title;
    if ($("pageSubtitle")) $("pageSubtitle").textContent = info.subtitle;

    if (pageName === "dashboard") renderDashboard();
    if (pageName === "kas") renderKas();
    if (pageName === "absensi") {
        renderAbsensi();
        populateAbsensiNames();
    }
    if (pageName === "anggota") renderAnggota();
    if (pageName === "akun") {
        if (!isPengurus()) {
            showPage("dashboard");
            showToast("Akses khusus Pengurus.");
            return;
        }
        loadUsers();
    }
}

function setupEventListeners() {
    const loginForm = $("loginForm");
    if (loginForm) loginForm.addEventListener("submit", handleLogin);

    const showPassword = $("showPassword");
    if (showPassword) {
        showPassword.addEventListener("click", () => {
            const password = $("password");
            if (!password) return;
            password.type = password.type === "password" ? "text" : "password";
            showPassword.textContent = password.type === "password" ? "👁" : "🙈";
        });
    }

    const logoutBtn = $("logoutBtn");
    if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

    document.querySelectorAll(".nav-item").forEach(btn => {
        btn.addEventListener("click", () => showPage(btn.dataset.page));
    });

    document.querySelectorAll("[data-page-btn]").forEach(btn => {
        btn.addEventListener("click", () => showPage(btn.dataset.pageBtn));
    });

    const refreshBtn = $("refreshBtn");
    if (refreshBtn) {
        refreshBtn.addEventListener("click", async () => {
            await loadAllData();
            showToast("Data diperbarui.");
        });
    }

    const syncBtn = $("syncBtn");
    if (syncBtn) syncBtn.addEventListener("click", syncData);

    document.querySelectorAll(".close-modal").forEach(btn => {
        btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });

    document.querySelectorAll(".modal").forEach(modal => {
        modal.addEventListener("click", e => {
            if (e.target === modal) closeModal(modal.id);
        });
    });

    // Kas & QRIS
    const kasForm = $("kasForm");
    if (kasForm) kasForm.addEventListener("submit", handleAddKas);

    const addKasBtn = $("addKasBtn");
    if (addKasBtn) {
        addKasBtn.addEventListener("click", () => {
            if (!isPengurus()) {
                showToast("Hanya pengurus.");
                return;
            }
            openModal("kasModal");
        });
    }

    const payQrisBtn = $("payQrisBtn");
    if (payQrisBtn) {
        payQrisBtn.addEventListener("click", () => {
            if (currentUser && $("qrisNama")) {
                $("qrisNama").value = currentUser.nama || currentUser.username || "";
            }
            openModal("qrisModal");
        });
    }

    const qrisBuktiFile = $("qrisBuktiFile");
    if (qrisBuktiFile) {
        qrisBuktiFile.addEventListener("change", async () => {
            const file = qris
h
