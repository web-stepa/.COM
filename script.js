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
            const file = qrisBuktiFile.files?.[0];
            const preview = $("qrisCustomPreview");
            const defArt = $("qrisDefaultArt");
            if (!file || !preview) return;
            try {
                const encoded = await fileToBase64(file);
                preview.src = encoded.dataUrl;
                preview.style.display = "block";
                if (defArt) defArt.style.display = "none";
            } catch (_) {
                showToast("Gagal memuat preview gambar.");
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
                $("absensiTanggal").value = new Date().toISOString().slice(0, 10);
            }
            openModal("absensiModal");
        });
    }

    const fotoAbsensiForm = $("fotoAbsensiForm");
    if (fotoAbsensiForm) fotoAbsensiForm.addEventListener("submit", handleFotoAbsensi);

    // Manajemen Akun
    const addUserBtn = $("addUserBtn");
    if (addUserBtn) {
        addUserBtn.addEventListener("click", () => {
            if (isPengurus()) openUserModal();
        });
    }

    const refreshUsersBtn = $("refreshUsersBtn");
    if (refreshUsersBtn) refreshUsersBtn.addEventListener("click", loadUsers);

    const userForm = $("userForm");
    if (userForm) userForm.addEventListener("submit", saveUser);

    const myPasswordForm = $("myPasswordForm");
    if (myPasswordForm) myPasswordForm.addEventListener("submit", changeMyPassword);
}

/* ================= KAMERA BELAKANG SCANNER ================= */
async function startScannerCamera() {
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

/* ================= KAS & QRIS HANDLERS ================= */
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
    const nama = $("qrisNama")?.value.trim();
    const nominal = Number($("qrisNominal")?.value || 0);
    const buktiInput = $("qrisBuktiFile");

    if (!nama || nominal <= 0) {
        showToast("Nama dan nominal wajib diisi.");
        return;
    }

    let buktiUrl = "";
    try {
        if (buktiInput && buktiInput.files && buktiInput.files[0]) {
            const encoded = await fileToBase64(buktiInput.files[0]);
            const upRes = await callAPI("uploadBukti", {
                username: currentUser.username,
                password: currentUser.password,
                kategori: "Kas_QRIS",
                fileName: encoded.fileName,
                mimeType: encoded.mimeType,
                base64: encoded.base64
            });
            buktiUrl = upRes?.data?.url || "";
        }

        const ket = buktiUrl
            ? `[Bulanan] [QRIS] Kas ${nama} | Bukti: ${buktiUrl}`
            : `[Bulanan] [QRIS] Pembayaran Kas oleh ${nama}`;

        await callAPI("addKas", {
            jenis: "Pemasukan",
            keterangan: ket,
            nominal,
            username: currentUser.username,
            password: currentUser.password
        });

        closeModal("qrisModal");
        event.target.reset();
        const preview = $("qrisCustomPreview");
        const defArt = $("qrisDefaultArt");
        if (preview) {
            preview.src = "";
            preview.style.display = "none";
        }
        if (defArt) defArt.style.display = "grid";

        await loadAllData();
        showToast("Pembayaran kas via QRIS berhasil dicatat!");
    } catch (error) {
        showToast("Gagal mencatat pembayaran QRIS: " + error.message);
    }
}

async function deleteKas(id) {
    if (!isPengurus()) return;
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
            const kategoriWaktu = ket.includes("[Bulanan]") ? "Bulanan" : "Harian";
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

    const tanggal = $("absensiTanggal")?.value;
    const nama = $("absensiNama")?.value;
    const status = $("absensiStatus")?.value;
    const metode = $("absensiMetode")?.value || "Manual";
    const keterangan = $("absensiKeterangan")?.value.trim() || "-";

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
    const today = new Date().toISOString().slice(0, 10);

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
    const today = new Date().toISOString().slice(0, 10);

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
            :
