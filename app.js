/**
 * FinansialKu - Logika Aplikasi Pencatatan Keuangan Pribadi (SPA)
 * Versi 1.5.0
 * Perubahan:
 * - Catat pengeluaran/pemasukan/transfer kini berupa halaman penuh (view-form-transaksi), bukan popup
 * - Transfer dari Beranda/Rekening memakai form yang sama (tab Transfer)
 * - PDF langsung terunduh dengan nama "Laporan Keuangan_<Nama>.pdf"
 * - Notifikasi "Buka" PDF baru muncul setelah proses unduh dijalankan
 * - Tampilan dikunci ke lebar mobile
 */

(function () {
  'use strict';

  /* ===================================================================
     1. KONFIGURASI PENYIMPANAN & KUNCI LOCALSTORAGE
     =================================================================== */
  const STORAGE_KEYS = {
    ACCOUNTS: 'finansialku_accounts_v3',
    TRANSACTIONS: 'finansialku_transactions_v3',
    CATEGORIES: 'finansialku_categories_v3',
    SETTINGS: 'finansialku_settings_v3'
  };

  /* Default Rekening dengan Saldo Awal Nol (Rp 0) */
  const DEFAULT_ACCOUNTS = [
    { id: 'acc-1', name: 'Dompet Utama', type: 'Kas Tunai', initialBalance: 0, createdAt: '2026-01-01' },
    { id: 'acc-2', name: 'Rekening Bank', type: 'Bank', initialBalance: 0, createdAt: '2026-01-01' },
    { id: 'acc-3', name: 'E-Wallet', type: 'E-Wallet', initialBalance: 0, createdAt: '2026-01-01' }
  ];

  /* Kategori Bawaan */
  const DEFAULT_CATEGORIES = {
    expense: [
      { id: 'cat-exp-1', name: 'Makan & Minum', isDefault: true },
      { id: 'cat-exp-2', name: 'Transportasi', isDefault: true },
      { id: 'cat-exp-3', name: 'Bensin', isDefault: true },
      { id: 'cat-exp-4', name: 'Kuota & Internet', isDefault: true },
      { id: 'cat-exp-5', name: 'Belanja', isDefault: true },
      { id: 'cat-exp-6', name: 'Pendidikan', isDefault: true },
      { id: 'cat-exp-7', name: 'Kesehatan', isDefault: true },
      { id: 'cat-exp-8', name: 'Hiburan', isDefault: true },
      { id: 'cat-exp-9', name: 'Tagihan', isDefault: true },
      { id: 'cat-exp-10', name: 'Tabungan', isDefault: true },
      { id: 'cat-exp-11', name: 'Lainnya', isDefault: true }
    ],
    income: [
      { id: 'cat-inc-1', name: 'Gaji', isDefault: true },
      { id: 'cat-inc-2', name: 'Uang Saku', isDefault: true },
      { id: 'cat-inc-3', name: 'Freelance', isDefault: true },
      { id: 'cat-inc-4', name: 'Bisnis', isDefault: true },
      { id: 'cat-inc-5', name: 'Bonus', isDefault: true },
      { id: 'cat-inc-6', name: 'Hadiah', isDefault: true },
      { id: 'cat-inc-7', name: 'Pengembalian Dana', isDefault: true },
      { id: 'cat-inc-8', name: 'Lainnya', isDefault: true }
    ]
  };

  const DEFAULT_SETTINGS = {
    userName: 'Saya',
    theme: 'blue',
    currencyFormat: 'with-space'
  };

  /* ===================================================================
     2. STATE MANAGEMENT APLIKASI
     =================================================================== */
  const AppState = {
    accounts: [],
    transactions: [],
    categories: { expense: [], income: [] },
    settings: { ...DEFAULT_SETTINGS },
    activeView: 'view-home',
    txFilters: {
      type: 'all',
      category: 'all',
      accountId: 'all',
      dateStart: '',
      dateEnd: '',
      search: ''
    },
    rekapFilter: {
      month: new Date().getMonth(),
      year: new Date().getFullYear()
    },
    charts: {
      categoryExpense: null,
      accountsDistribution: null
    },
    currentPdfBlobUrl: null,
    prevView: 'view-home',
    pendingConfirmAction: null
  };

  /* ===================================================================
     3. FORMATTER & HELPER FUNCTIONS
     =================================================================== */
  function formatRupiah(amount, overrideFormat = null) {
    const num = Math.round(Number(amount) || 0);
    const absNum = Math.abs(num);
    const formattedNum = absNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const fmt = overrideFormat || AppState.settings.currencyFormat || 'with-space';
    const prefix = fmt === 'with-space' ? 'Rp ' : 'Rp';
    const sign = num < 0 ? '-' : '';
    return `${sign}${prefix}${formattedNum}`;
  }

  function getLocalDateString(dateObj = new Date()) {
    const d = new Date(dateObj);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function formatDateIndo(dateStr) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const day = parts[2];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const year = parts[0];
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
      'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'
    ];
    return `${day} ${monthNames[monthIndex] || parts[1]} ${year}`;
  }

  function formatDateIndoFull(dateStr) {
    if (!dateStr) return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const day = parts[2];
    const monthIndex = parseInt(parts[1], 10) - 1;
    const year = parts[0];
    const monthNamesFull = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return `${day} ${monthNamesFull[monthIndex] || parts[1]} ${year}`;
  }

  /* Ambil nilai nominal dari input teks (hanya digit). Kosong -> NaN */
  function parseMoneyInput(id) {
    const raw = String(document.getElementById(id)?.value || '').replace(/\D/g, '');
    return raw ? parseInt(raw, 10) : NaN;
  }

  function generateUUID() {
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 8);
  }

  /* ===================================================================
     4. SISTEM NOTIFIKASI TOAST (STANDAR & INTERAKTIF)
     =================================================================== */
  function showToast(message, type = 'info', duration = 3000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    let iconClass = 'fa-circle-info';
    if (type === 'success') iconClass = 'fa-circle-check text-success';
    if (type === 'error') iconClass = 'fa-circle-exclamation text-danger';

    toast.innerHTML = `
      <div class="toast-content-wrap">
        <i class="fa-solid ${iconClass}"></i>
        <span>${escapeHtml(message)}</span>
      </div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('hiding');
      setTimeout(() => toast.remove(), 250);
    }, duration);
  }

  /* Notifikasi Interaktif dengan Tombol Aksi Langsung (Buka/Lihat PDF) */
  function showInteractiveToast(message, actionLabel, actionCallback, duration = 7000) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast toast-success';

    toast.innerHTML = `
      <div class="toast-content-wrap">
        <i class="fa-solid fa-circle-check text-success"></i>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="toast-btn-action" id="toast-action-btn">
        <i class="fa-solid fa-eye"></i> ${escapeHtml(actionLabel)}
      </button>
    `;

    const actionBtn = toast.querySelector('#toast-action-btn');
    if (actionBtn && typeof actionCallback === 'function') {
      actionBtn.onclick = (e) => {
        e.stopPropagation();
        actionCallback();
        toast.remove();
      };
    }

    container.appendChild(toast);

    setTimeout(() => {
      if (toast.parentNode) {
        toast.classList.add('hiding');
        setTimeout(() => toast.remove(), 250);
      }
    }, duration);
  }

  /* ===================================================================
     5. MODAL MANAGEMENT
     =================================================================== */
  function openModal(modalId) {
    const targetModal = document.getElementById(modalId);
    if (targetModal) {
      targetModal.classList.add('active');
      targetModal.setAttribute('aria-hidden', 'false');
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function showConfirmDialog({ title, message, onConfirm, isDanger = true }) {
    const titleEl = document.getElementById('confirm-title');
    const msgEl = document.getElementById('confirm-message');
    const proceedBtn = document.getElementById('btn-confirm-proceed');

    titleEl.textContent = title || 'Konfirmasi';
    msgEl.textContent = message || 'Lanjutkan tindakan ini?';

    if (isDanger) {
      proceedBtn.className = 'btn btn-danger';
      proceedBtn.textContent = 'Lanjutkan';
    } else {
      proceedBtn.className = 'btn btn-primary';
      proceedBtn.textContent = 'OK';
    }

    AppState.pendingConfirmAction = onConfirm;
    openModal('modal-confirm');
  }

  /* ===================================================================
     6. PERSISTENSI DATA LOCALSTORAGE (DILENGKAPI SANITASI OTOMATIS)
     =================================================================== */
  function loadDataFromStorage() {
    try {
      const storedAccounts = localStorage.getItem(STORAGE_KEYS.ACCOUNTS);
      const parsedAccounts = storedAccounts ? JSON.parse(storedAccounts) : null;
      AppState.accounts = (Array.isArray(parsedAccounts) && parsedAccounts.length > 0)
        ? parsedAccounts
        : JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS));

      const storedTxs = localStorage.getItem(STORAGE_KEYS.TRANSACTIONS);
      const parsedTxs = storedTxs ? JSON.parse(storedTxs) : null;
      AppState.transactions = Array.isArray(parsedTxs) ? parsedTxs : [];

      const storedCategories = localStorage.getItem(STORAGE_KEYS.CATEGORIES);
      const parsedCats = storedCategories ? JSON.parse(storedCategories) : null;
      if (parsedCats && Array.isArray(parsedCats.expense) && Array.isArray(parsedCats.income)) {
        AppState.categories = parsedCats;
      } else {
        AppState.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      }

      const storedSettings = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      AppState.settings = storedSettings ? { ...DEFAULT_SETTINGS, ...JSON.parse(storedSettings) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      console.error('Gagal membaca data LocalStorage, memuat default:', e);
      AppState.accounts = JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS));
      AppState.transactions = [];
      AppState.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
      AppState.settings = { ...DEFAULT_SETTINGS };
    }
  }

  function saveDataToStorage() {
    try {
      localStorage.setItem(STORAGE_KEYS.ACCOUNTS, JSON.stringify(AppState.accounts));
      localStorage.setItem(STORAGE_KEYS.TRANSACTIONS, JSON.stringify(AppState.transactions));
      localStorage.setItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(AppState.categories));
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(AppState.settings));
    } catch (e) {
      console.error('Gagal menyimpan data ke LocalStorage:', e);
      showToast('Gagal menyimpan ke penyimpanan lokal.', 'error');
    }
  }

  /* ===================================================================
     7. SISTEM NAVIGASI SPA & SWITCH VIEW
     =================================================================== */
  function switchView(targetViewId) {
    const views = document.querySelectorAll('.spa-view');
    views.forEach(v => v.classList.remove('active'));

    const targetView = document.getElementById(targetViewId);
    if (targetView) {
      targetView.classList.add('active');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    const navItems = document.querySelectorAll('.bottom-nav .nav-item[data-target]');
    navItems.forEach(item => {
      if (item.getAttribute('data-target') === targetViewId) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    const btnTopSettings = document.getElementById('btn-top-settings');
    if (btnTopSettings) {
      if (targetViewId === 'view-pengaturan') {
        btnTopSettings.classList.add('active');
      } else {
        btnTopSettings.classList.remove('active');
      }
    }

    AppState.activeView = targetViewId;
    document.body.classList.toggle('form-open', targetViewId === 'view-form-transaksi');

    if (targetViewId === 'view-home') renderHome();
    if (targetViewId === 'view-transaksi') renderTransactionsPage();
    if (targetViewId === 'view-rekap') renderRekap();
    if (targetViewId === 'view-rekening') renderRekeningPage();
    if (targetViewId === 'view-pengaturan') renderSettingsPage();
  }

  /* ===================================================================
     8. KALKULASI SALDO REKENING & KEUANGAN
     =================================================================== */
  function calculateAccountBalance(accountId) {
    const acc = AppState.accounts.find(a => a.id === accountId);
    if (!acc) return 0;

    let balance = Number(acc.initialBalance) || 0;

    AppState.transactions.forEach(tx => {
      if (tx.type === 'income' && tx.accountId === accountId) {
        balance += tx.amount;
      } else if (tx.type === 'expense' && tx.accountId === accountId) {
        balance -= tx.amount;
      } else if (tx.type === 'transfer') {
        if (tx.accountId === accountId) balance -= tx.amount;
        if (tx.targetAccountId === accountId) balance += tx.amount;
      }
    });

    return balance;
  }

  function calculateTotalAllBalances() {
    return AppState.accounts.reduce((acc, curr) => acc + calculateAccountBalance(curr.id), 0);
  }

  /* ===================================================================
     9. RENDER HALAMAN 1: HOME (DASHBOARD)
     =================================================================== */
  function renderHome() {
    const currentName = AppState.settings.userName || 'Saya';
    const displayName = document.getElementById('user-display-name');
    if (displayName) displayName.textContent = currentName;

    const mainAccount = AppState.accounts[0] || { id: null, name: 'Rekening Utama' };
    const mainBalance = mainAccount.id ? calculateAccountBalance(mainAccount.id) : 0;
    const totalAll = calculateTotalAllBalances();

    const heroAccName = document.getElementById('hero-account-name');
    const heroMainBal = document.getElementById('home-main-balance');
    const heroTotalAll = document.getElementById('home-total-all-balance');

    if (heroAccName) heroAccName.textContent = mainAccount.name;
    if (heroMainBal) heroMainBal.textContent = formatRupiah(mainBalance);
    if (heroTotalAll) heroTotalAll.textContent = formatRupiah(totalAll);

    const todayStr = getLocalDateString(new Date());
    let todayExpense = 0;
    let todayIncome = 0;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();
    let monthExpense = 0;
    let monthIncome = 0;

    AppState.transactions.forEach(tx => {
      if (tx.date === todayStr) {
        if (tx.type === 'expense') todayExpense += tx.amount;
        if (tx.type === 'income') todayIncome += tx.amount;
      }

      if (tx.date) {
        const parts = tx.date.split('-');
        const txYear = parseInt(parts[0], 10);
        const txMonth = parseInt(parts[1], 10) - 1;
        if (txYear === curYear && txMonth === curMonth) {
          if (tx.type === 'expense') monthExpense += tx.amount;
          if (tx.type === 'income') monthIncome += tx.amount;
        }
      }
    });

    const elTodayExp = document.getElementById('home-today-expense');
    const elTodayInc = document.getElementById('home-today-income');
    const elMonthInc = document.getElementById('home-month-income');
    const elMonthExp = document.getElementById('home-month-expense');

    if (elTodayExp) elTodayExp.textContent = formatRupiah(todayExpense);
    if (elTodayInc) elTodayInc.textContent = formatRupiah(todayIncome);
    if (elMonthInc) elMonthInc.textContent = formatRupiah(monthIncome);
    if (elMonthExp) elMonthExp.textContent = formatRupiah(monthExpense);

    renderHomeRecentTransactions();
  }

  function renderHomeRecentTransactions() {
    const listContainer = document.getElementById('home-recent-transactions-list');
    if (!listContainer) return;

    if (AppState.transactions.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-receipt"></i></div>
          <p class="empty-state-text">Belum ada transaksi</p>
        </div>
      `;
      return;
    }

    const sorted = [...AppState.transactions].sort((a, b) => {
      const dCmp = b.date.localeCompare(a.date);
      if (dCmp !== 0) return dCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    const recents = sorted.slice(0, 5);
    listContainer.innerHTML = recents.map(tx => renderTransactionItemHTML(tx, false)).join('');
  }

  /* ===================================================================
     10. RENDER HALAMAN 2: RIWAYAT TRANSAKSI
     =================================================================== */
  function renderTransactionsPage() {
    populateFilterDropdowns();
    filterAndRenderTransactions();
  }

  function populateFilterDropdowns() {
    const catSelect = document.getElementById('filter-category');
    if (catSelect) {
      const currentVal = AppState.txFilters.category;
      let html = '<option value="all">Semua Kategori</option>';
      const allCats = [
        ...(AppState.categories.expense || []).map(c => ({ ...c, type: 'expense' })),
        ...(AppState.categories.income || []).map(c => ({ ...c, type: 'income' }))
      ];
      allCats.forEach(c => {
        const sel = c.name === currentVal ? 'selected' : '';
        html += `<option value="${escapeHtml(c.name)}" ${sel}>${escapeHtml(c.name)} (${c.type === 'income' ? '+' : '-'})</option>`;
      });
      catSelect.innerHTML = html;
    }

    const accSelect = document.getElementById('filter-account');
    if (accSelect) {
      const currentVal = AppState.txFilters.accountId;
      let html = '<option value="all">Semua Rekening</option>';
      AppState.accounts.forEach(a => {
        const sel = a.id === currentVal ? 'selected' : '';
        html += `<option value="${a.id}" ${sel}>${escapeHtml(a.name)}</option>`;
      });
      accSelect.innerHTML = html;
    }
  }

  function filterAndRenderTransactions() {
    const { type, category, accountId, dateStart, dateEnd, search } = AppState.txFilters;
    const searchLower = (search || '').trim().toLowerCase();

    const filtered = AppState.transactions.filter(tx => {
      if (type !== 'all' && tx.type !== type) return false;
      if (category !== 'all' && tx.category !== category) return false;

      if (accountId !== 'all') {
        if (tx.type === 'transfer') {
          if (tx.accountId !== accountId && tx.targetAccountId !== accountId) return false;
        } else {
          if (tx.accountId !== accountId) return false;
        }
      }

      if (dateStart && tx.date < dateStart) return false;
      if (dateEnd && tx.date > dateEnd) return false;

      if (searchLower) {
        const noteMatch = (tx.note || '').toLowerCase().includes(searchLower);
        const catMatch = (tx.category || '').toLowerCase().includes(searchLower);
        if (!noteMatch && !catMatch) return false;
      }

      return true;
    });

    filtered.sort((a, b) => {
      const dCmp = b.date.localeCompare(a.date);
      if (dCmp !== 0) return dCmp;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    const countEl = document.getElementById('tx-results-count');
    const sumEl = document.getElementById('tx-results-sum');
    if (countEl) countEl.textContent = `Menampilkan ${filtered.length} transaksi`;

    let totalIn = 0;
    let totalOut = 0;
    filtered.forEach(tx => {
      if (tx.type === 'income') totalIn += tx.amount;
      if (tx.type === 'expense') totalOut += tx.amount;
    });

    if (sumEl) {
      if (type === 'income') {
        sumEl.textContent = `Total: ${formatRupiah(totalIn)}`;
        sumEl.className = 'tx-stats-sum text-success';
      } else if (type === 'expense') {
        sumEl.textContent = `Total: ${formatRupiah(totalOut)}`;
        sumEl.className = 'tx-stats-sum text-danger';
      } else {
        const net = totalIn - totalOut;
        sumEl.textContent = `Selisih: ${formatRupiah(net)}`;
        sumEl.className = `tx-stats-sum ${net >= 0 ? 'text-success' : 'text-danger'}`;
      }
    }

    const container = document.getElementById('transactions-full-list');
    if (!container) return;

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-filter"></i></div>
          <p class="empty-state-text">Tidak ada transaksi yang cocok</p>
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(tx => renderTransactionItemHTML(tx, true)).join('');
    bindTransactionItemActions(container);
  }

  function renderTransactionItemHTML(tx, showActions = true) {
    const isIncome = tx.type === 'income';
    const isExpense = tx.type === 'expense';
    const isTransfer = tx.type === 'transfer';

    let iconClass = 'fa-minus';
    let iconWrapType = 'expense';
    let sign = '-';
    let amountClass = 'text-danger';

    if (isIncome) {
      iconClass = 'fa-plus';
      iconWrapType = 'income';
      sign = '+';
      amountClass = 'text-success';
    } else if (isTransfer) {
      iconClass = 'fa-arrow-right-arrow-left';
      iconWrapType = 'transfer';
      sign = '';
      amountClass = 'text-transfer';
    }

    let metaDetail = '';
    if (isTransfer) {
      const fromAcc = AppState.accounts.find(a => a.id === tx.accountId);
      const toAcc = AppState.accounts.find(a => a.id === tx.targetAccountId);
      const fromName = fromAcc ? fromAcc.name : 'Rekening';
      const toName = toAcc ? toAcc.name : 'Tujuan';
      metaDetail = `${fromName} &rarr; ${toName}`;
    } else {
      const acc = AppState.accounts.find(a => a.id === tx.accountId);
      metaDetail = acc ? acc.name : '-';
    }

    const titleText = isTransfer ? 'Transfer Antar-Rekening' : tx.category;
    const noteText = tx.note ? ` • ${escapeHtml(tx.note)}` : '';

    const actionsHTML = showActions ? `
      <div class="tx-actions">
        <button type="button" class="tx-act-icon edit" data-action="edit-tx" data-id="${tx.id}" title="Ubah">
          <i class="fa-solid fa-pen-to-square"></i>
        </button>
        <button type="button" class="tx-act-icon del" data-action="delete-tx" data-id="${tx.id}" title="Hapus">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>
    ` : '';

    return `
      <div class="tx-item" data-tx-id="${tx.id}">
        <div class="tx-left">
          <div class="tx-icon-box ${iconWrapType}">
            <i class="fa-solid ${iconClass}"></i>
          </div>
          <div class="tx-info">
            <span class="tx-title">${escapeHtml(titleText)}</span>
            <span class="tx-meta">${formatDateIndo(tx.date)} • ${escapeHtml(metaDetail)}${noteText}</span>
          </div>
        </div>
        <div class="tx-right">
          <span class="tx-amount ${amountClass}">${sign}${formatRupiah(tx.amount)}</span>
          ${actionsHTML}
        </div>
      </div>
    `;
  }

  function bindTransactionItemActions(container) {
    container.querySelectorAll('[data-action="edit-tx"]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        openEditTxView(id);
      };
    });

    container.querySelectorAll('[data-action="delete-tx"]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-id');
        deleteTransaction(id);
      };
    });
  }

  /* ===================================================================
     11. RENDER HALAMAN 3: REKAPITULASI & DUAL CHART.JS
     =================================================================== */
  function renderRekap() {
    populateRekapYearSelect();

    const monthSel = document.getElementById('rekap-select-month');
    const yearSel = document.getElementById('rekap-select-year');

    if (monthSel) monthSel.value = String(AppState.rekapFilter.month);
    if (yearSel) yearSel.value = String(AppState.rekapFilter.year);

    monthSel.onchange = () => {
      AppState.rekapFilter.month = parseInt(monthSel.value, 10);
      updateRekapData();
    };

    yearSel.onchange = () => {
      AppState.rekapFilter.year = parseInt(yearSel.value, 10);
      updateRekapData();
    };

    updateRekapData();
  }

  function populateRekapYearSelect() {
    const yearSel = document.getElementById('rekap-select-year');
    if (!yearSel) return;

    const years = new Set([new Date().getFullYear()]);
    AppState.transactions.forEach(tx => {
      if (tx.date) {
        const y = parseInt(tx.date.split('-')[0], 10);
        if (!isNaN(y)) years.add(y);
      }
    });

    const sortedYears = Array.from(years).sort((a, b) => b - a);
    yearSel.innerHTML = sortedYears.map(y => `<option value="${y}">${y}</option>`).join('');
  }

  function updateRekapData() {
    const { month, year } = AppState.rekapFilter;

    let periodIncome = 0;
    let periodExpense = 0;
    let periodTxCount = 0;

    const categoryExpenseMap = {};

    AppState.transactions.forEach(tx => {
      if (!tx.date) return;
      const parts = tx.date.split('-');
      const txYear = parseInt(parts[0], 10);
      const txMonth = parseInt(parts[1], 10) - 1;

      if (txYear === year && txMonth === month) {
        periodTxCount++;
        if (tx.type === 'income') {
          periodIncome += tx.amount;
        } else if (tx.type === 'expense') {
          periodExpense += tx.amount;
          categoryExpenseMap[tx.category] = (categoryExpenseMap[tx.category] || 0) + tx.amount;
        }
      }
    });

    const netBalance = periodIncome - periodExpense;

    const elInc = document.getElementById('rekap-total-income');
    const elExp = document.getElementById('rekap-total-expense');
    const elNet = document.getElementById('rekap-net-balance');
    const elNetIcon = document.getElementById('rekap-net-icon');
    const elCount = document.getElementById('rekap-total-tx-count');

    if (elInc) elInc.textContent = formatRupiah(periodIncome);
    if (elExp) elExp.textContent = formatRupiah(periodExpense);
    if (elCount) elCount.textContent = `${periodTxCount}`;

    if (elNet) {
      elNet.textContent = formatRupiah(netBalance);
      elNet.className = `rekap-value ${netBalance >= 0 ? 'text-success' : 'text-danger'}`;
    }
    if (elNetIcon) {
      elNetIcon.className = `rekap-card-icon ${netBalance >= 0 ? 'income' : 'expense'}`;
    }

    renderCategoryExpenseChart(categoryExpenseMap, periodExpense);
    renderAccountsDistributionChart();
    renderCategoryBreakdownList(categoryExpenseMap, periodExpense);
  }

  const CHART_COLORS = [
    '#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed',
    '#db2777', '#0891b2', '#ca8a04', '#4f46e5', '#059669',
    '#9333ea', '#e11d48', '#ea580c', '#65a30d', '#0284c7'
  ];

  function renderCategoryExpenseChart(catMap, totalExpense) {
    const canvas = document.getElementById('chart-category-expense');
    if (!canvas) return;

    if (AppState.charts.categoryExpense) {
      AppState.charts.categoryExpense.destroy();
      AppState.charts.categoryExpense = null;
    }

    const labels = Object.keys(catMap);
    const data = Object.values(catMap);

    if (labels.length === 0 || totalExpense === 0) {
      AppState.charts.categoryExpense = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: ['Tidak ada data'],
          datasets: [{
            data: [1],
            backgroundColor: ['#e2e8f0'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: { enabled: false }
          },
          cutout: '72%'
        }
      });
      return;
    }

    AppState.charts.categoryExpense = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
          borderWidth: 2,
          borderColor: document.body.getAttribute('data-theme') === 'dark' ? '#131b2e' : '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, font: { size: 11, family: 'Plus Jakarta Sans' }, padding: 12 }
          },
          tooltip: {
            callbacks: {
              label: function (context) {
                const val = context.raw || 0;
                const pct = totalExpense > 0 ? ((val / totalExpense) * 100).toFixed(1) : 0;
                return ` ${context.label}: ${formatRupiah(val)} (${pct}%)`;
              }
            }
          }
        },
        cutout: '68%'
      }
    });
  }

  function renderAccountsDistributionChart() {
    const canvas = document.getElementById('chart-accounts-distribution');
    if (!canvas) return;

    if (AppState.charts.accountsDistribution) {
      AppState.charts.accountsDistribution.destroy();
      AppState.charts.accountsDistribution = null;
    }

    const activeAccs = AppState.accounts.map(a => ({
      name: a.name,
      balance: Math.max(0, calculateAccountBalance(a.id))
    })).filter(a => a.balance > 0);

    const labels = activeAccs.map(a => a.name);
    const data = activeAccs.map(a => a.balance);
    const totalPosBal = data.reduce((acc, curr) => acc + curr, 0);

    if (labels.length === 0 || totalPosBal === 0) {
      AppState.charts.accountsDistribution = new Chart(canvas, {
        type: 'doughnut',
        data: {
          labels: ['Saldo Kosong'],
          datasets: [{
            data: [1],
            backgroundColor: ['#e2e8f0'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: { enabled: false }
          },
          cutout: '72%'
        }
      });
      return;
    }

    AppState.charts.accountsDistribution = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: data,
          backgroundColor: labels.map((_, i) => CHART_COLORS[(i + 4) % CHART_COLORS.length]),
          borderWidth: 2,
          borderColor: document.body.getAttribute('data-theme') === 'dark' ? '#131b2e' : '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { boxWidth: 12, font: { size: 11, family: 'Plus Jakarta Sans' }, padding: 12 }
          },
          tooltip: {
            callbacks: {
              label: function (context) {
                const val = context.raw || 0;
                const pct = totalPosBal > 0 ? ((val / totalPosBal) * 100).toFixed(1) : 0;
                return ` ${context.label}: ${formatRupiah(val)} (${pct}%)`;
              }
            }
          }
        },
        cutout: '68%'
      }
    });
  }

  function renderCategoryBreakdownList(catMap, totalExpense) {
    const listEl = document.getElementById('rekap-category-breakdown');
    if (!listEl) return;

    const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);

    if (entries.length === 0 || totalExpense === 0) {
      listEl.innerHTML = `
        <div class="empty-state" style="padding: 16px 0;">
          <p class="empty-state-text">Tidak ada pengeluaran pada periode ini</p>
        </div>
      `;
      return;
    }

    let html = '';
    entries.forEach(([cat, amount], idx) => {
      const color = CHART_COLORS[idx % CHART_COLORS.length];
      const pct = totalExpense > 0 ? ((amount / totalExpense) * 100).toFixed(1) : 0;
      html += `
        <div class="cat-breakdown-item">
          <div class="cat-breakdown-left">
            <span class="cat-dot" style="background-color: ${color};"></span>
            <span class="cat-breakdown-name">${escapeHtml(cat)}</span>
          </div>
          <div class="cat-breakdown-right">
            <span class="cat-breakdown-amount">${formatRupiah(amount)}</span>
            <span class="cat-breakdown-pct">${pct}%</span>
          </div>
        </div>
      `;
    });

    listEl.innerHTML = html;
  }

  /* ===================================================================
     12. EKSPOR LAPORAN: KHUSUS PDF (LANGSUNG UNDUH + NOTIFIKASI BUKA)
     =================================================================== */
  let isExportingPdf = false;

  function setPdfButtonLoading(loading) {
    const btn = document.getElementById('btn-export-pdf');
    if (!btn) return;
    btn.disabled = loading;
    btn.innerHTML = loading
      ? '<i class="fa-solid fa-spinner fa-spin"></i> Menyiapkan PDF...'
      : '<i class="fa-solid fa-file-pdf"></i> Unduh Laporan PDF';
  }

  function finishPdfExport() {
    isExportingPdf = false;
    setPdfButtonLoading(false);
  }

  /* Memicu unduhan langsung ke perangkat dengan nama file tertentu */
  function triggerFileDownload(url, fileName) {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 0);
  }

  /* Membuka file PDF yang sudah diunduh (tab baru / penampil PDF bawaan HP) */
  function openPdfFile(url) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 0);
  }

  function exportPdfReport() {
    if (isExportingPdf) return;
    isExportingPdf = true;
    setPdfButtonLoading(true);
    /* Beri waktu browser menampilkan status loading sebelum pembuatan PDF */
    setTimeout(runPdfExport, 60);
  }

  function runPdfExport() {
    try {
      if (typeof window.jspdf === 'undefined' || !window.jspdf.jsPDF) {
        showToast('Library PDF belum siap.', 'error');
        finishPdfExport();
        return;
      }

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

      const selMonth = AppState.rekapFilter.month;
      const selYear = AppState.rekapFilter.year;
      const monthNamesFull = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
      ];
      const periodTitle = `${monthNamesFull[selMonth]} ${selYear}`;

      const periodTxs = AppState.transactions.filter(tx => {
        const parts = tx.date.split('-');
        return parseInt(parts[0], 10) === selYear && (parseInt(parts[1], 10) - 1) === selMonth;
      }).sort((a, b) => a.date.localeCompare(b.date));

      let totalIn = 0;
      let totalOut = 0;
      const catMap = {};

      periodTxs.forEach(tx => {
        if (tx.type === 'income') totalIn += tx.amount;
        if (tx.type === 'expense') {
          totalOut += tx.amount;
          catMap[tx.category] = (catMap[tx.category] || 0) + tx.amount;
        }
      });
      const net = totalIn - totalOut;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(37, 99, 235);
      doc.text('LAPORAN KEUANGAN PRIBADI', 14, 20);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text(`Periode: ${periodTitle} | Tanggal Cetak: ${formatDateIndoFull(getLocalDateString(new Date()))}`, 14, 26);
      doc.text(`Nama Profil: ${AppState.settings.userName}`, 14, 31);

      doc.setDrawColor(226, 232, 240);
      doc.line(14, 34, 196, 34);

      const summaryRows = [
        ['Total Pemasukan', formatRupiah(totalIn)],
        ['Total Pengeluaran', formatRupiah(totalOut)],
        ['Selisih Bersih', formatRupiah(net)],
        ['Jumlah Transaksi', `${periodTxs.length}`]
      ];

      doc.autoTable({
        startY: 38,
        head: [['Komponen', 'Nilai']],
        body: summaryRows,
        theme: 'striped',
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontStyle: 'bold' },
        styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 3 }
      });

      const catRows = Object.entries(catMap).map(([cat, amt]) => {
        const pct = totalOut > 0 ? ((amt / totalOut) * 100).toFixed(1) + '%' : '0%';
        return [cat, formatRupiah(amt), pct];
      });

      let nextY = doc.lastAutoTable.finalY + 8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('Pengeluaran per Kategori', 14, nextY);

      doc.autoTable({
        startY: nextY + 3,
        head: [['Kategori', 'Total', 'Persentase']],
        body: catRows.length > 0 ? catRows : [['Tidak ada pengeluaran', '-', '-']],
        theme: 'striped',
        headStyles: { fillColor: [220, 38, 38], textColor: 255, fontStyle: 'bold' },
        styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.8 }
      });

      nextY = doc.lastAutoTable.finalY + 8;
      if (nextY > 240) {
        doc.addPage();
        nextY = 20;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('Rincian Transaksi', 14, nextY);

      const txTableRows = periodTxs.map(tx => {
        const typeLabel = tx.type === 'income' ? 'Pemasukan' : (tx.type === 'expense' ? 'Pengeluaran' : 'Transfer');
        const acc = AppState.accounts.find(a => a.id === tx.accountId);
        const accName = acc ? acc.name : '-';
        return [
          tx.date,
          typeLabel,
          tx.category,
          accName,
          tx.note || '-',
          formatRupiah(tx.amount)
        ];
      });

      doc.autoTable({
        startY: nextY + 3,
        head: [['Tanggal', 'Tipe', 'Kategori', 'Rekening', 'Catatan', 'Nominal']],
        body: txTableRows.length > 0 ? txTableRows : [['-', '-', '-', '-', 'Belum ada transaksi', '-']],
        theme: 'grid',
        headStyles: { fillColor: [71, 85, 105], textColor: 255, fontStyle: 'bold' },
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5 }
      });

      /* Nama file: Laporan Keuangan_<Nama Profil>.pdf */
      const rawName = String(AppState.settings.userName || '');
      const safeName = rawName
        .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '')
        .replace(/\s+/g, ' ')
        .trim() || 'Saya';
      const fileName = `Laporan Keuangan_${safeName}.pdf`;

      const pdfBlob = doc.output('blob');
      if (AppState.currentPdfBlobUrl) {
        URL.revokeObjectURL(AppState.currentPdfBlobUrl);
      }
      const pdfUrl = URL.createObjectURL(pdfBlob);
      AppState.currentPdfBlobUrl = pdfUrl;

      /* Langsung unduh ke perangkat */
      triggerFileDownload(pdfUrl, fileName);

      /* Browser tidak memberi sinyal "unduhan selesai" untuk file lokal,
         jadi notifikasi baru ditampilkan setelah unduhan sempat berjalan. */
      setTimeout(() => {
        finishPdfExport();
        showInteractiveToast(`${fileName} berhasil diunduh`, 'Buka', () => {
          openPdfFile(pdfUrl);
        }, 9000);
      }, 1500);

    } catch (err) {
      console.error('Gagal membuat PDF:', err);
      showToast('Terjadi kesalahan saat membuat file PDF.', 'error');
      finishPdfExport();
    }
  }

  /* ===================================================================
     13. RENDER HALAMAN 4: REKENING & NET WORTH
     =================================================================== */
  function renderRekeningPage() {
    const totalAll = calculateTotalAllBalances();
    const activeCount = AppState.accounts.length;

    const elTotal = document.getElementById('rekening-total-net-worth');
    const elCount = document.getElementById('rekening-count-active');

    if (elTotal) elTotal.textContent = formatRupiah(totalAll);
    if (elCount) elCount.textContent = `${activeCount}`;

    renderAccountsList();
  }

  function renderAccountsList() {
    const container = document.getElementById('accounts-cards-list');
    if (!container) return;

    if (AppState.accounts.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-wallet"></i></div>
          <p class="empty-state-text">Belum ada rekening</p>
        </div>
      `;
      return;
    }

    container.innerHTML = AppState.accounts.map(acc => {
      const balance = calculateAccountBalance(acc.id);
      return `
        <div class="account-card" data-acc-id="${acc.id}">
          <div class="account-top">
            <div class="account-badge-wrap">
              <span class="account-type-tag">${escapeHtml(acc.type || 'Kas')}</span>
              <h4 class="account-name">${escapeHtml(acc.name)}</h4>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-action="acc-history" data-id="${acc.id}">
              <i class="fa-solid fa-clock-rotate-left"></i> Riwayat
            </button>
          </div>
          <div class="account-balance ${balance < 0 ? 'text-danger' : ''}">${formatRupiah(balance)}</div>
          <div class="account-bottom-actions">
            <span class="input-helper" style="margin: 0;">Saldo Awal: ${formatRupiah(acc.initialBalance || 0)}</span>
            <div class="account-action-btns">
              <button type="button" class="tx-act-icon" data-action="acc-transfer" data-id="${acc.id}" title="Transfer dari Akun Ini">
                <i class="fa-solid fa-arrow-right-arrow-left"></i>
              </button>
              <button type="button" class="tx-act-icon edit" data-action="acc-edit" data-id="${acc.id}" title="Ubah Rekening">
                <i class="fa-solid fa-pen-to-square"></i>
              </button>
              <button type="button" class="tx-act-icon del" data-action="acc-delete" data-id="${acc.id}" title="Hapus Rekening">
                <i class="fa-solid fa-trash-can"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    bindAccountCardActions(container);
  }

  function bindAccountCardActions(container) {
    container.querySelectorAll('[data-action="acc-history"]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        openAccountHistoryModal(id);
      };
    });

    container.querySelectorAll('[data-action="acc-transfer"]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        openTxView('transfer', { fromId: id });
      };
    });

    container.querySelectorAll('[data-action="acc-edit"]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        openAccountModal(id);
      };
    });

    container.querySelectorAll('[data-action="acc-delete"]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-id');
        deleteAccount(id);
      };
    });
  }

  /* ===================================================================
     14. RENDER HALAMAN 5: PENGATURAN
     =================================================================== */
  function renderSettingsPage() {
    const inputName = document.getElementById('setting-user-name');
    if (inputName) inputName.value = AppState.settings.userName || 'Saya';

    document.querySelectorAll('.theme-option-btn').forEach(btn => {
      const choice = btn.getAttribute('data-theme-choice');
      if (choice === AppState.settings.theme) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const fmtSpace = document.getElementById('fmt-with-space');
    const fmtNoSpace = document.getElementById('fmt-no-space');
    if (AppState.settings.currencyFormat === 'no-space') {
      if (fmtNoSpace) fmtNoSpace.checked = true;
    } else {
      if (fmtSpace) fmtSpace.checked = true;
    }

    const statTx = document.getElementById('setting-stat-tx');
    const statAcc = document.getElementById('setting-stat-acc');
    if (statTx) statTx.textContent = `${AppState.transactions.length}`;
    if (statAcc) statAcc.textContent = `${AppState.accounts.length}`;
  }

  function applyTheme(themeName) {
    document.body.setAttribute('data-theme', themeName);
    AppState.settings.theme = themeName;
    saveDataToStorage();

    const quickThemeIcon = document.querySelector('#btn-quick-theme i');
    if (quickThemeIcon) {
      quickThemeIcon.className = themeName === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }

    if (AppState.charts.categoryExpense) {
      AppState.charts.categoryExpense.options.datasets = AppState.charts.categoryExpense.options.datasets || {};
    }
  }

  function updateUserName(newName) {
    const trimmed = (newName || '').trim();
    if (!trimmed) {
      showToast('Nama profil tidak boleh kosong.', 'error');
      return false;
    }
    AppState.settings.userName = trimmed;
    saveDataToStorage();

    const topName = document.getElementById('user-display-name');
    if (topName) topName.textContent = trimmed;

    showToast('Nama profil berhasil disimpan.', 'success');
    return true;
  }

  /* ===================================================================
     15. LOGIKA FORM CATAT (HALAMAN PENUH: PEMASUKAN, PENGELUARAN, TRANSFER)
     =================================================================== */
  let currentTxModalType = 'expense';

  function showTxView() {
    /* Tutup popup lain yang mungkin masih terbuka (mis. riwayat rekening) */
    document.querySelectorAll('.modal-overlay.active').forEach(m => closeModal(m.id));
    if (AppState.activeView !== 'view-form-transaksi') {
      AppState.prevView = AppState.activeView;
    }
    switchView('view-form-transaksi');
  }

  function closeTxView() {
    switchView(AppState.prevView && AppState.prevView !== 'view-form-transaksi' ? AppState.prevView : 'view-home');
  }

  function openTxView(defaultType = 'expense', opts = {}) {
    const form = document.getElementById('form-transaction');
    if (form) form.reset();

    const editIdEl = document.getElementById('tx-edit-id');
    if (editIdEl) editIdEl.value = '';

    const titleEl = document.getElementById('tx-view-title');
    if (titleEl) titleEl.textContent = 'Catat Transaksi';

    const btnSubmit = document.getElementById('btn-submit-tx');
    if (btnSubmit) btnSubmit.textContent = 'Simpan';

    const dateEl = document.getElementById('tx-date');
    if (dateEl) dateEl.value = getLocalDateString(new Date());

    const amountEl = document.getElementById('tx-amount');
    if (amountEl) amountEl.value = '';

    const descEl = document.getElementById('tx-desc');
    if (descEl) descEl.value = '';

    setTransactionFormType(defaultType);
    populateTransactionModalDropdowns();

    if (defaultType === 'transfer' && opts.fromId) {
      const fromSel = document.getElementById('tx-transfer-from');
      const toSel = document.getElementById('tx-transfer-to');
      if (fromSel) fromSel.value = opts.fromId;
      const other = AppState.accounts.find(a => a.id !== opts.fromId);
      if (toSel && other) toSel.value = other.id;
    }

    updateTransactionBalanceHint();
    showTxView();
  }

  function openEditTxView(txId) {
    const tx = AppState.transactions.find(t => t.id === txId);
    if (!tx) return;

    const editIdEl = document.getElementById('tx-edit-id');
    if (editIdEl) editIdEl.value = tx.id;

    const titleEl = document.getElementById('tx-view-title');
    if (titleEl) titleEl.textContent = 'Ubah Transaksi';

    const btnSubmit = document.getElementById('btn-submit-tx');
    if (btnSubmit) btnSubmit.textContent = 'Perbarui';

    const amountEl = document.getElementById('tx-amount');
    if (amountEl) amountEl.value = String(Math.round(tx.amount));

    const dateEl = document.getElementById('tx-date');
    if (dateEl) dateEl.value = tx.date;

    const descEl = document.getElementById('tx-desc');
    if (descEl) descEl.value = tx.note || '';

    setTransactionFormType(tx.type);
    populateTransactionModalDropdowns();

    if (tx.type === 'transfer') {
      const fromSel = document.getElementById('tx-transfer-from');
      const toSel = document.getElementById('tx-transfer-to');
      if (fromSel) fromSel.value = tx.accountId;
      if (toSel) toSel.value = tx.targetAccountId;
    } else {
      const catSel = document.getElementById('tx-category');
      const accSel = document.getElementById('tx-account');
      if (catSel) catSel.value = tx.category;
      if (accSel) accSel.value = tx.accountId;
    }

    updateTransactionBalanceHint();
    showTxView();
  }

  function setTransactionFormType(type) {
    currentTxModalType = type;

    document.querySelectorAll('.tx-tab-btn').forEach(btn => {
      if (btn.getAttribute('data-tx-type') === type) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    const normalFields = document.getElementById('tx-normal-fields');
    const transferFields = document.getElementById('tx-transfer-fields');

    if (type === 'transfer') {
      if (normalFields) normalFields.style.display = 'none';
      if (transferFields) transferFields.style.display = 'block';
    } else {
      if (normalFields) normalFields.style.display = 'block';
      if (transferFields) transferFields.style.display = 'none';
    }

    populateTransactionCategories(type);
  }

  function populateTransactionCategories(type) {
    const catSelect = document.getElementById('tx-category');
    if (!catSelect) return;

    const catList = type === 'income' ? AppState.categories.income : AppState.categories.expense;
    if (!Array.isArray(catList) || catList.length === 0) {
      catSelect.innerHTML = '<option value="Lainnya">Lainnya</option>';
      return;
    }

    catSelect.innerHTML = catList.map(c => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
  }

  function populateTransactionModalDropdowns() {
    const accSelect = document.getElementById('tx-account');
    if (accSelect) {
      if (!Array.isArray(AppState.accounts) || AppState.accounts.length === 0) {
        AppState.accounts = JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS));
      }
      accSelect.innerHTML = AppState.accounts.map(a => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('');
    }

    const fromSelect = document.getElementById('tx-transfer-from');
    const toSelect = document.getElementById('tx-transfer-to');

    if (fromSelect && toSelect) {
      const optionsHtml = AppState.accounts.map(a => `<option value="${a.id}">${escapeHtml(a.name)}</option>`).join('');
      fromSelect.innerHTML = optionsHtml;
      toSelect.innerHTML = optionsHtml;

      if (AppState.accounts.length > 1) {
        toSelect.selectedIndex = 1;
      }
    }
  }

  function updateTransactionBalanceHint() {
    if (currentTxModalType === 'transfer') {
      const fromSel = document.getElementById('tx-transfer-from');
      const hint = document.getElementById('tx-from-balance-hint');
      if (fromSel && hint) {
        const bal = calculateAccountBalance(fromSel.value);
        hint.textContent = `Saldo: ${formatRupiah(bal)}`;
      }
    } else {
      const accSel = document.getElementById('tx-account');
      const hint = document.getElementById('tx-source-balance-hint');
      if (accSel && hint) {
        const bal = calculateAccountBalance(accSel.value);
        hint.textContent = `Saldo: ${formatRupiah(bal)}`;
      }
    }
  }

  function handleSaveTransaction(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const editId = (document.getElementById('tx-edit-id')?.value || '').trim();
    const amountVal = parseMoneyInput('tx-amount');
    const dateVal = document.getElementById('tx-date')?.value || getLocalDateString(new Date());
    const noteVal = (document.getElementById('tx-desc')?.value || '').trim();

    if (isNaN(amountVal) || amountVal <= 0) {
      showToast('Nominal harus berupa angka lebih dari 0.', 'error');
      const amountField = document.getElementById('tx-amount');
      if (amountField) amountField.focus();
      return;
    }

    let sourceAccountId = '';
    let targetAccountId = null;
    let categoryName = '';

    if (currentTxModalType === 'transfer') {
      sourceAccountId = document.getElementById('tx-transfer-from')?.value;
      targetAccountId = document.getElementById('tx-transfer-to')?.value;
      categoryName = 'Transfer';

      if (!sourceAccountId || !targetAccountId) {
        showToast('Rekening asal dan tujuan wajib dipilih.', 'error');
        return;
      }

      if (sourceAccountId === targetAccountId) {
        showToast('Rekening asal dan tujuan tidak boleh sama.', 'error');
        return;
      }

      const availableBal = calculateAccountBalance(sourceAccountId) + (editId ? getExcludedTxAmount(editId, sourceAccountId) : 0);
      if (amountVal > availableBal) {
        showToast(`Saldo rekening asal tidak mencukupi (Tersedia: ${formatRupiah(availableBal)}).`, 'error');
        return;
      }
    } else {
      sourceAccountId = document.getElementById('tx-account')?.value;
      categoryName = document.getElementById('tx-category')?.value;

      if (!sourceAccountId && AppState.accounts.length > 0) {
        sourceAccountId = AppState.accounts[0].id;
      }

      if (!categoryName) {
        const catList = currentTxModalType === 'income' ? AppState.categories.income : AppState.categories.expense;
        categoryName = (catList && catList[0]) ? catList[0].name : 'Lainnya';
      }

      if (!sourceAccountId) {
        showToast('Rekening wajib dipilih.', 'error');
        return;
      }
    }

    if (editId) {
      const idx = AppState.transactions.findIndex(t => t.id === editId);
      if (idx !== -1) {
        AppState.transactions[idx] = {
          ...AppState.transactions[idx],
          type: currentTxModalType,
          amount: amountVal,
          date: dateVal,
          category: categoryName,
          accountId: sourceAccountId,
          targetAccountId: targetAccountId,
          note: noteVal,
          updatedAt: new Date().toISOString()
        };
        showToast('Transaksi berhasil diperbarui.', 'success');
      }
    } else {
      const newTx = {
        id: generateUUID(),
        type: currentTxModalType,
        amount: amountVal,
        date: dateVal,
        category: categoryName,
        accountId: sourceAccountId,
        targetAccountId: targetAccountId,
        note: noteVal,
        createdAt: new Date().toISOString()
      };
      AppState.transactions.unshift(newTx);
      
      const typeLabel = currentTxModalType === 'income' ? 'Pemasukan' : (currentTxModalType === 'expense' ? 'Pengeluaran' : 'Transfer');
      showToast(`${typeLabel} berhasil dicatat.`, 'success');
    }

    saveDataToStorage();
    closeTxView();
  }

  function getExcludedTxAmount(txId, accountId) {
    const tx = AppState.transactions.find(t => t.id === txId);
    if (!tx) return 0;
    if (tx.type === 'expense' && tx.accountId === accountId) return tx.amount;
    if (tx.type === 'transfer' && tx.accountId === accountId) return tx.amount;
    if (tx.type === 'income' && tx.accountId === accountId) return -tx.amount;
    return 0;
  }

  function deleteTransaction(txId) {
    const tx = AppState.transactions.find(t => t.id === txId);
    if (!tx) return;

    showConfirmDialog({
      title: 'Hapus Transaksi',
      message: `Hapus transaksi ${escapeHtml(tx.category)} senilai ${formatRupiah(tx.amount)}?`,
      onConfirm: () => {
        AppState.transactions = AppState.transactions.filter(t => t.id !== txId);
        saveDataToStorage();
        showToast('Transaksi berhasil dihapus.', 'info');
        refreshCurrentView();
      }
    });
  }

  /* ===================================================================
     17. LOGIKA MODAL REKENING (TAMBAH & EDIT)
     =================================================================== */
  function openAccountModal(accountId = null) {
    const form = document.getElementById('form-account');
    if (form) form.reset();

    const titleEl = document.getElementById('modal-account-title');
    const editIdEl = document.getElementById('account-edit-id');
    const initBalGroup = document.getElementById('group-initial-balance');

    if (accountId) {
      const acc = AppState.accounts.find(a => a.id === accountId);
      if (!acc) return;

      if (titleEl) titleEl.textContent = 'Ubah Rekening';
      if (editIdEl) editIdEl.value = acc.id;
      document.getElementById('acc-name').value = acc.name;
      document.getElementById('acc-type').value = acc.type || 'Bank';
      document.getElementById('acc-initial-balance').value = acc.initialBalance ? String(Math.round(acc.initialBalance)) : '';
      if (initBalGroup) initBalGroup.style.display = 'block';
    } else {
      if (titleEl) titleEl.textContent = 'Tambah Rekening';
      if (editIdEl) editIdEl.value = '';
      document.getElementById('acc-initial-balance').value = '';
      if (initBalGroup) initBalGroup.style.display = 'block';
    }

    openModal('modal-account');
  }

  function handleSaveAccount(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const editId = (document.getElementById('account-edit-id')?.value || '').trim();
    const nameVal = (document.getElementById('acc-name')?.value || '').trim();
    const typeVal = document.getElementById('acc-type')?.value || 'Bank';
    const initBalVal = parseMoneyInput('acc-initial-balance') || 0;

    if (!nameVal) {
      showToast('Nama rekening wajib diisi.', 'error');
      return;
    }

    const isDuplicate = AppState.accounts.some(a => a.name.toLowerCase() === nameVal.toLowerCase() && a.id !== editId);
    if (isDuplicate) {
      showToast('Nama rekening sudah terdaftar.', 'error');
      return;
    }

    if (editId) {
      const idx = AppState.accounts.findIndex(a => a.id === editId);
      if (idx !== -1) {
        AppState.accounts[idx] = {
          ...AppState.accounts[idx],
          name: nameVal,
          type: typeVal,
          initialBalance: initBalVal,
          updatedAt: new Date().toISOString()
        };
        showToast('Rekening berhasil diperbarui.', 'success');
      }
    } else {
      const newAcc = {
        id: generateUUID(),
        name: nameVal,
        type: typeVal,
        initialBalance: initBalVal,
        createdAt: new Date().toISOString()
      };
      AppState.accounts.push(newAcc);
      showToast('Rekening baru berhasil dibuat.', 'success');
    }

    saveDataToStorage();
    closeModal('modal-account');
    refreshCurrentView();
  }

  function deleteAccount(accountId) {
    const acc = AppState.accounts.find(a => a.id === accountId);
    if (!acc) return;

    if (AppState.accounts.length <= 1) {
      showToast('Minimal harus ada satu rekening aktif.', 'error');
      return;
    }

    const hasTxs = AppState.transactions.some(t => t.accountId === accountId || t.targetAccountId === accountId);
    if (hasTxs) {
      showConfirmDialog({
        title: 'Hapus Rekening',
        message: `Rekening "${escapeHtml(acc.name)}" memiliki transaksi terkait. Hapus rekening beserta seluruh transaksinya?`,
        onConfirm: () => {
          AppState.transactions = AppState.transactions.filter(t => t.accountId !== accountId && t.targetAccountId !== accountId);
          AppState.accounts = AppState.accounts.filter(a => a.id !== accountId);
          saveDataToStorage();
          showToast('Rekening dan transaksinya telah dihapus.', 'info');
          refreshCurrentView();
        }
      });
      return;
    }

    showConfirmDialog({
      title: 'Hapus Rekening',
      message: `Hapus rekening "${escapeHtml(acc.name)}"?`,
      onConfirm: () => {
        AppState.accounts = AppState.accounts.filter(a => a.id !== accountId);
        saveDataToStorage();
        showToast('Rekening berhasil dihapus.', 'info');
        refreshCurrentView();
      }
    });
  }

  function openAccountHistoryModal(accountId) {
    const acc = AppState.accounts.find(a => a.id === accountId);
    if (!acc) return;

    const titleEl = document.getElementById('account-history-title');
    const balEl = document.getElementById('account-history-balance');
    const listEl = document.getElementById('account-history-list');

    if (titleEl) titleEl.textContent = `Riwayat: ${acc.name}`;
    if (balEl) balEl.textContent = formatRupiah(calculateAccountBalance(acc.id));

    const relatedTxs = AppState.transactions.filter(t => t.accountId === acc.id || t.targetAccountId === acc.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    if (relatedTxs.length === 0) {
      listEl.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i class="fa-solid fa-receipt"></i></div>
          <p class="empty-state-text">Belum ada transaksi pada rekening ini</p>
        </div>
      `;
    } else {
      listEl.innerHTML = relatedTxs.map(tx => renderTransactionItemHTML(tx, false)).join('');
    }

    openModal('modal-account-history');
  }

  /* ===================================================================
     18. LOGIKA KELOLA KATEGORI (CUSTOM CATEGORIES)
     =================================================================== */
  let activeCatTab = 'expense';

  function openCategoryManagementModal() {
    renderCategoryManagementList();
    openModal('modal-category-management');
  }

  function renderCategoryManagementList() {
    const container = document.getElementById('category-items-list');
    if (!container) return;

    const list = activeCatTab === 'income' ? AppState.categories.income : AppState.categories.expense;

    container.innerHTML = (list || []).map(c => `
      <div class="category-row-item">
        <span>${escapeHtml(c.name)} ${c.isDefault ? '' : '<span class="cat-badge-custom">Kustom</span>'}</span>
        ${c.isDefault ? '' : `
          <button type="button" class="tx-act-icon del" data-action="delete-cat" data-id="${c.id}" data-type="${activeCatTab}" title="Hapus">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        `}
      </div>
    `).join('');

    container.querySelectorAll('[data-action="delete-cat"]').forEach(btn => {
      btn.onclick = () => {
        const catId = btn.getAttribute('data-id');
        const catType = btn.getAttribute('data-type');
        handleDeleteCategory(catId, catType);
      };
    });
  }

  function handleAddCategory(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const nameInput = document.getElementById('cat-new-name');
    const nameVal = (nameInput?.value || '').trim();
    const typeRadios = document.getElementsByName('cat-new-type');

    let typeVal = 'expense';
    for (const r of typeRadios) {
      if (r.checked) {
        typeVal = r.value;
        break;
      }
    }

    if (!nameVal) {
      showToast('Nama kategori tidak boleh kosong.', 'error');
      return;
    }

    const catArray = typeVal === 'income' ? AppState.categories.income : AppState.categories.expense;
    const exists = catArray.some(c => c.name.toLowerCase() === nameVal.toLowerCase());

    if (exists) {
      showToast('Kategori dengan nama tersebut sudah ada.', 'error');
      return;
    }

    const newCat = {
      id: generateUUID(),
      name: nameVal,
      isDefault: false
    };

    catArray.push(newCat);
    saveDataToStorage();

    if (nameInput) nameInput.value = '';
    showToast('Kategori baru berhasil ditambahkan.', 'success');

    activeCatTab = typeVal;
    document.querySelectorAll('.cat-list-tab').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-cat-tab') === activeCatTab);
    });

    renderCategoryManagementList();
    populateTransactionCategories(currentTxModalType);
  }

  function handleDeleteCategory(catId, catType) {
    const list = catType === 'income' ? AppState.categories.income : AppState.categories.expense;
    const cat = list.find(c => c.id === catId);
    if (!cat) return;

    const inUse = AppState.transactions.some(t => t.category === cat.name);
    if (inUse) {
      showToast(`Kategori "${cat.name}" sedang digunakan dalam transaksi dan tidak dapat dihapus.`, 'error');
      return;
    }

    showConfirmDialog({
      title: 'Hapus Kategori',
      message: `Hapus kategori "${escapeHtml(cat.name)}"?`,
      onConfirm: () => {
        if (catType === 'income') {
          AppState.categories.income = AppState.categories.income.filter(c => c.id !== catId);
        } else {
          AppState.categories.expense = AppState.categories.expense.filter(c => c.id !== catId);
        }
        saveDataToStorage();
        showToast('Kategori berhasil dihapus.', 'info');
        renderCategoryManagementList();
        populateTransactionCategories(currentTxModalType);
      }
    });
  }

  /* ===================================================================
     19. RESET DATA APLIKASI
     =================================================================== */
  function triggerDataReset() {
    showConfirmDialog({
      title: 'Reset Semua Data',
      message: 'PERINGATAN: Semua transaksi, rekening, dan kategori yang telah dicatat akan dihapus secara permanen dan disetel kembali ke saldo Rp 0. Tindakan ini tidak dapat dibatalkan.',
      isDanger: true,
      onConfirm: () => {
        localStorage.removeItem(STORAGE_KEYS.ACCOUNTS);
        localStorage.removeItem(STORAGE_KEYS.TRANSACTIONS);
        localStorage.removeItem(STORAGE_KEYS.CATEGORIES);
        localStorage.removeItem(STORAGE_KEYS.SETTINGS);

        loadDataFromStorage();
        applyTheme(AppState.settings.theme);

        showToast('Seluruh data berhasil direset ke kondisi awal.', 'info');
        switchView('view-home');
      }
    });
  }

  function refreshCurrentView() {
    const active = AppState.activeView;
    if (active === 'view-home') renderHome();
    if (active === 'view-transaksi') renderTransactionsPage();
    if (active === 'view-rekap') renderRekap();
    if (active === 'view-rekening') renderRekeningPage();
    if (active === 'view-pengaturan') renderSettingsPage();
  }

  function escapeHtml(text) {
    if (!text) return '';
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  /* ===================================================================
     20. INISIALISASI EVENT LISTENERS (DENGAN DUAL SUBMIT & TOUCH STABILITY)
     =================================================================== */
  function initializeEventListeners() {
    /* Input nominal: hanya angka, tanpa memformat ulang nilai saat mengetik */
    document.querySelectorAll('[data-money]').forEach(el => {
      el.addEventListener('input', () => {
        const clean = el.value.replace(/\D/g, '');
        if (clean !== el.value) el.value = clean;
      });
    });

    /* Navigasi Bawah (5 Menu) */
    document.querySelectorAll('.bottom-nav .nav-item[data-target]').forEach(item => {
      item.addEventListener('click', () => {
        const target = item.getAttribute('data-target');
        switchView(target);
      });
    });

    /* Tombol Catat Header & FAB Bawah */
    const fabAdd = document.getElementById('fab-add-tx');
    if (fabAdd) fabAdd.onclick = () => openTxView('expense');

    const btnQuickNewTx = document.getElementById('btn-quick-new-tx');
    if (btnQuickNewTx) btnQuickNewTx.onclick = () => openTxView('expense');

    /* Tombol Pengaturan di Header Kanan Atas */
    const btnTopSettings = document.getElementById('btn-top-settings');
    if (btnTopSettings) {
      btnTopSettings.onclick = () => {
        if (AppState.activeView === 'view-pengaturan') {
          switchView('view-home');
        } else {
          switchView('view-pengaturan');
        }
      };
    }

    /* Tombol Kembali di Halaman Pengaturan */
    const btnBackSettings = document.getElementById('btn-back-from-settings');
    if (btnBackSettings) {
      btnBackSettings.onclick = () => switchView('view-home');
    }

    /* Tombol Cepat Dashboard: Pemasukan, Pengeluaran, Transfer, Rekap */
    const qIncome = document.getElementById('quick-add-income');
    if (qIncome) qIncome.onclick = () => openTxView('income');

    const qExpense = document.getElementById('quick-add-expense');
    if (qExpense) qExpense.onclick = () => openTxView('expense');

    const qTransfer = document.getElementById('quick-add-transfer');
    if (qTransfer) qTransfer.onclick = () => openTxView('transfer');

    const qRekap = document.getElementById('quick-open-rekap');
    if (qRekap) qRekap.onclick = () => switchView('view-rekap');

    /* Toggle Tema Cepat */
    const qTheme = document.getElementById('btn-quick-theme');
    if (qTheme) {
      qTheme.onclick = () => {
        const current = AppState.settings.theme;
        applyTheme(current === 'dark' ? 'blue' : 'dark');
      };
    }

    /* Ganti Nama Cepat */
    const greetingEl = document.getElementById('top-user-greeting');
    if (greetingEl) {
      greetingEl.onclick = () => {
        const input = document.getElementById('input-quick-name');
        if (input) input.value = AppState.settings.userName || '';
        openModal('modal-quick-name');
      };
    }

    const formQuickName = document.getElementById('form-quick-name');
    const btnSubmitQuickName = document.getElementById('btn-submit-quick-name');

    const submitQuickNameHandler = (e) => {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const val = document.getElementById('input-quick-name')?.value;
      if (updateUserName(val)) {
        closeModal('modal-quick-name');
      }
    };

    if (formQuickName) formQuickName.onsubmit = submitQuickNameHandler;
    if (btnSubmitQuickName) btnSubmitQuickName.onclick = submitQuickNameHandler;

    /* Interaksi Kartu Widget Home */
    const widgetMainAcc = document.getElementById('widget-main-account');
    if (widgetMainAcc) widgetMainAcc.onclick = () => switchView('view-rekening');

    const btnHomeSeeAll = document.getElementById('btn-home-see-all-tx');
    if (btnHomeSeeAll) btnHomeSeeAll.onclick = () => switchView('view-transaksi');

    const wTodayExp = document.getElementById('widget-today-expense');
    if (wTodayExp) {
      wTodayExp.onclick = () => {
        AppState.txFilters.dateStart = getLocalDateString(new Date());
        AppState.txFilters.dateEnd = getLocalDateString(new Date());
        AppState.txFilters.type = 'expense';
        switchView('view-transaksi');
      };
    }

    const wTodayInc = document.getElementById('widget-today-income');
    if (wTodayInc) {
      wTodayInc.onclick = () => {
        AppState.txFilters.dateStart = getLocalDateString(new Date());
        AppState.txFilters.dateEnd = getLocalDateString(new Date());
        AppState.txFilters.type = 'income';
        switchView('view-transaksi');
      };
    }

    const wMonthInc = document.getElementById('widget-month-income');
    if (wMonthInc) {
      wMonthInc.onclick = () => {
        AppState.txFilters.type = 'income';
        AppState.txFilters.dateStart = '';
        AppState.txFilters.dateEnd = '';
        switchView('view-transaksi');
      };
    }

    const wMonthExp = document.getElementById('widget-month-expense');
    if (wMonthExp) {
      wMonthExp.onclick = () => {
        AppState.txFilters.type = 'expense';
        AppState.txFilters.dateStart = '';
        AppState.txFilters.dateEnd = '';
        switchView('view-transaksi');
      };
    }

    /* Halaman Transaksi: Filter & Actions */
    const btnOpenCatModal = document.getElementById('btn-open-category-modal');
    if (btnOpenCatModal) btnOpenCatModal.onclick = openCategoryManagementModal;

    const btnAddTxPage = document.getElementById('btn-add-tx-page');
    if (btnAddTxPage) btnAddTxPage.onclick = () => openTxView('expense');

    document.querySelectorAll('.filter-pill').forEach(pill => {
      pill.onclick = () => {
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        AppState.txFilters.type = pill.getAttribute('data-type');
        filterAndRenderTransactions();
      };
    });

    /* Debounce Pencarian */
    let searchDebounceTimeout = null;
    const filterSearch = document.getElementById('filter-search');
    if (filterSearch) {
      filterSearch.addEventListener('input', (e) => {
        clearTimeout(searchDebounceTimeout);
        searchDebounceTimeout = setTimeout(() => {
          AppState.txFilters.search = e.target.value;
          filterAndRenderTransactions();
        }, 120);
      });
    }

    const fCategory = document.getElementById('filter-category');
    if (fCategory) {
      fCategory.addEventListener('change', (e) => {
        AppState.txFilters.category = e.target.value;
        filterAndRenderTransactions();
      });
    }

    const fAccount = document.getElementById('filter-account');
    if (fAccount) {
      fAccount.addEventListener('change', (e) => {
        AppState.txFilters.accountId = e.target.value;
        filterAndRenderTransactions();
      });
    }

    const fDateStart = document.getElementById('filter-date-start');
    if (fDateStart) {
      fDateStart.addEventListener('change', (e) => {
        AppState.txFilters.dateStart = e.target.value;
        filterAndRenderTransactions();
      });
    }

    const fDateEnd = document.getElementById('filter-date-end');
    if (fDateEnd) {
      fDateEnd.addEventListener('change', (e) => {
        AppState.txFilters.dateEnd = e.target.value;
        filterAndRenderTransactions();
      });
    }

    const btnResetFilters = document.getElementById('btn-reset-filters');
    if (btnResetFilters) {
      btnResetFilters.onclick = () => {
        AppState.txFilters = {
          type: 'all',
          category: 'all',
          accountId: 'all',
          dateStart: '',
          dateEnd: '',
          search: ''
        };
        if (filterSearch) filterSearch.value = '';
        if (fDateStart) fDateStart.value = '';
        if (fDateEnd) fDateEnd.value = '';
        document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
        const pillAll = document.querySelector('.filter-pill[data-type="all"]');
        if (pillAll) pillAll.classList.add('active');
        populateFilterDropdowns();
        filterAndRenderTransactions();
        showToast('Filter telah direset.', 'info');
      };
    }

    /* Form Catat (Halaman Penuh) */
    document.querySelectorAll('.tx-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const type = btn.getAttribute('data-tx-type');
        setTransactionFormType(type);
        updateTransactionBalanceHint();
      };
    });

    const formTx = document.getElementById('form-transaction');
    const btnSubmitTx = document.getElementById('btn-submit-tx');

    if (formTx) formTx.onsubmit = handleSaveTransaction;
    if (btnSubmitTx) btnSubmitTx.onclick = handleSaveTransaction;

    const btnBackTx = document.getElementById('btn-back-from-tx-view');
    if (btnBackTx) btnBackTx.onclick = closeTxView;

    const btnQuickManageCat = document.getElementById('btn-quick-manage-cat');
    if (btnQuickManageCat) btnQuickManageCat.onclick = openCategoryManagementModal;

    const txAcc = document.getElementById('tx-account');
    if (txAcc) txAcc.addEventListener('change', updateTransactionBalanceHint);

    const txTransFrom = document.getElementById('tx-transfer-from');
    if (txTransFrom) txTransFrom.addEventListener('change', updateTransactionBalanceHint);

    /* Halaman Rekening */
    const btnOpenTransModal = document.getElementById('btn-open-transfer-modal');
    if (btnOpenTransModal) btnOpenTransModal.onclick = () => openTxView('transfer');

    const btnAddAcc = document.getElementById('btn-add-account');
    if (btnAddAcc) btnAddAcc.onclick = () => openAccountModal(null);

    const formAcc = document.getElementById('form-account');
    const btnSubmitAcc = document.getElementById('btn-submit-account');

    if (formAcc) formAcc.onsubmit = handleSaveAccount;
    if (btnSubmitAcc) btnSubmitAcc.onclick = handleSaveAccount;

    /* Modal Kategori */
    document.querySelectorAll('.cat-list-tab').forEach(tab => {
      tab.onclick = () => {
        document.querySelectorAll('.cat-list-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        activeCatTab = tab.getAttribute('data-cat-tab');
        renderCategoryManagementList();
      };
    });

    const formAddCat = document.getElementById('form-add-category');
    const btnSaveCat = document.getElementById('btn-save-category');

    if (formAddCat) formAddCat.onsubmit = handleAddCategory;
    if (btnSaveCat) btnSaveCat.onclick = handleAddCategory;

    /* Ekspor Laporan Khusus PDF */
    const btnExpPdf = document.getElementById('btn-export-pdf');
    if (btnExpPdf) btnExpPdf.onclick = exportPdfReport;

    /* Pengaturan Profil & Tema */
    const btnSaveUserName = document.getElementById('btn-save-user-name');
    if (btnSaveUserName) {
      btnSaveUserName.onclick = () => {
        const val = document.getElementById('setting-user-name')?.value;
        updateUserName(val);
      };
    }

    document.querySelectorAll('.theme-option-btn').forEach(btn => {
      btn.onclick = () => {
        const choice = btn.getAttribute('data-theme-choice');
        document.querySelectorAll('.theme-option-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyTheme(choice);
      };
    });

    const fmtWithSpace = document.getElementById('fmt-with-space');
    if (fmtWithSpace) {
      fmtWithSpace.onchange = () => {
        AppState.settings.currencyFormat = 'with-space';
        saveDataToStorage();
        refreshCurrentView();
      };
    }

    const fmtNoSpace = document.getElementById('fmt-no-space');
    if (fmtNoSpace) {
      fmtNoSpace.onchange = () => {
        AppState.settings.currencyFormat = 'no-space';
        saveDataToStorage();
        refreshCurrentView();
      };
    }

    const btnResetData = document.getElementById('btn-trigger-reset-data');
    if (btnResetData) btnResetData.onclick = triggerDataReset;

    /* Modal Universal Dismissal */
    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.onclick = () => {
        closeModal(btn.getAttribute('data-close-modal'));
      };
    });

    /* Backdrop Touch & Keyboard Stability */
    let pointerDownTarget = null;

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('pointerdown', (e) => {
        pointerDownTarget = e.target;
      });

      overlay.addEventListener('click', (e) => {
        if (e.target === overlay && pointerDownTarget === overlay) {
          closeModal(overlay.id);
        }
        pointerDownTarget = null;
      });
    });

    /* Stop propagation pada modal-dialog agar klik pada form input tidak mengenai overlay */
    document.querySelectorAll('.modal-dialog').forEach(dialog => {
      dialog.addEventListener('click', (e) => e.stopPropagation());
      dialog.addEventListener('pointerdown', (e) => e.stopPropagation());
      dialog.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    });

    const btnConfirmProceed = document.getElementById('btn-confirm-proceed');
    if (btnConfirmProceed) {
      btnConfirmProceed.onclick = () => {
        if (typeof AppState.pendingConfirmAction === 'function') {
          AppState.pendingConfirmAction();
          AppState.pendingConfirmAction = null;
        }
        closeModal('modal-confirm');
      };
    }
  }

  /* ===================================================================
     21. STARTUP & BOOTSTRAP
     =================================================================== */
  function initApp() {
    loadDataFromStorage();
    applyTheme(AppState.settings.theme);
    initializeEventListeners();
    switchView('view-home');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }

})();
