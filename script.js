/* =====================================================
   STEPA MANAGEMENT — SCRIPT BUG-FREE 2026 (QR CODE ASLI)
   Deployment ID: AKfycbx6T3EIg5wWCBdkvsYByYwAmyhHfn3zPBrjsQ73HFWGkwhrfwiUYt3Nno1unDKNRDX0PQ
   ===================================================== */

const API_URL =
    "https://script.google.com/macros/s/AKfycbx6T3EIg5wWCBdkvsYByYwAmyhHfn3zPBrjsQ73HFWGkwhrfwiUYt3Nno1unDKNRDX0PQ/exec";

const QRIS_IMAGE_SRC = "qris-stepa.jpg";

// Aturan kehadiran sampai akhir sertijab:
// - Mulai 100%, dipotong ringan saat tidak hadir (Alpa lebih besar dari Sakit/Izin)
// - Setiap Hadir membantu memulihkan potongan bertahap (maksimal kembali 100%)
const PENALTY_ALPA = 3;
const PENALTY_SAKIT_IZIN = 1;
const RECOVERY_PER_HADIR = 0.5;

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

function getTodayDateStr() {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, "0");
    const mth = String(d.getMonth() + 1).padStart(2, "0");
    const yr = d.getFullYear();
    return `${yr}-${mth}-${day}`;
}

function hasAttendedOnDate(tanggal, nama) {
    const t = String(tanggal || "").trim();
    const n = String(nama || "").trim().toLowerCase();
    if (!t || !n) return false;
    return (data.absensi || []).some(item =>
        String(item.tanggal || "").trim() === t &&
        String(item.nama || "").trim().toLowerCase() === n
    );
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
    }, 3400);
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
            reject(new Error("Ukuran foto terlalu besar. Kompres atau pilih foto < 1,5 MB."));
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

    if ($("akunNavLabel")) {
        $("akunNavLabel").textContent = pengurus ? "Manajemen Akun" : "Akun Saya";
    }
    if ($("akunSectionTitle")) {
        $("akunSectionTitle").textContent = pengurus ? "Manajemen Akun" : "Akun Saya";
    }
    if ($("akunSectionDesc")) {
        $("akunSectionDesc").textContent = pengurus
            ? "Kelola akun pengguna dan ganti password akun Anda sendiri."
            : "Ganti password akun Anda sendiri.";
    }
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

    const pengurus = isPengurus();
    const titles = {
        dashboard: { title: "Dashboard", subtitle: "Ringkasan kegiatan STEPA" },
        kas: { title: "Kas & Keuangan", subtitle: "Kelola kas harian, bulanan, donasi, dan QRIS" },
        absensi: { title: "Absensi & Barcode", subtitle: "Absensi 1x per hari via QR code atau foto bukti" },
        anggota: { title: "Calon Anggota", subtitle: "Data calon anggota STEPA" },
        akun: {
            title: pengurus ? "Manajemen Akun" : "Akun Saya",
            subtitle: pengurus
                ? "Kelola pengguna, akses sistem, dan password Anda"
                : "Ganti password akun Anda sendiri"
        }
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
        setupUserRoleUI();
        if (pengurus) {
            loadUsers();
        }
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

    // Kas, Donasi & QRIS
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
            const preview = $("qrisCustomPreview");
            const defArt = $("qrisDefaultArt");
            if (preview) {
                preview.src = QRIS_IMAGE_SRC;
                preview.style.display = "block";
            }
            if (defArt) defArt.style.display = "none";
            openModal("qrisModal");
        });
    }

    const qrisBuktiFile = $("qrisBuktiFile");
    if (qrisBuktiFile) {
        qrisBuktiFile.addEventListener("change", async () => {
            const file = qrisBuktiFile.files?.[0];
            if (!file) return;
            try {
                await fileToBase64(file);
                showToast("Foto bukti pembayaran siap diupload.");
            } catch (_) {
                showToast("Gagal membaca file bukti.");
            }
        });
    }

    const qrisConfirmForm = $("qrisConfirmForm");
    if (qrisConfirmForm) qrisConfirmForm.addEventListener("submit", handleQrisPayment);

    // QR Code Generator Sekretaris
    const generateBarcodeBtn = $("generateBarcodeBtn");
    if (generateBarcodeBtn) {
        generateBarcodeBtn.addEventListener("click", () => {
            if (!isPengurus()) {
                showToast("Hanya sekretaris/pengurus.");
                return;
            }
            renderDailyQrCode();
            openModal("barcodeGeneratorModal");
        });
    }

    // Absensi
    const absensiForm = $("absensiForm");
    if (absensiForm) absensiForm.addEventListener("submit", handleAddAbsensi);

    const addAbsensiBtn = $("addAbsensiBtn");
    if (addAbsensiBtn) {
        addAbsensiBtn.addEventListener("click", () => {
            if (!isPengurus()) {
                showToast("Hanya pengurus.");
                return;
            }
            populateAbsensiNames();
            if ($("absensiTanggal") && !$("absensiTanggal").value) {
                $("absensiTanggal").value = getTodayDateStr();
            }
            openModal("absensiModal");
        });
    }

    const fotoAbsensiForm = $("fotoAbsensiForm");
    if (fotoAbsensiForm) fotoAbsensiForm.addEventListener("submit", handleFotoAbsensi);

    // Manajemen Akun & Ganti Password Sendiri
    const addUserBtn = $("addUserBtn");
    if (addUserBtn) {
        addUserBtn.addEventListener("click", () => {
            if (!isPengurus()) {
                showToast("Hanya pengurus.");
                return;
            }
            openUserModal();
        });
    }

    const refreshUsersBtn = $("refreshUsersBtn");
    if (refreshUsersBtn) {
        refreshUsersBtn.addEventListener("click", () => {
            if (!isPengurus()) {
                showToast("Hanya pengurus.");
                return;
            }
            loadUsers();
        });
    }

    const userForm = $("userForm");
    if (userForm) userForm.addEventListener("submit", saveUser);

    const myPasswordForm = $("myPasswordForm");
    if (myPasswordForm) myPasswordForm.addEventListener("submit", changeMyPassword);
}

/* ================= KAMERA BELAKANG SCANNER ================= */
async function startScannerCamera() {
    const nama = currentUser?.nama || currentUser?.username || "";
    const today = getTodayDateStr();
    if (nama && hasAttendedOnDate(today, nama)) {
        showToast("Kamu sudah absen hari ini. Absen hanya bisa 1x per hari.");
        return;
    }

    openModal("scanBarcodeModal");

    if (typeof Html5Qrcode === "undefined") {
        showToast("Scanner tidak tersedia. Masukkan token harian secara manual.");
        return;
    }

    await stopScannerCamera();

    setTimeout(async () => {
        try {
            if (!html5QrCode) {
                html5QrCode = new Html5Qrcode("reader");
            }
            await html5QrCode.start(
                { facingMode: "environment" },
                { fps: 10, qrbox: { width: 210, height: 210 } },
                async (decodedText) => {
                    const tokenInput = $("barcodeToken");
                    if (tokenInput) tokenInput.value = String(decodedText || "").trim();
                    await stopScannerCamera();
                    await submitBarcodeAttendance();
                },
                () => {}
            );
            isScannerRunning = true;
        } catch (err) {
            isScannerRunning = false;
            showToast("Kamera belum aktif/diizinkan. Kamu tetap bisa ketik token harian.");
        }
    }, 250);
}

async function stopScannerCamera() {
    if (html5QrCode && isScannerRunning) {
        try {
            await html5QrCode.stop();
        } catch (_) {}
        isScannerRunning = false;
    }
    if (html5QrCode) {
        try {
            html5QrCode.clear();
        } catch (_) {}
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const username = $("username")?.value.trim();
    const password = $("password")?.value.trim();
    const message = $("loginMessage");

    if (!username || !password) {
        if (message) message.textContent = "Username dan password wajib diisi.";
        return;
    }
    if (message) message.textContent = "Sedang masuk...";

    try {
        const response = await callAPI("login", { username, password });
        if (!response || !response.success || !response.data) {
            throw new Error(response?.message || "Login gagal.");
        }

        currentUser = {
            ...response.data,
            password
        };
        localStorage.setItem("stepa_user", JSON.stringify(currentUser));

        if (message) message.textContent = "";
        showMainApp();
        showToast("Login berhasil! Selamat datang " + (currentUser.nama || currentUser.username));
    } catch (error) {
        if (message) message.textContent = "Login gagal: " + error.message;
    }
}

function handleLogout() {
    stopScannerCamera();
    localStorage.removeItem("stepa_user");
    currentUser = null;
    data = { anggota: [], kas: [], absensi: [] };
    if ($("loginForm")) $("loginForm").reset();
    showLoginPage();
    showToast("Berhasil keluar.");
}

async function loadAllData() {
    if (!currentUser) return;
    try {
        const response = await callAPI("allData", {
            username: currentUser.username,
            password: currentUser.password
        });
        data = response.data || { anggota: [], kas: [], absensi: [] };
        data.anggota = Array.isArray(data.anggota) ? data.anggota : [];
        data.kas = Array.isArray(data.kas) ? data.kas : [];
        data.absensi = Array.isArray(data.absensi) ? data.absensi : [];
        renderAll();
    } catch (error) {
        showToast("Gagal memuat data: " + error.message);
    }
}

async function syncData() {
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    try {
        await loadAllData();
        showToast("Data disinkronkan.");
    } catch (_) {
        showToast("Gagal sinkronisasi.");
    }
}

/* ================= KAS, DONASI & QRIS HANDLERS ================= */
async function handleAddKas(event) {
    event.preventDefault();
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }

    const kategoriWaktu = $("kasKategoriWaktu")?.value || "Harian";
    const jenis = $("kasJenis")?.value || "Pemasukan";
    const keteranganInput = $("kasKeterangan")?.value.trim() || "";
    const nominal = Number($("kasNominal")?.value || 0);

    if (!keteranganInput || nominal <= 0) {
        showToast("Isi keterangan dan nominal dengan benar.");
        return;
    }

    const keterangan = `[${kategoriWaktu}] ${keteranganInput}`;

    try {
        await callAPI("addKas", {
            jenis,
            keterangan,
            nominal,
            username: currentUser.username,
            password: currentUser.password
        });
        closeModal("kasModal");
        event.target.reset();
        await loadAllData();
        showToast("Transaksi kas berhasil disimpan.");
    } catch (error) {
        showToast("Gagal simpan kas: " + error.message);
    }
}

async function handleQrisPayment(event) {
    event.preventDefault();
    const tipe = $("qrisTipePembayaran")?.value || "Kas";
    const nama = $("qrisNama")?.value.trim();
    const nominal = Number($("qrisNominal")?.value || 0);
    const buktiInput = $("qrisBuktiFile");

    if (!nama || nominal <= 0) {
        showToast("Nama dan nominal wajib diisi.");
        return;
    }

    if (!buktiInput || !buktiInput.files || !buktiInput.files[0]) {
        showToast(`Wajib upload foto bukti pembayaran ${tipe.toLowerCase()} terlebih dahulu.`);
        return;
    }

    try {
        const encoded = await fileToBase64(buktiInput.files[0]);
        await callAPI("addKasBukti", {
            username: currentUser.username,
            password: currentUser.password,
            tipe,
            nama,
            nominal,
            fileName: encoded.fileName,
            mimeType: encoded.mimeType,
            base64: encoded.base64
        });

        closeModal("qrisModal");
        event.target.reset();
        if ($("qrisTipePembayaran")) $("qrisTipePembayaran").value = "Kas";

        const preview = $("qrisCustomPreview");
        const defArt = $("qrisDefaultArt");
        if (preview) {
            preview.src = QRIS_IMAGE_SRC;
            preview.style.display = "block";
        }
        if (defArt) defArt.style.display = "none";

        await loadAllData();
        showToast(`${tipe} terkirim! Bukti foto tersimpan & berstatus Perlu Cek Bukti.`);
    } catch (error) {
        showToast("Gagal mencatat pembayaran: " + error.message);
    }
}

async function deleteKas(id) {
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    if (!confirm("Hapus transaksi ini?")) return;
    try {
        await callAPI("deleteKas", {
            id,
            username: currentUser.username,
            password: currentUser.password
        });
        await loadAllData();
        showToast("Transaksi dihapus.");
    } catch (error) {
        showToast("Gagal menghapus: " + error.message);
    }
}

function renderKas() {
    const table = $("kasTable");
    if (!table) return;
    table.innerHTML = "";

    let totalMasuk = 0;
    let totalKeluar = 0;

    if (!data.kas || data.kas.length === 0) {
        table.innerHTML = `<tr><td colspan="6" class="empty">Belum ada catatan kas.</td></tr>`;
    } else {
        data.kas.forEach(item => {
            const jenis = item.jenis || "Pemasukan";
            const nominal = Number(item.nominal) || 0;
            const ket = String(item.keterangan || "-");
            if (jenis.toLowerCase().includes("masuk")) totalMasuk += nominal;
            else totalKeluar += nominal;

            const badgeClass = jenis.toLowerCase().includes("masuk") ? "hadir" : "alpa";
            const kategoriWaktu = ket.includes("[Donasi]") ? "Donasi" : (ket.includes("[Bulanan]") ? "Bulanan" : "Harian");
            const row = document.createElement("tr");
            row.innerHTML = `
                <td>${escapeHTML(item.tanggal || "-")}</td>
                <td><b>${escapeHTML(kategoriWaktu)}</b></td>
                <td><span class="badge ${badgeClass}">${escapeHTML(jenis)}</span></td>
                <td>${escapeHTML(ket)}</td>
                <td>${formatRupiah(nominal)}</td>
                <td class="pengurus-only">
                    ${isPengurus() ? `<button class="small-btn danger-btn" type="button" onclick="deleteKas('${escapeHTML(item.id)}')">Hapus</button>` : ""}
                </td>
            `;
            table.appendChild(row);
        });
    }

    const saldo = totalMasuk - totalKeluar;
    if ($("kasMasuk")) $("kasMasuk").textContent = formatRupiah(totalMasuk);
    if ($("kasKeluar")) $("kasKeluar").textContent = formatRupiah(totalKeluar);
    if ($("kasSaldo")) $("kasSaldo").textContent = formatRupiah(saldo);
    if ($("statMasuk")) $("statMasuk").textContent = formatRupiah(totalMasuk);
    if ($("statKeluar")) $("statKeluar").textContent = formatRupiah(totalKeluar);
    if ($("statSaldo")) $("statSaldo").textContent = formatRupiah(saldo);
    setupUserRoleUI();
}

/* ================= ABSENSI, SCAN QR CODE & FOTO ================= */
async function handleAddAbsensi(event) {
    event.preventDefault();
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }

    const tanggal = $("absensiTanggal")?.value || getTodayDateStr();
    const nama = $("absensiNama")?.value;
    const status = $("absensiStatus")?.value;
    const metode = $("absensiMetode")?.value || "Manual";
    const keterangan = $("absensiKeterangan")?.value.trim() || "-";

    if (hasAttendedOnDate(tanggal, nama)) {
        showToast(`${nama} sudah tercatat absen pada ${tanggal}. Hanya boleh 1x per hari.`);
        return;
    }

    try {
        await callAPI("addAbsensi", {
            tanggal,
            nama,
            status,
            keterangan: `[${metode}] ${keterangan}`,
            username: currentUser.username,
            password: currentUser.password
        });
        closeModal("absensiModal");
        event.target.reset();
        await loadAllData();
        showToast("Absensi berhasil dicatat.");
    } catch (error) {
        showToast("Gagal simpan absensi: " + error.message);
    }
}

async function submitBarcodeAttendance() {
    const tokenInput = $("barcodeToken")?.value.trim().toUpperCase();
    const expectedToken = getDailyToken().toUpperCase();
    const nama = currentUser?.nama || currentUser?.username || "Anggota";
    const today = getTodayDateStr();

    if (hasAttendedOnDate(today, nama)) {
        closeModal("scanBarcodeModal");
        showToast("Kamu sudah absen hari ini. Absen hanya bisa 1x per hari.");
        return;
    }

    if (!tokenInput) {
        showToast("Scan QR code atau masukkan token harian terlebih dahulu.");
        return;
    }

    if (tokenInput !== expectedToken) {
        showToast(`Token tidak sesuai. Token hari ini: ${expectedToken}`);
        return;
    }

    try {
        await callAPI("addAbsensi", {
            tanggal: today,
            nama,
            status: "Hadir",
            keterangan: `[Barcode] QR Token ${tokenInput} Valid`,
            username: currentUser.username,
            password: currentUser.password
        });
        closeModal("scanBarcodeModal");
        if ($("barcodeToken")) $("barcodeToken").value = "";
        await loadAllData();
        showToast("Absensi QR Code berhasil masuk!");
    } catch (error) {
        showToast("Gagal mencatat absensi: " + error.message);
    }
}

async function handleFotoAbsensi(event) {
    event.preventDefault();
    const keterangan = $("fotoKeterangan")?.value.trim();
    const fileInput = $("fileBuktiAbsen");
    const nama = currentUser?.nama || currentUser?.username || "Anggota";
    const today = getTodayDateStr();

    if (hasAttendedOnDate(today, nama)) {
        showToast("Kamu sudah absen hari ini. Absen hanya bisa 1x per hari.");
        return;
    }

    if (!fileInput || !fileInput.files || !fileInput.files[0]) {
        showToast("Pilih foto bukti terlebih dahulu.");
        return;
    }

    try {
        const encoded = await fileToBase64(fileInput.files[0]);
        const upRes = await callAPI("uploadBukti", {
            username: currentUser.username,
            password: currentUser.password,
            kategori: "Absensi_Foto",
            fileName: encoded.fileName,
            mimeType: encoded.mimeType,
            base64: encoded.base64
        });

        const buktiUrl = upRes?.data?.url || "";
        const ketFinal = buktiUrl
            ? `[Foto] ${keterangan} | Bukti: ${buktiUrl}`
            : `[Foto] ${keterangan}`;

        await callAPI("addAbsensi", {
            tanggal: today,
            nama,
            status: "Hadir",
            keterangan: ketFinal,
            username: currentUser.username,
            password: currentUser.password
        });

        closeModal("fotoAbsensiModal");
        event.target.reset();
        await loadAllData();
        showToast("Absensi foto bukti berhasil dikirim!");
    } catch (error) {
        showToast("Gagal mengirim absensi foto: " + error.message);
    }
}

async function deleteAbsensi(id) {
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    if (!confirm("Hapus absensi ini?")) return;
    try {
        await callAPI("deleteAbsensi", {
            id,
            username: currentUser.username,
            password: currentUser.password
        });
        await loadAllData();
        showToast("Absensi dihapus.");
    } catch (error) {
        showToast("Gagal menghapus: " + error.message);
    }
}

function renderAbsensi() {
    const table = $("absensiTable");
    if (!table) return;
    table.innerHTML = "";

    if (!data.absensi || data.absensi.length === 0) {
        table.innerHTML = `<tr><td colspan="6" class="empty">Belum ada catatan absensi.</td></tr>`;
        return;
    }

    data.absensi.forEach(item => {
        const status = String(item.status || "Hadir");
        const ket = String(item.keterangan || "-");
        let badgeClass = "hadir";
        if (status.toLowerCase() === "izin" || status.toLowerCase() === "sakit") badgeClass = "izin";
        else if (status.toLowerCase() === "alpa") badgeClass = "alpa";

        let metode = "Manual";
        if (ket.includes("[Barcode]")) metode = "Barcode";
        else if (ket.includes("[Foto]")) metode = "Foto";

        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${escapeHTML(item.tanggal || "-")}</td>
            <td>${escapeHTML(item.nama || "-")}</td>
            <td><span class="badge ${badgeClass}">${escapeHTML(status)}</span></td>
            <td><span class="badge ${metode === "Barcode" ? "barcode" : metode === "Foto" ? "foto" : "hadir"}">${metode}</span></td>
            <td>${escapeHTML(ket)}</td>
            <td class="pengurus-only">
                ${isPengurus() ? `<button class="small-btn danger-btn" type="button" onclick="deleteAbsensi('${escapeHTML(item.id)}')">Hapus</button>` : ""}
            </td>
        `;
        table.appendChild(row);
    });
    setupUserRoleUI();
}

function populateAbsensiNames() {
    const select = $("absensiNama");
    if (!select) return;
    select.innerHTML = `<option value="">-- Pilih Anggota --</option>`;
    if (!data.anggota || data.anggota.length === 0) {
        select.innerHTML = `<option value="">Belum ada data calon anggota</option>`;
        return;
    }
    data.anggota.forEach(item => {
        const opt = document.createElement("option");
        opt.value = item.nama || "";
        opt.textContent = `${item.nama || "-"} (${item.kelas || "-"})`;
        select.appendChild(opt);
    });
}

/* ================= RENDER DASHBOARD & ANGGOTA ================= */
function renderAll() {
    if ($("statAnggota")) $("statAnggota").textContent = String((data.anggota || []).length);
    renderDashboard();
    renderAnggota();
    renderKas();
    renderAbsensi();
    populateAbsensiNames();
    setupUserRoleUI();
}

function renderDashboard() {
    renderDashboardKas();
    renderDashboardAbsensi();
    renderMemberDashboardData();
}

function renderMemberDashboardData() {
    if (isPengurus() || !currentUser) return;

    const nama = currentUser.nama || currentUser.username || "Anggota";
    if ($("memberGreeting")) $("memberGreeting").textContent = `Selamat Datang, ${nama}`;

    const today = new Date();
    const hari = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    if ($("memberToday")) {
        $("memberToday").textContent = `${hari[today.getDay()]}, ${String(today.getDate()).padStart(2, "0")} ${bulan[today.getMonth()]} ${today.getFullYear()}`;
    }

    const curNama = String(currentUser.nama || currentUser.username || "").trim().toLowerCase();
    const userAllAbsen = (data.absensi || []).filter(item =>
        String(item.nama || "").trim().toLowerCase() === curNama
    );

    let totalHadir = 0;
    let totalAlpa = 0;
    let totalSakitIzin = 0;
    let rawPenalty = 0;

    userAllAbsen.forEach(item => {
        const st = String(item.status || "").trim().toLowerCase();
        if (st === "hadir") {
            totalHadir += 1;
        } else if (st === "alpa" || st === "tidak hadir") {
            totalAlpa += 1;
            rawPenalty += PENALTY_ALPA;
        } else if (st === "izin" || st === "sakit") {
            totalSakitIzin += 1;
            rawPenalty += PENALTY_SAKIT_IZIN;
        }
    });

    const recovery = Math.min(rawPenalty, totalHadir * RECOVERY_PER_HADIR);
    const netPenalty = Math.max(0, rawPenalty - recovery);
    const percentage = Math.max(0, Math.min(100, Math.round(100 - netPenalty)));

    if ($("memberAttendancePercent")) $("memberAttendancePercent").textContent = `${percentage}%`;
    if ($("attendanceCircleText")) $("attendanceCircleText").textContent = `${percentage}%`;
    if ($("attendanceCircle")) {
        $("attendanceCircle").style.setProperty("--attendance-progress", `${percentage * 3.6}deg`);
    }
    if ($("memberHadirCount")) $("memberHadirCount").textContent = `${totalHadir} Hari`;

    if ($("memberAttendanceLabel")) {
        if (rawPenalty === 0) {
            $("memberAttendanceLabel").textContent = "100% Aman (Tanpa Potongan)";
        } else {
            const detailPotongan = [];
            if (totalAlpa > 0) detailPotongan.push(`${totalAlpa}x Alpa (-${PENALTY_ALPA}%/x)`);
            if (totalSakitIzin > 0) detailPotongan.push(`${totalSakitIzin}x Sakit/Izin (-${PENALTY_SAKIT_IZIN}%/x)`);
            $("memberAttendanceLabel").textContent = `${detailPotongan.join(", ")} • Pulih +${recovery.toFixed(1)}%`;
        }
    }

    const table = $("memberRecentAttendance");
    if (!table) return;
    table.innerHTML = "";

    const recent = [...userAllAbsen].reverse().slice(0, 5);
    if (!recent.length) {
        table.innerHTML = `<tr><td colspan="3" class="empty">Belum ada catatan kehadiran (100%).</td></tr>`;
        return;
    }

    recent.forEach(item => {
        const st = String(item.status || "Hadir").trim().toLowerCase();
        let badgeClass = "hadir";
        if (st === "izin" || st === "sakit") badgeClass = "izin";
        else if (st === "alpa" || st === "tidak hadir") badgeClass = "alpa";

        const tr = document.createElement("tr");
        tr.innerHTML = `
            <td>${escapeHTML(item.tanggal)}</td>
            <td><span class="badge ${badgeClass}">${escapeHTML(item.status)}</span></td>
            <td>${escapeHTML(item.keterangan)}</td>
        `;
        table.appendChild(tr);
    });
}

function renderDashboardAbsensi() {
    const table = $("dashboardAbsensi");
    if (!table) return;
    table.innerHTML = "";
    const items = [...(data.absensi || [])].reverse().slice(0, 5);
    if (!items.length) {
        table.innerHTML = `<tr><td colspan="3" class="empty">Belum ada absensi.</td></tr>`;
        return;
    }
    items.forEach(item => {
        const row = document.createElement("tr");
        row.innerHTML = `<td>${escapeHTML(item.tanggal)}</td><td>${escapeHTML(item.nama)}</td><td><span class="badge hadir">${escapeHTML(item.status)}</span></td>`;
        table.appendChild(row);
    });
}

function renderDashboardKas() {
    const table = $("dashboardKas");
    if (!table) return;
    table.innerHTML = "";
    const items = [...(data.kas || [])].reverse().slice(0, 5);
    if (!items.length) {
        table.innerHTML = `<tr><td colspan="3" class="empty">Belum ada transaksi.</td></tr>`;
        return;
    }
    items.forEach(item => {
        const row = document.createElement("tr");
        row.innerHTML = `<td>${escapeHTML(item.tanggal)}</td><td>${escapeHTML(item.keterangan)}</td><td>${formatRupiah(item.nominal)}</td>`;
        table.appendChild(row);
    });
}

function renderAnggota() {
    const table = $("anggotaTable");
    if (!table) return;
    table.innerHTML = "";
    if (!data.anggota || data.anggota.length === 0) {
        table.innerHTML = `<tr><td colspan="5" class="empty">Belum ada calon anggota.</td></tr>`;
        return;
    }
    data.anggota.forEach((item, index) => {
        const status = item.status || "Aktif";
        const badgeClass = String(status).toLowerCase().includes("jarang") ? "izin" : "hadir";
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${index + 1}</td>
            <td>${escapeHTML(item.nama || "-")}</td>
            <td>${escapeHTML(item.kelas || "-")}</td>
            <td>${escapeHTML(item.hp || "-")}</td>
            <td><span class="badge ${badgeClass}">${escapeHTML(status)}</span></td>
        `;
        table.appendChild(row);
    });
}

/* ================= MANAJEMEN AKUN (KHUSUS PENGURUS) ================= */
function accountAuthParams() {
    return {
        username: currentUser?.username || "",
        password: currentUser?.password || ""
    };
}

async function loadUsers() {
    const table = $("usersTable");
    if (!table || !isPengurus()) return;
    try {
        const res = await callAPI("listUsers", accountAuthParams());
        const users = Array.isArray(res.data) ? res.data : [];
        if (!users.length) {
            table.innerHTML = `<tr><td colspan="6" class="empty">Belum ada akun.</td></tr>`;
            return;
        }
        table.innerHTML = "";
        users.forEach((user, idx) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td>${escapeHTML(user.username)}</td>
                <td>${escapeHTML(user.nama)}</td>
                <td>${escapeHTML(user.role)}</td>
                <td>${user.aktif ? "Aktif" : "Nonaktif"}</td>
                <td>
                    <button class="small-btn" type="button" onclick="openUserModal(${JSON.stringify(user).replace(/"/g, "&quot;")})">Edit</button>
                    ${user.username !== currentUser.username ? `<button class="small-btn danger-btn" type="button" onclick="deleteUserAccount('${escapeHTML(user.username)}')">Hapus</button>` : ""}
                </td>
            `;
            table.appendChild(tr);
        });
    } catch (_) {
        table.innerHTML = `<tr><td colspan="6" class="empty">Gagal memuat akun.</td></tr>`;
    }
}

function openUserModal(user = null) {
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    const title = $("userModalTitle");
    const oldUser = $("editOldUsername");
    const uname = $("accountUsername");
    const pass = $("accountPassword");
    const nama = $("accountNama");
    const role = $("accountRole");
    const aktif = $("accountAktif");

    if (user && user.username) {
        title.textContent = "Edit Akun";
        oldUser.value = user.username;
        uname.value = user.username;
        pass.value = "";
        pass.required = false;
        nama.value = user.nama || "";
        role.value = user.role || "Anggota";
        aktif.value = user.aktif ? "TRUE" : "FALSE";
    } else {
        title.textContent = "Tambah Akun";
        oldUser.value = "";
        uname.value = "";
        pass.value = "";
        pass.required = true;
        nama.value = "";
        role.value = "Anggota";
        aktif.value = "TRUE";
    }
    openModal("userModal");
}

async function saveUser(event) {
    event.preventDefault();
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    const oldU = $("editOldUsername").value.trim();
    const u = $("accountUsername").value.trim();
    const p = $("accountPassword").value;
    const n = $("accountNama").value.trim();
    const r = $("accountRole").value;
    const a = $("accountAktif").value;

    try {
        if (oldU) {
            await callAPI("updateUser", {
                ...accountAuthParams(),
                oldUsername: oldU,
                targetUsername: u,
                passwordBaru: p,
                nama: n,
                role: r,
                aktif: a
            });
        } else {
            await callAPI("addUser", {
                ...accountAuthParams(),
                targetUsername: u,
                newPassword: p,
                nama: n,
                role: r,
                aktif: a
            });
        }
        closeModal("userModal");
        event.target.reset();
        await loadUsers();
        showToast("Akun berhasil disimpan.");
    } catch (e) {
        showToast("Gagal: " + e.message);
    }
}

async function deleteUserAccount(username) {
    if (!isPengurus()) {
        showToast("Hanya pengurus.");
        return;
    }
    if (!confirm(`Hapus akun ${username}?`)) return;
    try {
        await callAPI("deleteUser", {
            ...accountAuthParams(),
            targetUsername: username
        });
        await loadUsers();
        showToast("Akun dihapus.");
    } catch (e) {
        showToast("Gagal hapus akun: " + e.message);
    }
}

async function changeMyPassword(event) {
    event.preventDefault();
    const oldP = $("oldPasswordAccount").value;
    const newP = $("newPasswordAccount").value;
    try {
        await callAPI("changePassword", {
            ...accountAuthParams(),
            oldPassword: oldP,
            newPassword: newP
        });
        currentUser.password = newP;
        localStorage.setItem("stepa_user", JSON.stringify(currentUser));
        event.target.reset();
        showToast("Password berhasil diubah.");
    } catch (e) {
        showToast("Gagal ubah password: " + e.message);
    }
}

/* ================= UPLOAD DATA ANGGOTA ================= */
function setupUploadFeature() {
    const openBtn = $("uploadAnggotaBtn");
    const form = $("uploadAnggotaForm");
    const fileInput = $("anggotaFile");
    const preview = $("uploadPreview");
    if (!openBtn || !form || !fileInput) return;

    openBtn.addEventListener("click", () => {
        if (!isPengurus()) {
            showToast("Hanya pengurus.");
            return;
        }
        if (preview) preview.innerHTML = "";
        fileInput.value = "";
        openModal("uploadAnggotaModal");
    });

    fileInput.addEventListener("change", async () => {
        if (!fileInput.files || !fileInput.files[0]) return;
        try {
            const rows = await readAnggotaFile(fileInput.files[0]);
            renderUploadPreview(rows);
        } catch (error) {
            fileInput.value = "";
            if (preview) preview.innerHTML = "";
            showToast("File error: " + error.message);
        }
    });

    form.addEventListener("submit", async e => {
        e.preventDefault();
        const file = fileInput.files?.[0];
        if (!file) return;
        try {
            const rows = await readAnggotaFile(file);
            if (!rows.length) {
                showToast("Tidak ada baris valid ditemukan di file.");
                return;
            }
            for (const chunk of chunkArray(rows, 20)) {
                await callAPI("uploadAnggota", {
                    ...accountAuthParams(),
                    rows: JSON.stringify(chunk)
                });
            }
            closeModal("uploadAnggotaModal");
            await loadAllData();
            showToast(`Upload ${rows.length} data anggota berhasil!`);
        } catch (err) {
            showToast("Gagal upload: " + err.message);
        }
    });
}

function chunkArray(arr, size) {
    const res = [];
    for (let i = 0; i < arr.length; i += size) res.push(arr.slice(i, i + size));
    return res;
}

async function readAnggotaFile(file) {
    if (typeof XLSX === "undefined") {
        throw new Error("Library pembaca Excel/CSV belum siap.");
    }
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (!matrix.length) return [];

    const headers = matrix[0].map(v => String(v).trim().toLowerCase());
    const nIdx = headers.findIndex(h => h.includes("nama"));
    const kIdx = headers.findIndex(h => h.includes("kelas"));
    const hIdx = headers.findIndex(h => h.includes("hp") || h.includes("telepon"));
    const sIdx = headers.findIndex(h => h.includes("status"));

    const rows = [];
    for (let i = 1; i < matrix.length; i++) {
        const r = matrix[i];
        const nama = nIdx >= 0 ? r[nIdx] : r[0];
        if (!nama || String(nama).trim() === "") continue;
        rows.push({
            nama: String(nama).trim(),
            kelas: kIdx >= 0 ? String(r[kIdx] || "").trim() : "",
            hp: hIdx >= 0 ? String(r[hIdx] || "").trim() : "-",
            status: sIdx >= 0 && String(r[sIdx] || "").trim() ? String(r[sIdx]).trim() : "Aktif"
        });
    }
    return rows;
}

function renderUploadPreview(rows) {
    const preview = $("uploadPreview");
    if (!preview) return;
    preview.innerHTML = `<small style="color:var(--blue);font-weight:600;">Ditemukan ${rows.length} data calon anggota siap diupload.</small>`;
}

window.deleteKas = deleteKas;
window.deleteAbsensi = deleteAbsensi;
window.deleteUserAccount = deleteUserAccount;
window.showPage = showPage;
window.openModal = openModal;
window.closeModal = closeModal;
window.syncData = syncData;
window.openUserModal = openUserModal;
window.submitBarcodeAttendance = submitBarcodeAttendance;
window.startScannerCamera = startScannerCamera;
window.stopScannerCamera = stopScannerCamera;
window.renderDailyQrCode = renderDailyQrCode;
