/**
 * Sales PWA - Main Application Controller
 */
const App = {
  currentView: 'company',
  selectedStatementPartnerId: 'usha',
  editingSaleId: null,
  dashboardFilters: { dateRange: 'all', partnerId: 'all', status: 'all' },
  enteredPIN: '',
  saleFormData: {
    property: '',
    sale_date: new Date().toISOString().split('T')[0],
    seller_name: '',
    buyer_name: '',
    sale_value: '',
    total_commission: '',
    total_collected: '',
    expense_ads: '',
    expense_transport: '',
    expense_other: '',
    notes: '',
    partnerPercentages: { usha: 65.0, abdelrahman: 22.5, khodary: 12.5 }
  },

  canEditAll() {
    return Store.state.auth?.isAuthenticated && Store.state.auth?.role === 'admin';
  },
  canEditCompanyTreasury() {
    return Store.state.auth?.isAuthenticated && (Store.state.auth?.role === 'admin' || Store.state.auth?.role === 'treasury');
  },

  deferredInstallPrompt: null,

  async init() {
    await Store.init();
    if (window.SupabaseService) SupabaseService.init();
    this.applyTheme(Store.state.settings.theme || 'light');
    this.bindEvents();
    this.setupPWAInstallPrompt();
    if (!Store.state.auth.isAuthenticated) this.showLoginModal();
    else this.hideLoginModal();
    Store.subscribe(() => { this.renderHeader(); this.renderCurrentView(); this.applyRolePermissions(); });
    this.renderHeader();
    this.renderCurrentView();
    this.applyRolePermissions();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
    }
  },

  setupPWAInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredInstallPrompt = e;
      document.getElementById('btnInstallPWA')?.classList.remove('hidden');
    });
    window.addEventListener('appinstalled', () => {
      this.deferredInstallPrompt = null;
      document.getElementById('btnInstallPWA')?.classList.add('hidden');
      this.showToast('🎉 تم تثبيت تطبيق CORE SPACE SALES بنجاح!', 'success');
    });
  },

  async installPWA() {
    if (!this.deferredInstallPrompt) return;
    this.deferredInstallPrompt.prompt();
    await this.deferredInstallPrompt.userChoice;
    this.deferredInstallPrompt = null;
    document.getElementById('btnInstallPWA')?.classList.add('hidden');
  },

  async manualSyncNow() {
    if (!window.SupabaseService) return;
    this.showToast('🔄 جاري المزامنة مع السيرفر...', 'info');
    await SupabaseService.init();
    const ok = await SupabaseService.testConnection();
    const errDetail = SupabaseService.lastError ? ` (${SupabaseService.lastError})` : '';
    this.showToast(ok ? '🟢 متصل وتمت المزامنة بنجاح!' : `⚠️ تعذر الاتصال بالسيرفر${errDetail}`, ok ? 'success' : 'warning');
  },

  bindEvents() {
    document.querySelectorAll('[data-view-target]').forEach((btn) => {
      btn.addEventListener('click', (e) => this.navigateTo(e.currentTarget.getAttribute('data-view-target')));
    });
    const themeBtn = document.getElementById('btnThemeToggle');
    if (themeBtn) themeBtn.addEventListener('click', () => {
      const newTheme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
      Store.updateSettings({ theme: newTheme });
      this.applyTheme(newTheme);
    });
    const lockBtn = document.getElementById('btnLockApp');
    if (lockBtn) lockBtn.addEventListener('click', () => {
      if (confirm('هل تريد تسجيل الخروج؟')) {
        Store.logout();
        this.showLoginModal();
      }
    });
    const userSwitcher = document.getElementById('btnUserSwitcher');
    if (userSwitcher) userSwitcher.addEventListener('click', () => this.showLoginModal());
  },

  navigateTo(viewName) {
    if ((viewName === 'add-sale' || viewName === 'settings') && !this.canEditAll()) {
      this.showToast('⛔ هذه الصفحة متاحة للمدير فقط', 'warning');
      return;
    }
    this.currentView = viewName;
    document.querySelectorAll('[data-view-target]').forEach((btn) => {
      const v = btn.getAttribute('data-view-target');
      const isDesktopNav = btn.closest('nav')?.classList.contains('hidden');
      if (isDesktopNav) {
        btn.classList.toggle('nav-active', v === viewName);
        btn.classList.toggle('nav-inactive', v !== viewName);
      } else if (v !== 'add-sale') {
        btn.classList.toggle('text-[#C8553D]', v === viewName);
        btn.classList.toggle('text-stone-500', v !== viewName);
      }
    });
    document.querySelectorAll('.view-section').forEach((sec) => sec.classList.add('hidden'));
    const activeSec = document.getElementById(`view-${viewName}`);
    if (activeSec) { activeSec.classList.remove('hidden'); activeSec.classList.add('animate-fade-in'); }
    this.renderCurrentView();
    this.applyRolePermissions();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  applyRolePermissions() {
    const isAdmin = this.canEditAll();
    const canTreasury = this.canEditCompanyTreasury();
    document.querySelectorAll('.role-admin-only').forEach((el) => {
      el.classList.toggle('hidden', !isAdmin);
    });
    document.querySelectorAll('.role-treasury-only').forEach((el) => {
      el.classList.toggle('hidden', !canTreasury);
    });
  },

  renderHeader() {
    const { isAuthenticated, displayName, role, color } = Store.state.auth;
    const headerPartnerBadge = document.getElementById('headerActivePartner');
    if (headerPartnerBadge) {
      if (isAuthenticated) {
        const roleTag = role === 'admin' ? 'مدير' : role === 'treasury' ? 'تعديل الرصيد' : 'مشاهدة فقط';
        headerPartnerBadge.innerHTML = `<span class="w-2.5 h-2.5 rounded-full inline-block" style="background-color:${color || '#C8553D'};"></span><span class="font-bold">${displayName}</span><span class="text-[10px] px-1.5 py-0.5 rounded-full bg-stone-200 dark:bg-stone-700 font-bold">${roleTag}</span>`;
      } else {
        headerPartnerBadge.innerHTML = `<span class="font-bold text-stone-400">غير مسجل</span>`;
      }
    }
    const syncPill = document.getElementById('headerSyncPill');
    if (syncPill) {
      const { isOnline, isSupabaseConnected, isSyncing } = Store.state.syncStatus;
      if (isSyncing) {
        syncPill.className = 'text-xs px-2.5 py-1 rounded-full font-bold flex items-center gap-1.5 bg-amber-500/10 text-amber-600 border border-amber-500/20';
        syncPill.innerHTML = `<span class="inline-block animate-spin">🔄</span> مزامنة...`;
      } else if (isSupabaseConnected && isOnline) {
        syncPill.className = 'text-xs px-2.5 py-1 rounded-full font-bold flex items-center gap-1.5 bg-emerald-500/10 text-emerald-600 border border-emerald-500/20';
        syncPill.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> متصل بالسحابة`;
      } else {
        syncPill.className = 'text-xs px-2.5 py-1 rounded-full font-bold flex items-center gap-1.5 bg-amber-500/10 text-amber-600 border border-amber-500/20';
        syncPill.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span> وضع محلي`;
      }
    }
  },

  applyTheme(theme) {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
    if (this.currentView === 'dashboard') this.renderDashboardCharts();
  },

  renderCurrentView() {
    switch (this.currentView) {
      case 'dashboard': this.renderDashboard(); break;
      case 'company': this.renderCompanyView(); break;
      case 'add-sale': this.renderAddSaleForm(); break;
      case 'sales-list': this.renderSalesList(); break;
      case 'statement': this.renderPartnerStatement(); break;
      case 'settlements': this.renderSettlements(); break;
      case 'loans': this.renderLoansView(); break;
      case 'settings': this.renderSettings(); break;
    }
  },

  renderDashboard() {
    const sales = this.getFilteredSales();
    const partners = Store.state.partners;
    const settlements = Store.state.settlements;
    const totalCommissions = Calc.round(sales.reduce((sum, s) => sum + (Number(s.total_commission) || 0), 0));
    const totalCollected = Calc.round(sales.reduce((sum, s) => sum + (Number(s.total_collected) || 0), 0));
    const totalPending = Calc.round(sales.reduce((sum, s) => sum + (Number(s.remaining_commission) || 0), 0));
    const totalExpenses = Calc.round(sales.reduce((sum, s) => sum + (Number(s.total_expenses) || 0), 0));
    const netProfit = Calc.calculateNetProfit(totalCommissions, totalExpenses);

    document.getElementById('kpiTotalCommissions').textContent = Calc.formatEGP(totalCommissions);
    document.getElementById('kpiTotalCollected').textContent = Calc.formatEGP(totalCollected);
    document.getElementById('kpiTotalPending').textContent = Calc.formatEGP(totalPending);
    document.getElementById('kpiTotalExpenses').textContent = Calc.formatEGP(totalExpenses);
    document.getElementById('kpiNetProfit').textContent = Calc.formatEGP(netProfit);
    document.getElementById('kpiNumberOfSales').textContent = sales.length;

    const compBalEl = document.getElementById('kpiCompanyBalance');
    if (compBalEl) {
      const totalFunds = Store.state.companyFunds.reduce((s, f) => s + (Number(f.amount) || 0), 0);
      const totalDailyExp = Store.state.dailyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
      compBalEl.textContent = Calc.formatEGP(totalFunds - totalDailyExp);
    }

    const now = new Date();
    const curYear = now.getFullYear(), curMonth = now.getMonth();
    const lastMonthYear = curMonth === 0 ? curYear - 1 : curYear;
    const lastMonth = curMonth === 0 ? 11 : curMonth - 1;
    let curMonthProfit = 0, lastMonthProfit = 0;
    Store.state.sales.forEach((s) => {
      const d = new Date(s.sale_date || s.date);
      if (d.getFullYear() === curYear && d.getMonth() === curMonth) curMonthProfit += Number(s.net_profit) || 0;
      else if (d.getFullYear() === lastMonthYear && d.getMonth() === lastMonth) lastMonthProfit += Number(s.net_profit) || 0;
    });
    const mom = Calc.calculateMoMChange(curMonthProfit, lastMonthProfit);
    const momContainer = document.getElementById('kpiMoMChange');
    if (momContainer) {
      momContainer.innerHTML = `<span class="inline-flex items-center gap-1 font-bold ${mom.direction === 'up' ? 'text-emerald-600' : mom.direction === 'down' ? 'text-rose-600' : 'text-stone-500'}">${mom.direction === 'up' ? '▲' : mom.direction === 'down' ? '▼' : '•'} ${mom.pct}%</span><span class="text-xs text-stone-500 mr-1">مقارنة بالشهر السابق</span>`;
    }

    const partnersContainer = document.getElementById('dashboardPartnerCards');
    if (partnersContainer) {
      partnersContainer.innerHTML = partners.map((partner) => {
        const stmt = Calc.calculatePartnerStatement(partner.id, sales, settlements, Store.state.partnerLoans);
        return `
          <div class="card-sales p-5 flex flex-col justify-between border-t-4" style="border-top-color:${partner.color || '#C8553D'}">
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center gap-2.5">
                <div class="w-9 h-9 rounded-2xl flex items-center justify-center font-black text-white text-sm shadow-md" style="background-color:${partner.color || '#C8553D'}">${partner.name.substring(0, 1)}</div>
                <div><h4 class="font-extrabold text-base leading-tight">${partner.name}</h4><span class="text-xs text-stone-500 font-bold">النسبة: ${partner.defaultPercentage}%</span></div>
              </div>
              <button onclick="App.openPartnerStatement('${partner.id}')" class="text-xs font-bold text-[#C8553D] hover:underline">كشف الحساب ⬅</button>
            </div>
            <div class="grid grid-cols-2 gap-2 my-2 text-xs">
              <div class="p-2.5 rounded-xl bg-stone-50 dark:bg-[#1E1412]/50"><span class="text-stone-500 block">إجمالي الحصة:</span><span class="font-extrabold text-sm block mt-0.5">${Calc.formatEGP(stmt.totalEntitled)}</span></div>
              <div class="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"><span class="block opacity-80">المحصل كاش:</span><span class="font-extrabold text-sm block mt-0.5">${Calc.formatEGP(stmt.collectedShare)}</span></div>
              <div class="p-2.5 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400"><span class="block opacity-80">المعلق:</span><span class="font-extrabold text-sm block mt-0.5">${Calc.formatEGP(stmt.pendingShare)}</span></div>
              <div class="p-2.5 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-400"><span class="block opacity-80">توزيعات من الشركة:</span><span class="font-extrabold text-sm block mt-0.5">${Calc.formatEGP(stmt.paidOut)}</span></div>
            </div>
            <div class="mt-3 pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between">
              <div><span class="text-xs font-bold text-stone-500 block">إجمالي الأرباح المستلمة ✅:</span><span class="text-lg font-black text-emerald-600 dark:text-emerald-400 block">${Calc.formatEGP(stmt.totalReceived)}</span></div>
              <button onclick="App.openPartnerStatement('${partner.id}')" class="btn-outline text-xs py-1.5 px-3 rounded-xl">💼 كشف الحساب</button>
            </div>
          </div>`;
      }).join('');
    }
    this.renderDashboardCharts();
  },

  // ==========================================================================
  // COMPANY BALANCE & DAILY EXPENSES
  // ==========================================================================
  companyFilterDate: 'all',
  companyFilterCat: 'all',

  selectCompanyCardFilter(sectionKey) {
    // Clicking the already active specific filter resets back to 'all'
    if (sectionKey !== 'all' && this.companyFilterCat === sectionKey) {
      this.companyFilterCat = 'all';
    } else {
      this.companyFilterCat = sectionKey;
    }
    const sel = document.getElementById('companyFilterCatSelect');
    if (sel) sel.value = this.companyFilterCat;
    this.renderCompanyView();
  },

  toggleCompanyDrawer(type) {
    const map = {
      fund: 'drawerCompanyFund',
      expense: 'drawerDailyExpense',
      fundsList: 'drawerFundsList',
      profit: 'drawerCompanyProfit',
      compLoan: 'drawerCompanyLoan'
    };
    const targetId = map[type];
    const targetEl = document.getElementById(targetId);
    if (!targetEl) return;
    const isHidden = targetEl.classList.contains('hidden');
    this.closeCompanyDrawers();
    if (isHidden) {
      targetEl.classList.remove('hidden');
      const todayStr = new Date().toISOString().split('T')[0];
      if (type === 'profit') {
        const dt = document.getElementById('compProfitDate');
        if (dt && !dt.value) dt.value = todayStr;
        this.renderCompanyProfitCards();
      } else if (type === 'compLoan') {
        const dt = document.getElementById('compLoanDate');
        if (dt && !dt.value) dt.value = todayStr;
        this.renderCompanyLoanInputs();
      } else if (type === 'expense') {
        const catEl = document.getElementById('dailyExpCategory');
        if (catEl) this.onDailyExpCategoryChange(catEl.value);
      }
    }
  },

  closeCompanyDrawers() {
    ['drawerCompanyFund', 'drawerDailyExpense', 'drawerFundsList', 'drawerCompanyProfit', 'drawerCompanyLoan'].forEach((id) => {
      document.getElementById(id)?.classList.add('hidden');
    });
  },

  renderCompanyProfitCards() {
    const cont = document.getElementById('compProfitSplitCards');
    if (!cont) return;
    cont.innerHTML = Store.state.partners.map((p) => `
      <div class="p-3 rounded-xl bg-white dark:bg-[#241715] border border-emerald-500/25">
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <span class="font-bold text-xs">${p.name}</span>
          <div class="flex items-center gap-1 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-lg">
            <input type="number" step="0.5" min="0" max="100" id="compProfitPct_${p.id}" value="${p.defaultPercentage}"
              class="w-12 text-center bg-transparent font-black text-xs outline-none" oninput="App.recalculateCompanyProfitSplit()">
            <span class="text-xs font-bold">%</span>
          </div>
        </div>
        <div id="compProfitShare_${p.id}" class="text-sm font-black text-emerald-600">0 ج.م</div>
      </div>
    `).join('');
    this.recalculateCompanyProfitSplit();
  },

  recalculateCompanyProfitSplit() {
    const totalAmt = Calc.parseNumber(document.getElementById('compProfitAmount')?.value);
    const list = Store.state.partners.map((p) => ({
      id: p.id,
      name: p.name,
      percentage: Number(document.getElementById(`compProfitPct_${p.id}`)?.value) || 0
    }));
    const val = Calc.validatePercentages(list);
    const badge = document.getElementById('compProfitPctBadge');
    if (badge) {
      badge.className = val.isValid ? 'text-xs font-black text-emerald-600' : 'text-xs font-black text-rose-600';
      badge.textContent = val.isValid ? '✅ المجموع: 100%' : `⚠️ المجموع: ${val.sum}% (يجب أن يساوي 100%)`;
    }
    list.forEach((p) => {
      const el = document.getElementById(`compProfitShare_${p.id}`);
      if (el) el.textContent = Calc.formatEGP(Calc.round(totalAmt * (p.percentage / 100)));
    });
  },

  handleCompanyProfitPayoutSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) { this.showToast('⛔ صرف الأرباح متاح للمدير فقط', 'danger'); return; }
    const totalAmt = Calc.parseNumber(document.getElementById('compProfitAmount')?.value);
    const dt = document.getElementById('compProfitDate')?.value || new Date().toISOString().split('T')[0];
    const note = document.getElementById('compProfitNote')?.value.trim() || '';
    if (totalAmt <= 0) { this.showToast('⚠️ يرجى إدخال مبلغ صحيح', 'warning'); return; }

    const list = Store.state.partners.map((p) => ({
      id: p.id,
      name: p.name,
      percentage: Number(document.getElementById(`compProfitPct_${p.id}`)?.value) || 0
    }));
    const val = Calc.validatePercentages(list);
    if (!val.isValid) { this.showToast(`⚠️ مجموع النسب يجب أن يساوي 100% (الحالي: ${val.sum}%)`, 'warning'); return; }

    const splitSummary = list.map((p) => `${p.name} (${p.percentage}%): ${Calc.formatEGP(Calc.round(totalAmt * (p.percentage / 100)))}`).join(' | ');
    Store.addDailyExpense({
      expense_date: dt,
      category: 'profit_payout',
      title: `توزيع أرباح شركاء (${note || 'من رصيد الشركة'})`,
      amount: totalAmt,
      note: splitSummary
    });

    // Log each partner's received distribution directly into their personal statement
    list.forEach((p) => {
      const shareAmt = Calc.round(totalAmt * (p.percentage / 100));
      if (shareAmt > 0) {
        Store.addSettlement({
          partner_id: p.id,
          settlement_date: dt,
          amount: shareAmt,
          note: `توزيع أرباح${note ? ' - ' + note : ' من رصيد الشركة'} (${p.percentage}%)`
        });
      }
    });

    this.showToast(`💸 تم توزيع ${Calc.formatEGP(totalAmt)} أرباح وتسجيلها في بيانات كل شريك!`, 'success');
    document.getElementById('compProfitAmount').value = '';
    document.getElementById('compProfitNote').value = '';
    this.closeCompanyDrawers();
    this.renderCompanyView();
  },

  renderCompanyLoanInputs() {
    const cont = document.getElementById('compLoanPartnerInputs');
    if (!cont) return;
    cont.innerHTML = Store.state.partners.map((p) => `
      <div class="p-3 rounded-xl bg-white dark:bg-[#241715] border border-purple-500/20">
        <label class="block text-xs font-bold mb-1" style="color:${p.color || '#C8553D'}">سلفة لـ ${p.name}:</label>
        <div class="modern-input-wrapper">
          <input type="text" inputmode="numeric" id="compLoanAmt_${p.id}" data-partner-id="${p.id}"
            class="comp-loan-input modern-input py-1.5 font-black text-sm text-purple-700 dark:text-purple-300" placeholder="0"
            oninput="App.formatSimpleNumeric(this)">
          <span class="modern-input-currency">ج.م</span>
        </div>
      </div>
    `).join('');
  },

  handleCompanyLoanSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) { this.showToast('⛔ صرف السلف متاح للمدير فقط', 'danger'); return; }
    const dt = document.getElementById('compLoanDate')?.value || new Date().toISOString().split('T')[0];
    const note = document.getElementById('compLoanNote')?.value.trim() || '';

    const entries = [];
    document.querySelectorAll('.comp-loan-input').forEach((inp) => {
      const pId = inp.getAttribute('data-partner-id');
      const amt = Calc.parseNumber(inp.value);
      if (amt > 0) entries.push({ partnerId: pId, amount: amt });
    });

    if (entries.length === 0) {
      this.showToast('⚠️ يرجى إدخال مبلغ السلفة لشريك واحد على الأقل', 'warning');
      return;
    }

    let totalDeducted = 0;
    const names = [];
    entries.forEach((ent) => {
      const pObj = Store.state.partners.find((p) => p.id === ent.partnerId);
      const pName = pObj?.name || ent.partnerId;
      totalDeducted += ent.amount;
      names.push(`${pName}: ${Calc.formatEGP(ent.amount)}`);
      Store.addPartnerLoan({
        loan_date: dt,
        borrower_id: ent.partnerId,
        amount: ent.amount,
        lender_shares: [{ partnerId: 'company', partnerName: 'خزينة الشركة', amount: ent.amount }],
        note: note || 'سلفة من رصيد الشركة'
      });
    });

    Store.addDailyExpense({
      expense_date: dt,
      category: 'company_loan',
      title: `سلفة من الشركة (${names.join(' • ')})`,
      amount: totalDeducted,
      note: note || 'سلفة شركاء من خزينة الشركة'
    });

    this.showToast(`🤝 تم صرف ${Calc.formatEGP(totalDeducted)} سلفة من الشركة وتسجيلها على الشريك!`, 'success');
    if (document.getElementById('compLoanNote')) document.getElementById('compLoanNote').value = '';
    this.closeCompanyDrawers();
    this.renderCompanyView();
  },

  getFilteredDailyExpenses() {
    const now = new Date();
    return Store.state.dailyExpenses.filter((e) => {
      if (this.companyFilterCat !== 'all' && e.category !== this.companyFilterCat) return false;
      if (this.companyFilterDate !== 'all') {
        const d = new Date(e.expense_date);
        if (this.companyFilterDate === 'today' && (d.getDate() !== now.getDate() || d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (this.companyFilterDate === 'this_month' && (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (this.companyFilterDate === 'last_month') {
          const lm = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
          const ly = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
          if (d.getMonth() !== lm || d.getFullYear() !== ly) return false;
        }
      }
      return true;
    });
  },

  renderCompanyView() {
    const todayStr = new Date().toISOString().split('T')[0];
    const fDate = document.getElementById('compFundDate');
    const eDate = document.getElementById('dailyExpDate');
    if (fDate && !fDate.value) fDate.value = todayStr;
    if (eDate && !eDate.value) eDate.value = todayStr;

    const funds = Store.state.companyFunds;
    const allExpenses = Store.state.dailyExpenses;
    const filteredExpenses = this.getFilteredDailyExpenses();

    const totalFunds = Calc.round(funds.reduce((s, f) => s + (Number(f.amount) || 0), 0));
    const totalAllExp = Calc.round(allExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const remainingBalance = Calc.round(totalFunds - totalAllExp);

    const adsTotal = Calc.round(allExpenses.filter((e) => e.category === 'ads').reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const transTotal = Calc.round(allExpenses.filter((e) => e.category === 'transportation').reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const subsTotal = Calc.round(allExpenses.filter((e) => e.category === 'subscriptions').reduce((s, e) => s + (Number(e.amount) || 0), 0));
    const otherTotal = Calc.round(allExpenses.filter((e) => e.category === 'other').reduce((s, e) => s + (Number(e.amount) || 0), 0));

    document.getElementById('compTotalFunds').textContent = Calc.formatEGP(totalFunds);
    document.getElementById('compTotalDailyExp').textContent = Calc.formatEGP(totalAllExp);
    document.getElementById('compRemainingBalance').textContent = Calc.formatEGP(remainingBalance);
    document.getElementById('compAdsExp').textContent = Calc.formatEGP(adsTotal);
    document.getElementById('compTransExp').textContent = Calc.formatEGP(transTotal);
    const subsEl = document.getElementById('compSubsExp');
    if (subsEl) subsEl.textContent = Calc.formatEGP(subsTotal);
    document.getElementById('compOtherExp').textContent = Calc.formatEGP(otherTotal);

    const fundsListEl = document.getElementById('compFundsList');
    if (fundsListEl) {
      fundsListEl.innerHTML = funds.length === 0
        ? `<div class="text-xs text-stone-400 text-center py-3">لم يتم إضافة رصيد بعد (مثال: 7,000 ج.م)</div>`
        : funds.map((f) => `
          <div class="flex items-center justify-between p-2.5 rounded-xl bg-stone-50 dark:bg-[#1D1210] text-xs">
            <div><span class="font-bold text-emerald-600 block">${Calc.formatEGP(f.amount)}</span><span class="text-[11px] text-stone-400">${f.fund_date} ${f.note ? '• ' + f.note : ''}</span></div>
            <button onclick="App.deleteCompanyFundItem('${f.id}')" class="role-admin-only text-rose-500 hover:text-rose-700 font-bold px-2">🗑️</button>
          </div>`).join('');
    }

    // Highlight active card
    const cardMap = {
      funds: 'cardCompFunds',
      all: 'cardCompAllExp',
      ads: 'cardCompAds',
      transportation: 'cardCompTrans',
      subscriptions: 'cardCompSubs',
      other: 'cardCompOther'
    };
    Object.values(cardMap).forEach((id) => {
      document.getElementById(id)?.classList.remove('ring-2', 'ring-[#C8553D]', 'shadow-lg');
    });
    const activeCardId = cardMap[this.companyFilterCat];
    if (activeCardId) {
      document.getElementById(activeCardId)?.classList.add('ring-2', 'ring-[#C8553D]', 'shadow-lg');
    }

    const resetBtn = document.getElementById('btnResetCompFilter');
    if (resetBtn) resetBtn.classList.toggle('hidden', this.companyFilterCat === 'all');

    const titleMap = {
      all: '📋 التقرير المفصل لكل المصاريف والسحوبات من الرصيد',
      ads: '📢 المصاريف الإعلانية فقط',
      transportation: '🚗 مصاريف المواصلات فقط',
      subscriptions: '📌 الاشتراكات فقط',
      other: '🧾 المصاريف الأخرى فقط',
      profit_payout: '💸 سجل صرف أرباح الشركاء من الشركة',
      company_loan: '🤝 سجل السلف المصروفة من الشركة',
      funds: '💰 سجل إيداعات رصيد الشركة فقط'
    };
    const tableTitleEl = document.getElementById('companyTableTitle');
    if (tableTitleEl) tableTitleEl.textContent = titleMap[this.companyFilterCat] || titleMap.all;

    const thead = document.getElementById('companyTableHead');
    const tbody = document.getElementById('dailyExpensesTableBody');

    if (this.companyFilterCat === 'funds') {
      if (thead) {
        thead.innerHTML = `<tr class="border-b border-stone-200 dark:border-stone-800 text-xs text-stone-400"><th class="p-3">#</th><th class="p-3">تاريخ الإيداع</th><th class="p-3">المبلغ المودع</th><th class="p-3">البيان / المصدر</th><th class="p-3 text-center">حذف</th></tr>`;
      }
      if (tbody) {
        tbody.innerHTML = funds.length === 0
          ? `<tr><td colspan="5" class="p-8 text-center text-stone-400">لا توجد إيداعات مسجلة لرصيد الشركة</td></tr>`
          : funds.map((f, idx) => `
            <tr class="border-b border-stone-100 dark:border-stone-800 text-xs">
              <td class="p-3 text-stone-400">${idx + 1}</td>
              <td class="p-3 font-semibold">${f.fund_date}</td>
              <td class="p-3 font-black text-emerald-600 text-sm">${Calc.formatEGP(f.amount)}</td>
              <td class="p-3 text-stone-600 dark:text-stone-300">${f.note || '-'}</td>
              <td class="p-3 text-center"><button onclick="App.deleteCompanyFundItem('${f.id}')" class="role-admin-only text-rose-500 hover:text-rose-700">🗑️</button></td>
            </tr>`).join('');
      }
      this.applyRolePermissions();
      return;
    }

    if (thead) {
      thead.innerHTML = `<tr class="border-b border-stone-200 dark:border-stone-800 text-xs text-stone-400"><th class="p-3">#</th><th class="p-3">التاريخ</th><th class="p-3">البند</th><th class="p-3">اسم المصروف (بتاعة إيه)</th><th class="p-3">القيمة</th><th class="p-3">ملاحظات</th><th class="p-3 text-center">حذف</th></tr>`;
    }

    const catBadge = {
      ads: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#C8553D]/10 text-[#C8553D]">مصاريف إعلانية</span>',
      transportation: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#3EC1C9]/15 text-[#2AAAB2]">مصاريف مواصلات</span>',
      subscriptions: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-600 dark:text-purple-400">اشتراكات</span>',
      profit_payout: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-600">صرف أرباح شركاء</span>',
      company_loan: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-600">سلفة من الشركة</span>',
      other: '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600">مصاريف أخرى</span>'
    };
    if (tbody) {
      tbody.innerHTML = filteredExpenses.length === 0
        ? `<tr><td colspan="7" class="p-8 text-center text-stone-400">لا توجد مصاريف يومية مسجلة في هذا القسم</td></tr>`
        : filteredExpenses.map((e, idx) => `
          <tr class="border-b border-stone-100 dark:border-stone-800 text-xs">
            <td class="p-3 text-stone-400">${idx + 1}</td>
            <td class="p-3 font-semibold">${e.expense_date}</td>
            <td class="p-3">${catBadge[e.category] || catBadge.other}</td>
            <td class="p-3 font-black text-stone-800 dark:text-stone-100">${e.title}</td>
            <td class="p-3 font-black text-[#C8553D] text-sm">${Calc.formatEGP(e.amount)}</td>
            <td class="p-3 text-stone-500">${e.note || '-'}</td>
            <td class="p-3 text-center"><button onclick="App.deleteDailyExpenseItem('${e.id}')" class="role-admin-only text-rose-500 hover:text-rose-700">🗑️</button></td>
          </tr>`).join('');
    }
    this.applyRolePermissions();
  },

  onDailyExpCategoryChange(cat) {
    const titleWrap = document.getElementById('dailyExpTitleWrap');
    const titleInput = document.getElementById('dailyExpTitle');
    const titleLabel = document.getElementById('dailyExpTitleLabel');
    const subsBox = document.getElementById('dailyExpSubsBox');
    const needsTitle = (cat === 'other' || cat === 'subscriptions');
    if (subsBox) subsBox.classList.toggle('hidden', cat !== 'subscriptions');
    if (cat === 'subscriptions') this.renderSubscriptionChips();
    if (titleWrap) titleWrap.classList.toggle('hidden', !needsTitle);
    if (titleInput) {
      titleInput.required = needsTitle;
      if (!needsTitle) titleInput.value = '';
    }
    if (!titleInput || !titleLabel) return;
    if (cat === 'subscriptions') {
      titleLabel.innerHTML = 'اسم الاشتراك <span class="text-rose-500">*</span>';
      titleInput.placeholder = 'اختر من فوق أو اكتب اسم الاشتراك';
    } else if (cat === 'other') {
      titleLabel.innerHTML = 'اسم المصروف (بتاعة إيه؟) <span class="text-rose-500">*</span>';
      titleInput.placeholder = 'اكتب المصروف ده بتاع إيه (ضيافة، طباعة، باقة نت...)';
    }
  },

  renderSubscriptionChips() {
    const container = document.getElementById('dailyExpSubsChips');
    if (!container) return;
    container.innerHTML = (Store.state.subscriptionsPresets || []).map((sub) => `
      <button type="button" onclick="App.selectSubscriptionPreset('${sub.name.replace(/'/g, "\\'")}', ${sub.price})"
        class="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-[#241715] border border-purple-500/30 hover:border-purple-600 hover:bg-purple-500/10 transition-all flex items-center gap-1.5 shadow-sm">
        <span>${sub.name}</span>
        <span class="text-[11px] font-black text-purple-600 dark:text-purple-400">(${Calc.formatNumber(sub.price)} ج.م)</span>
      </button>
    `).join('');
  },

  selectSubscriptionPreset(name, price) {
    const titleEl = document.getElementById('dailyExpTitle');
    const amtEl = document.getElementById('dailyExpAmount');
    if (titleEl) titleEl.value = name;
    if (amtEl) {
      amtEl.value = Calc.formatNumber(price);
      this.saleFormData._dailyExpTemp = amtEl.value;
    }
  },

  toggleNewSubPresetForm() {
    document.getElementById('newSubPresetRow')?.classList.toggle('hidden');
  },

  saveNewSubPreset() {
    const nameEl = document.getElementById('newSubPresetName');
    const priceEl = document.getElementById('newSubPresetPrice');
    const name = nameEl?.value.trim();
    const price = Number(priceEl?.value) || 0;
    if (!name || price <= 0) {
      this.showToast('⚠️ يرجى كتابة اسم الاشتراك وسعره', 'warning');
      return;
    }
    const item = Store.addSubscriptionPreset(name, price);
    if (item) {
      this.renderSubscriptionChips();
      this.selectSubscriptionPreset(item.name, item.price);
      nameEl.value = '';
      priceEl.value = '';
      document.getElementById('newSubPresetRow')?.classList.add('hidden');
      this.showToast(`✅ تم حفظ "${item.name}" في قائمة الاشتراكات!`, 'success');
    }
  },

  handleAddCompanyFundSubmit(e) {
    e.preventDefault();
    if (!this.canEditCompanyTreasury()) { this.showToast('⛔ ليس لديك صلاحية التعديل', 'danger'); return; }
    const amtEl = document.getElementById('compFundAmount');
    const dateEl = document.getElementById('compFundDate');
    const noteEl = document.getElementById('compFundNote');
    const amount = Calc.parseNumber(amtEl?.value);
    if (amount <= 0) { this.showToast('⚠️ يرجى إدخال مبلغ صحيح', 'warning'); return; }
    Store.addCompanyFund({ fund_date: dateEl.value, amount, note: noteEl.value.trim() });
    this.showToast(`💰 تم إضافة ${Calc.formatEGP(amount)} إلى رصيد الشركة!`, 'success');
    amtEl.value = ''; noteEl.value = '';
    this.closeCompanyDrawers();
    this.renderCompanyView();
  },

  handleAddDailyExpenseSubmit(e) {
    e.preventDefault();
    if (!this.canEditCompanyTreasury()) { this.showToast('⛔ ليس لديك صلاحية التعديل', 'danger'); return; }
    const dateEl = document.getElementById('dailyExpDate');
    const catEl = document.getElementById('dailyExpCategory');
    const titleEl = document.getElementById('dailyExpTitle');
    const amtEl = document.getElementById('dailyExpAmount');
    const noteEl = document.getElementById('dailyExpNote');
    const amount = Calc.parseNumber(amtEl?.value);
    if (amount <= 0) { this.showToast('⚠️ يرجى إدخال قيمة المصروف', 'warning'); return; }
    const cat = catEl.value;
    const catLabels = { ads: 'مصاريف إعلانية', transportation: 'مصاريف مواصلات', subscriptions: 'اشتراكات', other: 'مصاريف أخرى' };
    const needsTitle = (cat === 'other' || cat === 'subscriptions');
    const typedTitle = titleEl?.value.trim() || '';
    if (needsTitle && !typedTitle) {
      this.showToast('⚠️ يرجى كتابة اسم المصروف أو الاشتراك', 'warning');
      return;
    }
    const finalTitle = needsTitle ? typedTitle : (catLabels[cat] || 'مصروف');
    Store.addDailyExpense({
      expense_date: dateEl.value,
      category: cat,
      title: finalTitle,
      amount,
      note: noteEl.value.trim()
    });
    this.showToast(`✅ تم تسجيل المصروف (${Calc.formatEGP(amount)}) وخصمه من رصيد الشركة`, 'success');
    titleEl.value = ''; amtEl.value = ''; noteEl.value = '';
    this.closeCompanyDrawers();
    this.renderCompanyView();
  },

  deleteCompanyFundItem(id) {
    if (!this.canEditAll()) { this.showToast('⛔ الحذف متاح للمدير فقط', 'danger'); return; }
    if (confirm('هل أنت متأكد من حذف هذا الإيداع من رصيد الشركة؟')) {
      Store.deleteCompanyFund(id);
      this.renderCompanyView();
    }
  },

  deleteDailyExpenseItem(id) {
    if (!this.canEditAll()) { this.showToast('⛔ الحذف متاح للمدير فقط', 'danger'); return; }
    if (confirm('هل أنت متأكد من حذف هذا المصروف اليومي؟')) {
      Store.deleteDailyExpense(id);
      this.renderCompanyView();
    }
  },

  exportCompanyExcel() {
    if (window.ExportService) {
      ExportService.exportCompanyReportToExcel(Store.state.companyFunds, this.getFilteredDailyExpenses());
    }
  },

  exportCompanyPDF() {
    if (window.ExportService) {
      const totalFunds = Calc.round(Store.state.companyFunds.reduce((s, f) => s + (Number(f.amount) || 0), 0));
      const totalExpenses = Calc.round(Store.state.dailyExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0));
      ExportService.exportCompanyReportPDF(
        { totalFunds, totalExpenses, remainingBalance: Calc.round(totalFunds - totalExpenses) },
        this.getFilteredDailyExpenses(),
        Store.state.companyFunds
      );
    }
  },

  renderDashboardCharts() {
    if (window.ChartsService) ChartsService.renderAll(this.getFilteredSales(), Store.state.partners);
  },

  getFilteredSales() {
    const { dateRange, partnerId, status } = this.dashboardFilters;
    const now = new Date();
    return Store.state.sales.filter((sale) => {
      if (status !== 'all' && sale.status !== status) return false;
      if (partnerId !== 'all' && !(sale.shares || []).some((sh) => (sh.partnerId === partnerId || sh.partner_id === partnerId) && sh.percentage > 0)) return false;
      if (dateRange !== 'all') {
        const d = new Date(sale.sale_date || sale.date);
        if (dateRange === 'today' && (d.getDate() !== now.getDate() || d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (dateRange === 'this_month' && (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (dateRange === 'last_month') {
          const lm = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
          const ly = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
          if (d.getMonth() !== lm || d.getFullYear() !== ly) return false;
        }
      }
      return true;
    });
  },

  onDashboardFilterChange(filterKey, value) {
    this.dashboardFilters[filterKey] = value;
    this.renderDashboard();
  },

  renderAddSaleForm(saleToEdit = null) {
    const container = document.getElementById('addSaleFormContainer');
    if (!container) return;
    if (saleToEdit) {
      this.editingSaleId = saleToEdit.id;
      this.saleFormData = {
        property: saleToEdit.property || '',
        sale_date: saleToEdit.sale_date || saleToEdit.date || new Date().toISOString().split('T')[0],
        seller_name: saleToEdit.seller_name || saleToEdit.client_name || '',
        buyer_name: saleToEdit.buyer_name || '',
        sale_value: saleToEdit.sale_value ? Calc.formatNumber(saleToEdit.sale_value) : '',
        total_commission: saleToEdit.total_commission ? Calc.formatNumber(saleToEdit.total_commission) : '',
        total_collected: saleToEdit.total_collected ? Calc.formatNumber(saleToEdit.total_collected) : '',
        include_charity: Number(saleToEdit.expense_ads) > 0,
        company_feed: saleToEdit.expense_transport ? Calc.formatNumber(saleToEdit.expense_transport) : '',
        other_expenses: [{ name: '', amount: saleToEdit.expense_other ? Calc.formatNumber(saleToEdit.expense_other) : '' }],
        notes: saleToEdit.notes || '',
        partnerPercentages: {}
      };
      (saleToEdit.shares || []).forEach((sh) => { this.saleFormData.partnerPercentages[sh.partnerId || sh.partner_id] = sh.percentage; });
    } else {
      this.editingSaleId = null;
      this.saleFormData = {
        property: '', sale_date: new Date().toISOString().split('T')[0],
        seller_name: '', buyer_name: '', sale_value: '',
        total_commission: '', total_collected: '',
        include_charity: true,
        company_feed: '', other_expenses: [{ name: '', amount: '' }], notes: '',
        partnerPercentages: {}
      };
      Store.state.partners.forEach((p) => { this.saleFormData.partnerPercentages[p.id] = p.defaultPercentage; });
    }
    this.handoverCustomEdited = false;
    this.handoverAmounts = {};
    this.renderSingleUnifiedSaleForm();
    this.renderSaleOtherExpensesList();
    this.recalculateSaleForm();
  },

  renderSaleOtherExpensesList() {
    const listEl = document.getElementById('saleOtherExpensesList');
    if (!listEl) return;
    const rows = this.saleFormData.other_expenses || [];
    listEl.innerHTML = rows.map((row, idx) => `
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
        <div class="sm:col-span-7">
          <input type="text" class="modern-input py-2 text-xs" placeholder="مثال: شراء كرسي للمكتب / عمولة وسيط..." value="${row.name || ''}"
            oninput="App.saleFormData.other_expenses[${idx}].name = this.value">
        </div>
        <div class="sm:col-span-4">
          <div class="modern-input-wrapper">
            <input type="text" inputmode="numeric" class="modern-input py-2 font-black text-xs text-[#C8553D]" placeholder="1,000" value="${row.amount || ''}"
              oninput="App.handleOtherExpAmountInput(this, ${idx})">
            <span class="modern-input-currency">ج.م</span>
          </div>
        </div>
        <div class="sm:col-span-1 text-center">
          <button type="button" onclick="App.removeSaleOtherExpenseRow(${idx})" class="text-rose-500 hover:text-rose-700 font-bold text-sm px-2 py-1" title="حذف">✕</button>
        </div>
      </div>
    `).join('');
  },

  addSaleOtherExpenseRow() {
    if (!this.saleFormData.other_expenses) this.saleFormData.other_expenses = [];
    this.saleFormData.other_expenses.push({ name: '', amount: '' });
    this.renderSaleOtherExpensesList();
    this.recalculateSaleForm();
  },

  removeSaleOtherExpenseRow(idx) {
    if (this.saleFormData.other_expenses.length <= 1) {
      this.saleFormData.other_expenses = [{ name: '', amount: '' }];
    } else {
      this.saleFormData.other_expenses.splice(idx, 1);
    }
    this.renderSaleOtherExpensesList();
    this.recalculateSaleForm();
  },

  handleOtherExpAmountInput(input, idx) {
    const rawVal = Calc.parseNumber(input.value);
    if (!input.value.trim()) {
      this.saleFormData.other_expenses[idx].amount = '';
      input.value = '';
    } else {
      const start = input.selectionStart, oldLen = input.value.length;
      const formatted = Calc.formatNumber(rawVal);
      input.value = formatted;
      this.saleFormData.other_expenses[idx].amount = formatted;
      try { input.setSelectionRange(Math.max(0, start + (formatted.length - oldLen)), Math.max(0, start + (formatted.length - oldLen))); } catch (e) {}
    }
    this.recalculateSaleForm();
  },

  renderSingleUnifiedSaleForm() {
    const container = document.getElementById('addSaleFormContainer');
    if (!container) return;
    container.innerHTML = `
      <form id="mainSaleForm" onsubmit="App.handleSaleFormSubmit(event)">
        <div class="card-sales p-6 sm:p-8 space-y-6 border border-[#C8553D]/15 shadow-xl bg-white dark:bg-[#241715]">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-stone-200 dark:border-stone-800">
            <div>
              <div class="flex items-center gap-2">
                <span class="w-8 h-8 rounded-xl bg-[#C8553D]/10 text-[#C8553D] flex items-center justify-center text-lg">🏢</span>
                <h3 class="text-xl font-black text-stone-800 dark:text-stone-100">${this.editingSaleId ? 'تعديل تفاصيل العملية' : 'بيانات عملية البيع والأرباح'}</h3>
              </div>
              <p class="text-xs text-stone-500 font-semibold mt-1">أدخل بيانات العملية والعمولة والمصروفات ليتم التوزيع المالي تلقائياً</p>
            </div>
            <span id="formStatusBadge" class="badge-status badge-pending">معلق</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div class="sm:col-span-8">
              <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">العقار / الوحدة / الموقع <span class="text-rose-500">*</span></label>
              <input type="text" id="inputProperty" class="modern-input" placeholder="مثال: شقة الحلو 154 - كمبوند بالم هيلز" value="${this.saleFormData.property}" required oninput="App.saleFormData.property = this.value">
            </div>
            <div class="sm:col-span-4">
              <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">تاريخ العملية <span class="text-rose-500">*</span></label>
              <input type="date" id="inputSaleDate" class="modern-input" value="${this.saleFormData.sale_date}" required onchange="App.saleFormData.sale_date = this.value">
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">اسم صاحب الشقة (البائع)</label>
              <input type="text" id="inputSellerName" class="modern-input" placeholder="اسم صاحب العقار / البائع" value="${this.saleFormData.seller_name}" oninput="App.saleFormData.seller_name = this.value">
            </div>
            <div>
              <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">اسم المشتري</label>
              <input type="text" id="inputBuyerName" class="modern-input" placeholder="اسم العميل المشتري" value="${this.saleFormData.buyer_name}" oninput="App.saleFormData.buyer_name = this.value">
            </div>
          </div>
          <div>
            <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">قيمة البيع الإجمالية للوحدة (اختياري)</label>
            <div class="modern-input-wrapper">
              <input type="text" inputmode="numeric" id="inputSaleValue" class="modern-input font-bold text-base" placeholder="مثال: 4,150,000" value="${this.saleFormData.sale_value}" oninput="App.handleNumericInput(this, 'sale_value')">
              <span class="modern-input-currency">ج.م</span>
            </div>
          </div>
          <div class="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-[#1D1210] border border-stone-200/80 dark:border-stone-800 space-y-4">
            <div class="flex items-center justify-between">
              <h4 class="text-xs font-black text-[#C8553D]">💰 العمولات والتحصيل</h4>
              <span class="text-[11px] text-stone-500 font-semibold">المتبقي يُحسب تلقائياً</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">إجمالي العمولة <span class="text-rose-500">*</span></label>
                <div class="modern-input-wrapper">
                  <input type="text" inputmode="numeric" id="inputTotalCommission" class="modern-input font-black text-base text-[#C8553D]" placeholder="100,000" value="${this.saleFormData.total_commission}" required oninput="App.handleNumericInput(this, 'total_commission'); App.recalculateSaleForm();">
                  <span class="modern-input-currency">ج.م</span>
                </div>
              </div>
              <div>
                <label class="block text-xs font-bold text-emerald-700 dark:text-emerald-400 mb-1.5">المبلغ المحصل حالياً (كاش)</label>
                <div class="modern-input-wrapper">
                  <input type="text" inputmode="numeric" id="inputTotalCollected" class="modern-input font-black text-base text-emerald-600" placeholder="20,000" value="${this.saleFormData.total_collected}" oninput="App.handleNumericInput(this, 'total_collected'); App.recalculateSaleForm();">
                  <span class="modern-input-currency">ج.م</span>
                </div>
              </div>
              <div>
                <label class="block text-xs font-bold text-amber-700 dark:text-amber-400 mb-1.5">المبلغ المتبقي (تلقائي)</label>
                <div class="modern-input-wrapper">
                  <input type="text" id="displayRemainingAmount" class="modern-input font-black text-base text-amber-600 bg-amber-500/5 cursor-not-allowed" readonly value="0">
                  <span class="modern-input-currency">ج.م</span>
                </div>
              </div>
            </div>
          </div>
          <!-- Charity 2.5% + Company Feed + Other Sale Expense -->
          <div class="p-4 sm:p-5 rounded-2xl bg-[#3EC1C9]/10 border border-[#3EC1C9]/30 space-y-4">
            <!-- Optional 2.5% Baraka & Charity Banner -->
            <div class="flex items-center justify-between flex-wrap gap-2 p-3 rounded-xl bg-white/80 dark:bg-[#241715]/80 border border-emerald-500/25">
              <label class="flex items-center gap-2.5 cursor-pointer select-none">
                <input type="checkbox" id="inputIncludeCharity" class="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                  ${this.saleFormData.include_charity !== false ? 'checked' : ''}
                  onchange="App.saleFormData.include_charity = this.checked; App.recalculateSaleForm();">
                <div>
                  <h4 class="text-xs font-black text-emerald-700 dark:text-emerald-400">🤍 خصم 2.5% بركة وصدقة (اختياري)</h4>
                  <p class="text-[11px] text-stone-500">تقدر تلغي التحديد للعمليات القديمة، المتبقي بعد التبرع: <strong id="displayAfterCharity" class="text-emerald-600">0 ج.م</strong></p>
                </div>
              </label>
              <div class="text-left">
                <span id="displayCharityCollected" class="text-sm font-black text-emerald-600 block">0 ج.م</span>
                <span id="displayCharityTotal" class="text-[10px] text-stone-400 font-bold block">من إجمالي العمولة: 0 ج.م</span>
              </div>
            </div>

            <!-- Company Feed + Multiple Other Sale Expenses -->
            <div class="space-y-3">
              <div>
                <label class="block text-xs font-bold text-[#156267] dark:text-[#4FD1D9] mb-1">🏦 تغذية رصيد الشركة (تُضاف تلقائياً)</label>
                <div class="modern-input-wrapper">
                  <input type="text" inputmode="numeric" id="inputCompanyFeed" class="modern-input font-black text-sm text-[#156267] dark:text-[#4FD1D9]" placeholder="مثال: 5,000" value="${this.saleFormData.company_feed || ''}" oninput="App.handleNumericInput(this, 'company_feed'); App.recalculateSaleForm();">
                  <span class="modern-input-currency">ج.م</span>
                </div>
              </div>

              <div class="pt-2 border-t border-[#3EC1C9]/20 space-y-2">
                <div class="flex items-center justify-between">
                  <label class="text-xs font-bold text-[#C8553D]">🪑 مصاريف أخرى للعملية (بتاعة إيه؟)</label>
                  <button type="button" onclick="App.addSaleOtherExpenseRow()" class="btn-outline text-xs py-1 px-3 border-[#C8553D]/40 text-[#C8553D]">
                    ➕ إضافة مصروف
                  </button>
                </div>
                <div id="saleOtherExpensesList" class="space-y-2"></div>
              </div>
            </div>
          </div>

          <div class="space-y-3 pt-2">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h4 class="text-xs font-black text-[#3EC1C9]">⚡️ توزيع الأرباح الفوري بين الشركاء (النسب قابلة للتعديل لهذه البيعة)</h4>
                <p class="text-[11px] text-stone-500">صافي الكاش الموزع حالياً = <span id="displayNetCashToSplit" class="font-bold text-emerald-600">0 ج.م</span> (بعد التبرع وتغذية الشركة والمصاريف)</p>
              </div>
              <div id="formPercentagesSumBadge" class="text-xs font-black px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">المجموع: 100%</div>
            </div>
            <div id="formLivePartnerCards" class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              ${Store.state.partners.map((p) => {
                const pct = this.saleFormData.partnerPercentages[p.id] !== undefined ? this.saleFormData.partnerPercentages[p.id] : p.defaultPercentage;
                return `
                  <div class="p-3.5 rounded-2xl bg-white dark:bg-[#1D1210] border border-stone-200/90 dark:border-stone-800 shadow-sm border-t-4" style="border-top-color:${p.color || '#C8553D'}">
                    <div class="flex items-center justify-between gap-2 mb-2.5">
                      <span class="font-extrabold text-sm">${p.name}</span>
                      <div class="flex items-center gap-1 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-xl border border-stone-200 dark:border-stone-700">
                        <input type="number" step="0.5" min="0" max="100" id="pctInput_${p.id}" value="${pct}"
                          class="w-12 text-center bg-transparent font-black text-xs outline-none"
                          oninput="App.onSalePartnerPctChange('${p.id}', this.value)">
                        <span class="text-xs font-black text-stone-500">%</span>
                      </div>
                    </div>
                    <div class="space-y-1.5 text-xs">
                      <div class="flex justify-between items-center py-1 px-2 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold"><span>المحصل كاش الآن:</span><span id="shareCol_${p.id}" class="text-sm font-black">0 ج.م</span></div>
                      <div class="flex justify-between items-center py-1 px-2 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold"><span>المعلق من الباقي:</span><span id="sharePen_${p.id}" class="text-sm font-black">0 ج.م</span></div>
                      <div class="flex justify-between items-center pt-1 px-1 text-stone-500"><span>إجمالي الحصة:</span><span id="shareTot_${p.id}" class="font-extrabold text-stone-800 dark:text-stone-200">0 ج.م</span></div>
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>

          <!-- Actual Cash Handover Section (Auto-detects Partner Loans) -->
          <div class="p-4 sm:p-5 rounded-2xl bg-purple-500/5 border border-purple-500/25 space-y-3">
            <div class="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h4 class="text-xs font-black text-purple-700 dark:text-purple-300">💵 تسليم الكاش الفعلي للشركاء (تلقائي حسب الحصة، أو عدّله لو حد استلف من التاني)</h4>
                <p class="text-[11px] text-stone-500 mt-0.5">لو شريك أخد أكتر من حصته، الزيادة بتتسجل تلقائياً كـ <strong>سلفة</strong> عليه لصالح الشريك اللي اتخصم منه</p>
              </div>
              <button type="button" onclick="App.resetHandoverToEntitled()" class="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white dark:bg-[#241715] border border-purple-500/30 text-purple-700 dark:text-purple-300 hover:bg-purple-500/10">
                ↺ إعادة ضبط على الحصص
              </button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              ${Store.state.partners.map((p) => `
                <div class="p-3 rounded-xl bg-white dark:bg-[#241715] border border-purple-500/20">
                  <label class="block text-xs font-bold mb-1" style="color:${p.color || '#C8553D'}">المستلم فعلاً (${p.name}):</label>
                  <div class="modern-input-wrapper">
                    <input type="text" inputmode="numeric" id="handoverInput_${p.id}" class="modern-input py-1.5 font-black text-sm" placeholder="0"
                      oninput="App.onHandoverInputChange('${p.id}', this)">
                    <span class="modern-input-currency">ج.م</span>
                  </div>
                </div>
              `).join('')}
            </div>
            <div id="handoverPreviewBox" class="text-xs font-bold text-stone-500"></div>
          </div>
          <div>
            <label class="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1.5">ملاحظات (اختياري)</label>
            <input type="text" id="inputNotes" class="modern-input" placeholder="شروط الاتفاق، طريقة السداد..." value="${this.saleFormData.notes}" oninput="App.saleFormData.notes = this.value">
          </div>
          <div class="pt-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
            <button type="button" onclick="App.navigateTo('sales-list')" class="btn-outline text-xs">إلغاء والعودة</button>
            <button type="submit" id="btnApproveSale" class="btn-accent text-sm px-8 py-3"><span>✨</span><span>${this.editingSaleId ? 'حفظ تعديلات العملية' : 'اعتماد وحفظ العملية (Approve)'}</span></button>
          </div>
        </div>
      </form>`;
  },

  handleNumericInput(input, formFieldKey) {
    const rawVal = Calc.parseNumber(input.value);
    if (!input.value.trim()) { this.saleFormData[formFieldKey] = ''; input.value = ''; return; }
    const start = input.selectionStart, oldLength = input.value.length;
    const formatted = Calc.formatNumber(rawVal);
    input.value = formatted;
    this.saleFormData[formFieldKey] = formatted;
    const newPos = Math.max(0, start + (formatted.length - oldLength));
    try { input.setSelectionRange(newPos, newPos); } catch (e) {}
  },

  onSalePartnerPctChange(partnerId, val) {
    this.saleFormData.partnerPercentages[partnerId] = Number(val) || 0;
    this.recalculateSaleForm();
  },

  recalculateSaleForm() {
    const totalComm = Calc.parseNumber(this.saleFormData.total_commission);
    const totalColl = Calc.parseNumber(this.saleFormData.total_collected);
    const companyFeed = Calc.parseNumber(this.saleFormData.company_feed);
    const otherExp = Calc.round((this.saleFormData.other_expenses || []).reduce((s, r) => s + Calc.parseNumber(r.amount), 0));

    // Optional 2.5% Baraka & Charity deduction
    const useCharity = this.saleFormData.include_charity !== false;
    const charityCollected = useCharity ? Calc.round(totalColl * 0.025) : 0;
    const charityTotal = useCharity ? Calc.round(totalComm * 0.025) : 0;
    const afterCharityCollected = Math.max(0, Calc.round(totalColl - charityCollected));

    const totalExpensesCollected = Calc.round(charityCollected + companyFeed + otherExp);
    const totalExpensesOverall = Calc.round(charityTotal + companyFeed + otherExp);

    const remaining = Calc.calculateRemaining(totalComm, totalColl);
    const netCashToSplit = Math.max(0, Calc.round(afterCharityCollected - companyFeed - otherExp));
    const status = Calc.determineStatus(totalComm, totalColl);

    const elRem = document.getElementById('displayRemainingAmount');
    if (elRem) elRem.value = Calc.formatNumber(remaining);
    const elCharCol = document.getElementById('displayCharityCollected');
    if (elCharCol) elCharCol.textContent = Calc.formatEGP(charityCollected);
    const elCharTot = document.getElementById('displayCharityTotal');
    if (elCharTot) elCharTot.textContent = `من إجمالي العمولة: ${Calc.formatEGP(charityTotal)}`;
    const elAfterChar = document.getElementById('displayAfterCharity');
    if (elAfterChar) elAfterChar.textContent = Calc.formatEGP(afterCharityCollected);
    const elNetCash = document.getElementById('displayNetCashToSplit');
    if (elNetCash) elNetCash.textContent = Calc.formatEGP(netCashToSplit);

    const badge = document.getElementById('formStatusBadge');
    if (badge) {
      badge.className = `badge-status badge-${status}`;
      badge.textContent = status === 'fully_collected' ? '✅ محصل بالكامل' : status === 'partial' ? '🟡 محصل جزئياً' : '🟠 معلق';
    }

    const partners = Store.state.partners.map((p) => ({
      id: p.id,
      name: p.name,
      percentage: this.saleFormData.partnerPercentages[p.id] !== undefined ? Number(this.saleFormData.partnerPercentages[p.id]) || 0 : p.defaultPercentage
    }));

    const val = Calc.validatePercentages(partners);
    const sumBadge = document.getElementById('formPercentagesSumBadge');
    if (sumBadge) {
      if (val.isValid) {
        sumBadge.className = 'text-xs font-black px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20';
        sumBadge.textContent = 'المجموع: 100% (صحيح)';
      } else {
        sumBadge.className = 'text-xs font-black px-3 py-1 rounded-full bg-rose-500/15 text-rose-600 border border-rose-500/30';
        sumBadge.textContent = `المجموع: ${val.sum}% (يجب أن يساوي 100%)`;
      }
    }

    // Calculate shares using exact cash-after-charity-and-deductions
    const netProfitTotal = Calc.calculateNetProfit(totalComm, totalExpensesOverall);
    const uncoveredFromCash = Math.max(0, Calc.round(totalExpensesCollected - totalColl));
    const remainingCharity = useCharity ? Calc.round(remaining * 0.025) : 0;
    const netPendingAvailable = Math.max(0, Calc.round(remaining - remainingCharity - uncoveredFromCash));

    partners.forEach((p) => {
      const pct = (Number(p.percentage) || 0) / 100;
      const colShare = Calc.round(netCashToSplit * pct);
      const penShare = Calc.round(netPendingAvailable * pct);
      const totShare = Calc.round(netProfitTotal * pct);
      const elCol = document.getElementById(`shareCol_${p.id}`);
      const elPen = document.getElementById(`sharePen_${p.id}`);
      const elTot = document.getElementById(`shareTot_${p.id}`);
      if (elCol) elCol.textContent = Calc.formatEGP(colShare);
      if (elPen) elPen.textContent = Calc.formatEGP(penShare);
      if (elTot) elTot.textContent = Calc.formatEGP(totShare);

      if (!this.handoverCustomEdited) {
        this.handoverAmounts[p.id] = colShare;
        const hInp = document.getElementById(`handoverInput_${p.id}`);
        if (hInp) hInp.value = colShare > 0 ? Calc.formatNumber(colShare) : '0';
      }
    });
    this.recalculateHandoverLoans(netCashToSplit, partners);
  },

  resetHandoverToEntitled() {
    this.handoverCustomEdited = false;
    this.recalculateSaleForm();
  },

  onHandoverInputChange(partnerId, input) {
    this.handoverCustomEdited = true;
    const rawVal = Calc.parseNumber(input.value);
    if (!input.value.trim()) {
      this.handoverAmounts[partnerId] = 0;
      input.value = '';
    } else {
      const formatted = Calc.formatNumber(rawVal);
      input.value = formatted;
      this.handoverAmounts[partnerId] = rawVal;
    }
    const totalColl = Calc.parseNumber(this.saleFormData.total_collected);
    const companyFeed = Calc.parseNumber(this.saleFormData.company_feed);
    const otherExp = Calc.round((this.saleFormData.other_expenses || []).reduce((s, r) => s + Calc.parseNumber(r.amount), 0));
    const charityCollected = Calc.round(totalColl * 0.025);
    const netCashToSplit = Math.max(0, Calc.round(totalColl - charityCollected - companyFeed - otherExp));
    const partners = Store.state.partners.map((p) => ({
      id: p.id,
      name: p.name,
      percentage: this.saleFormData.partnerPercentages[p.id] !== undefined ? Number(this.saleFormData.partnerPercentages[p.id]) || 0 : p.defaultPercentage
    }));
    this.recalculateHandoverLoans(netCashToSplit, partners);
  },

  computeHandoverLoans(netCashToSplit, partners) {
    let totalHanded = 0;
    const borrowers = [];
    const lenders = [];

    partners.forEach((p) => {
      const pct = (Number(p.percentage) || 0) / 100;
      const entitled = Calc.round(netCashToSplit * pct);
      const taken = Calc.round(this.handoverAmounts[p.id] !== undefined ? this.handoverAmounts[p.id] : entitled);
      totalHanded += taken;
      const diff = Calc.round(taken - entitled);
      if (diff > 0.5) borrowers.push({ partnerId: p.id, partnerName: p.name, amount: diff });
      else if (diff < -0.5) lenders.push({ partnerId: p.id, partnerName: p.name, amount: Math.abs(diff) });
    });

    totalHanded = Calc.round(totalHanded);
    const sumValid = Math.abs(totalHanded - netCashToSplit) < 1;

    const loans = [];
    if (sumValid && borrowers.length > 0 && lenders.length > 0) {
      const totalLent = lenders.reduce((s, l) => s + l.amount, 0);
      borrowers.forEach((b) => {
        const lenderShares = lenders.map((l) => ({
          partnerId: l.partnerId,
          partnerName: l.partnerName,
          amount: Calc.round(b.amount * (l.amount / totalLent))
        })).filter((ls) => ls.amount > 0);
        loans.push({ borrower_id: b.partnerId, borrower_name: b.partnerName, amount: b.amount, lender_shares: lenderShares });
      });
    }
    return { totalHanded, sumValid, loans };
  },

  recalculateHandoverLoans(netCashToSplit, partners) {
    const box = document.getElementById('handoverPreviewBox');
    if (!box) return;
    const { totalHanded, sumValid, loans } = this.computeHandoverLoans(netCashToSplit, partners);
    if (!sumValid) {
      box.innerHTML = `<span class="text-rose-600">⚠️ مجموع الكاش المستلم (${Calc.formatEGP(totalHanded)}) لا يساوي صافي الكاش الموزع (${Calc.formatEGP(netCashToSplit)})</span>`;
      return;
    }
    if (loans.length === 0) {
      box.innerHTML = `<span class="text-emerald-600">✅ كل شريك استلم حصته بالضبط (لا توجد سلف في هذه العملية).</span>`;
      return;
    }
    box.innerHTML = loans.map((ln) => {
      const fromText = ln.lender_shares.map((ls) => `${ls.partnerName}: ${Calc.formatEGP(ls.amount)}`).join(' • ');
      return `<div class="p-2.5 rounded-xl bg-purple-500/15 text-purple-800 dark:text-purple-200 mt-1">🤝 <strong>سلفة تلقائية:</strong> <strong>${ln.borrower_name}</strong> استلف <strong>${Calc.formatEGP(ln.amount)}</strong> (من ${fromText})</div>`;
    }).join('');
  },

  handleSaleFormSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) { this.showToast('⛔ ليس لديك صلاحية إضافة أو تعديل العمليات', 'danger'); return; }
    const totalComm = Calc.parseNumber(this.saleFormData.total_commission);
    if (totalComm <= 0) { this.showToast('⚠️ يرجى إدخال إجمالي العمولة المستحقة', 'warning'); return; }

    const partners = Store.state.partners.map((p) => ({
      id: p.id,
      name: p.name,
      percentage: this.saleFormData.partnerPercentages[p.id] !== undefined ? Number(this.saleFormData.partnerPercentages[p.id]) || 0 : p.defaultPercentage
    }));
    const val = Calc.validatePercentages(partners);
    if (!val.isValid) {
      this.showToast(`⚠️ مجموع نسب الشركاء يجب أن يساوي 100% (الحالي: ${val.sum}%)`, 'warning');
      return;
    }

    const totalColl = Calc.parseNumber(this.saleFormData.total_collected);
    const companyFeed = Calc.parseNumber(this.saleFormData.company_feed);
    const otherRows = this.saleFormData.other_expenses || [];
    const otherExp = Calc.round(otherRows.reduce((s, r) => s + Calc.parseNumber(r.amount), 0));
    const otherExpSummary = otherRows
      .filter((r) => Calc.parseNumber(r.amount) > 0)
      .map((r) => `${(r.name || '').trim() || 'مصروف'}: ${Calc.formatEGP(Calc.parseNumber(r.amount))}`)
      .join(' | ');

    const useCharity = this.saleFormData.include_charity !== false;
    const charityCollected = useCharity ? Calc.round(totalColl * 0.025) : 0;
    const charityTotal = useCharity ? Calc.round(totalComm * 0.025) : 0;
    const afterCharityCollected = Math.max(0, Calc.round(totalColl - charityCollected));
    const netCashToSplit = Math.max(0, Calc.round(afterCharityCollected - companyFeed - otherExp));

    const remaining = Calc.calculateRemaining(totalComm, totalColl);
    const totalExpensesCollected = Calc.round(charityCollected + companyFeed + otherExp);
    const totalExpensesOverall = Calc.round(charityTotal + companyFeed + otherExp);
    const netProfitTotal = Calc.calculateNetProfit(totalComm, totalExpensesOverall);
    const uncoveredFromCash = Math.max(0, Calc.round(totalExpensesCollected - totalColl));
    const remainingCharity = useCharity ? Calc.round(remaining * 0.025) : 0;
    const netPendingAvailable = Math.max(0, Calc.round(remaining - remainingCharity - uncoveredFromCash));

    const shares = partners.map((p) => {
      const pct = (Number(p.percentage) || 0) / 100;
      return {
        partnerId: p.id,
        partnerName: p.name,
        percentage: p.percentage,
        partnerShare: Calc.round(netProfitTotal * pct),
        collectedShare: Calc.round(netCashToSplit * pct),
        pendingShare: Calc.round(netPendingAvailable * pct)
      };
    });

    const combinedNotes = [
      this.saleFormData.notes.trim(),
      otherExpSummary ? `مصاريف إضافية (${otherExpSummary})` : ''
    ].filter(Boolean).join(' • ');

    const salePayload = {
      property: this.saleFormData.property.trim(),
      sale_date: this.saleFormData.sale_date,
      seller_name: this.saleFormData.seller_name.trim(),
      buyer_name: this.saleFormData.buyer_name.trim(),
      sale_value: Calc.parseNumber(this.saleFormData.sale_value),
      total_commission: totalComm,
      total_collected: totalColl,
      remaining_commission: remaining,
      expense_ads: charityTotal,
      expense_transport: companyFeed,
      expense_other: otherExp,
      total_expenses: totalExpensesOverall,
      net_profit: netProfitTotal,
      status: Calc.determineStatus(totalComm, totalColl),
      notes: combinedNotes,
      is_approved: true,
      shares
    };
    if (this.editingSaleId) {
      Store.updateSale(this.editingSaleId, salePayload);
      this.showToast('✅ تم حفظ تعديلات العملية بنجاح!', 'success');
    } else {
      const { sumValid, loans } = this.computeHandoverLoans(netCashToSplit, partners);
      if (this.handoverCustomEdited && !sumValid) {
        this.showToast('⚠️ مجموع الكاش المستلم فعلياً للشركاء لا يساوي صافي الكاش الموزع', 'warning');
        return;
      }
      Store.addSale(salePayload);
      if (companyFeed > 0) {
        Store.addCompanyFund({
          fund_date: salePayload.sale_date,
          amount: companyFeed,
          note: `تغذية تلقائية من عملية: ${salePayload.property}`
        });
      }
      if (loans.length > 0) {
        loans.forEach((ln) => {
          Store.addPartnerLoan({
            loan_date: salePayload.sale_date,
            borrower_id: ln.borrower_id,
            amount: ln.amount,
            lender_shares: ln.lender_shares,
            note: `سلفة تلقائية عند تسليم كاش عملية: ${salePayload.property}`
          });
        });
        this.showToast(`🎉 تم اعتماد العملية وتسجيل السلفة تلقائياً في سجل السلف!`, 'success');
      } else if (companyFeed > 0) {
        this.showToast(`🎉 تم اعتماد العملية وإضافة ${Calc.formatEGP(companyFeed)} لرصيد الشركة تلقائياً!`, 'success');
      } else {
        this.showToast('🎉 تم اعتماد عملية البيع وتوزيع الأرباح بنجاح!', 'success');
      }
      this.fireConfetti();
    }
    this.navigateTo('sales-list');
  },

  salesListSearchQuery: '',
  salesListStatusFilter: 'all',

  renderSalesList() {
    const container = document.getElementById('salesListContainer');
    if (!container) return;
    let sales = [...Store.state.sales];
    if (this.salesListSearchQuery.trim()) {
      const q = this.salesListSearchQuery.toLowerCase().trim();
      sales = sales.filter((s) => (s.property && s.property.toLowerCase().includes(q)) || (s.seller_name && s.seller_name.toLowerCase().includes(q)) || (s.buyer_name && s.buyer_name.toLowerCase().includes(q)));
    }
    if (this.salesListStatusFilter !== 'all') sales = sales.filter((s) => s.status === this.salesListStatusFilter);
    if (sales.length === 0) {
      container.innerHTML = `<div class="card-sales p-12 text-center text-stone-400 col-span-full"><div class="text-5xl mb-3">🏡</div><h3 class="text-base font-bold">لا توجد عمليات مسجلة</h3><button onclick="App.navigateTo('add-sale')" class="btn-primary mt-4 text-xs">➕ إضافة عملية جديدة</button></div>`;
      return;
    }
    container.innerHTML = sales.map((sale) => {
      const comm = Number(sale.total_commission) || 0, coll = Number(sale.total_collected) || 0;
      const pct = comm > 0 ? Math.min(100, Math.round((coll / comm) * 100)) : 0;
      const statusText = sale.status === 'fully_collected' ? '✅ محصل بالكامل' : sale.status === 'partial' ? '🟡 محصل جزئياً' : '🟠 معلق';
      return `
        <div class="card-sales p-5 flex flex-col justify-between">
          <div>
            <div class="flex items-start justify-between gap-3 mb-2">
              <div>
                <span class="text-xs text-stone-400 block">${sale.sale_date}</span>
                <h3 class="font-black text-base leading-snug">${sale.property}</h3>
                <div class="flex flex-wrap gap-2 text-xs text-stone-500 mt-1">${sale.seller_name ? `<span>صاحب الشقة: <strong>${sale.seller_name}</strong></span>` : ''}${sale.buyer_name ? `<span>• المشتري: <strong>${sale.buyer_name}</strong></span>` : ''}</div>
              </div>
              <span class="badge-status badge-${sale.status}">${statusText}</span>
            </div>
            <div class="grid grid-cols-3 gap-2 my-3 p-3 rounded-2xl bg-stone-50 dark:bg-[#1D1210] text-xs">
              <div><span class="text-stone-400 block">العمولة:</span><span class="font-black text-sm">${Calc.formatEGP(sale.total_commission)}</span></div>
              <div><span class="text-stone-400 block">المصروفات:</span><span class="font-black text-sm text-[#C8553D]">${Calc.formatEGP(sale.total_expenses)}</span></div>
              <div><span class="text-stone-400 block">الصافي:</span><span class="font-black text-sm text-emerald-600">${Calc.formatEGP(sale.net_profit)}</span></div>
            </div>
            <div class="my-3">
              <div class="flex justify-between text-xs font-bold mb-1"><span class="text-emerald-600">محصل كاش: ${Calc.formatEGP(sale.total_collected)} (${pct}%)</span><span class="text-amber-600">معلق: ${Calc.formatEGP(sale.remaining_commission)}</span></div>
              <div class="w-full h-2 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden"><div class="h-full bg-emerald-500 rounded-full" style="width:${pct}%"></div></div>
            </div>
            <div class="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-stone-800 text-xs">
              ${(sale.shares || []).map((sh) => {
                const pObj = Store.state.partners.find((p) => p.id === (sh.partnerId || sh.partner_id));
                return `<div class="flex-1 p-2 rounded-xl bg-stone-50 dark:bg-[#1D1210] text-center"><span class="block text-[11px] text-stone-500 font-bold truncate">${pObj?.name || sh.partnerName} (${sh.percentage}%)</span><span class="block font-black text-xs text-emerald-600 mt-0.5">${Calc.formatEGP(sh.collectedShare)}</span></div>`;
              }).join('')}
            </div>
          </div>
          <div class="mt-4 pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
            <button onclick="App.openSaleDetailsModal('${sale.id}')" class="btn-outline text-xs py-1.5 px-3 flex-1">👁️ التفاصيل</button>
            <button onclick="App.exportSingleSaleReportPDF('${sale.id}')" class="btn-primary text-xs py-1.5 px-3" title="تصدير تقرير البيعة PDF">📄 PDF</button>
            <button onclick="App.editSale('${sale.id}')" class="role-admin-only btn-outline text-xs py-1.5 px-2.5">✏️</button>
            <button onclick="App.confirmDeleteSale('${sale.id}')" class="role-admin-only btn-outline text-xs py-1.5 px-2.5 text-rose-500">🗑️</button>
          </div>
        </div>`;
    }).join('');
    this.applyRolePermissions();
  },

  onSalesSearchInput(query) { this.salesListSearchQuery = query; this.renderSalesList(); },
  onSalesStatusFilter(status) {
    this.salesListStatusFilter = status;
    document.querySelectorAll('.sales-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-status') === status;
      btn.classList.toggle('bg-[#C8553D]', active);
      btn.classList.toggle('text-white', active);
    });
    this.renderSalesList();
  },
  editSale(saleId) { if (!this.canEditAll()) { this.showToast('⛔ التعديل متاح للمدير فقط', 'danger'); return; } const s = Store.getSale(saleId); if (s) { this.navigateTo('add-sale'); this.renderAddSaleForm(s); } },
  confirmDeleteSale(saleId) {
    if (!this.canEditAll()) { this.showToast('⛔ الحذف متاح للمدير فقط', 'danger'); return; }
    const s = Store.getSale(saleId);
    if (s && confirm(`هل أنت متأكد من حذف عملية "${s.property}" نهائياً؟`)) { Store.deleteSale(saleId); this.showToast('🗑️ تم حذف العملية', 'info'); this.renderSalesList(); }
  },

  exportSingleSaleReportPDF(saleId) {
    const sale = Store.getSale(saleId);
    if (sale && window.ExportService) {
      ExportService.exportSingleSalePDF(sale, Store.state.partners, Store.state.partnerLoans);
    }
  },

  openSaleDetailsModal(saleId) {
    const sale = Store.getSale(saleId);
    const modal = document.getElementById('saleDetailsModal');
    const content = document.getElementById('saleDetailsModalContent');
    if (!sale || !modal || !content) return;
    content.innerHTML = `<div class="p-6 space-y-5"><div class="flex justify-between items-start border-b pb-3"><div><span class="text-xs text-stone-400">${sale.sale_date}</span><h3 class="text-xl font-black text-[#C8553D]">${sale.property}</h3><div class="text-xs text-stone-500 mt-1">${sale.seller_name ? `صاحب الشقة: <strong>${sale.seller_name}</strong>` : ''} ${sale.buyer_name ? `• المشتري: <strong>${sale.buyer_name}</strong>` : ''}</div></div><div class="flex items-center gap-2"><button onclick="App.exportSingleSaleReportPDF('${sale.id}')" class="btn-primary text-xs py-1.5 px-3">📄 تصدير PDF</button><button onclick="App.closeSaleDetailsModal()" class="text-2xl font-bold px-1">✕</button></div></div><div class="grid grid-cols-3 gap-3 text-center text-xs p-3 rounded-2xl bg-stone-50 dark:bg-[#1D1210]"><div><span>العمولة</span><strong class="block text-sm">${Calc.formatEGP(sale.total_commission)}</strong></div><div><span>المحصل</span><strong class="block text-sm text-emerald-600">${Calc.formatEGP(sale.total_collected)}</strong></div><div><span>المتبقي</span><strong class="block text-sm text-amber-600">${Calc.formatEGP(sale.remaining_commission)}</strong></div></div><div class="space-y-2">${(sale.shares || []).map((sh) => { const pObj = Store.state.partners.find((p) => p.id === (sh.partnerId || sh.partner_id)); return `<div class="p-3 rounded-2xl bg-stone-50 dark:bg-[#1D1210] text-xs flex justify-between"><span><strong>${pObj?.name || sh.partnerName}</strong> (${sh.percentage}%)</span><span class="text-emerald-600 font-bold">كاش: ${Calc.formatEGP(sh.collectedShare)}</span><span class="text-amber-600 font-bold">معلق: ${Calc.formatEGP(sh.pendingShare)}</span></div>`; }).join('')}</div>${sale.notes ? `<div class="p-3 rounded-xl bg-stone-50 dark:bg-[#1D1210] text-xs text-stone-600 dark:text-stone-300"><strong>ملاحظات:</strong> ${sale.notes}</div>` : ''}</div>`;
    modal.classList.add('active');
  },
  closeSaleDetailsModal() { document.getElementById('saleDetailsModal')?.classList.remove('active'); },

  statementDateFilter: 'all',
  renderPartnerStatement() {
    const partner = Store.state.partners.find((p) => p.id === this.selectedStatementPartnerId) || Store.state.partners[0];
    if (!partner) return;
    const tabs = document.getElementById('statementPartnerTabs');
    if (tabs) {
      tabs.innerHTML = Store.state.partners.map((p) => `<button onclick="App.selectStatementPartner('${p.id}')" class="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs ${p.id === partner.id ? 'bg-[#C8553D] text-white' : 'bg-stone-100 dark:bg-stone-800'}"><span class="w-2.5 h-2.5 rounded-full" style="background-color:${p.color};"></span><span>${p.name}</span><span>(${p.defaultPercentage}%)</span></button>`).join('');
    }
    const stmt = Calc.calculatePartnerStatement(partner.id, Store.state.sales, Store.state.settlements, Store.state.partnerLoans);
    document.getElementById('stmtTotalEntitled').textContent = Calc.formatEGP(stmt.totalEntitled);
    document.getElementById('stmtCollectedShare').textContent = Calc.formatEGP(stmt.collectedShare);
    document.getElementById('stmtPaidOut').textContent = Calc.formatEGP(stmt.paidOut);
    const netLoansEl = document.getElementById('stmtNetLoans');
    if (netLoansEl) {
      const sign = stmt.netPersonalLoans > 0 ? '+' : '';
      netLoansEl.textContent = `${sign}${Calc.formatEGP(stmt.netPersonalLoans)}`;
      netLoansEl.className = `text-lg font-black block mt-1 ${stmt.netPersonalLoans >= 0 ? 'text-emerald-600' : 'text-rose-600'}`;
    }
    const compLoansEl = document.getElementById('stmtCompanyLoans');
    if (compLoansEl) {
      compLoansEl.textContent = Calc.formatEGP(stmt.companyLoansBorrowed);
    }
    document.getElementById('stmtBalanceDue').textContent = Calc.formatEGP(stmt.totalReceived);
    document.getElementById('stmtPendingShare').textContent = Calc.formatEGP(stmt.pendingShare);
    const tbody = document.getElementById('stmtSalesTableBody');
    if (tbody) tbody.innerHTML = stmt.sales.length === 0 ? `<tr><td colspan="7" class="p-8 text-center text-stone-400">لا توجد عمليات</td></tr>` : stmt.sales.map((s, idx) => `<tr class="border-b border-stone-100 dark:border-stone-800 text-xs"><td class="p-3">${idx + 1}</td><td class="p-3">${s.date}</td><td class="p-3 font-black">${s.property}</td><td class="p-3 text-center">${s.percentage}%</td><td class="p-3 font-black text-[#C8553D]">${Calc.formatEGP(s.partnerShare)}</td><td class="p-3 font-black text-emerald-600">${Calc.formatEGP(s.collectedShare)}</td><td class="p-3 font-black text-amber-600">${Calc.formatEGP(s.pendingShare)}</td></tr>`).join('');
    const stbody = document.getElementById('stmtSettlementsTableBody');
    if (stbody) stbody.innerHTML = stmt.settlements.length === 0 ? `<tr><td colspan="4" class="p-8 text-center text-stone-400">لا توجد مسحوبات</td></tr>` : stmt.settlements.map((st, idx) => `<tr class="border-b border-stone-100 dark:border-stone-800 text-xs"><td class="p-3">${idx + 1}</td><td class="p-3">${st.settlement_date}</td><td class="p-3 font-black text-[#C8553D]">${Calc.formatEGP(st.amount)}</td><td class="p-3">${st.note || '-'}</td></tr>`).join('');
  },
  selectStatementPartner(id) { this.selectedStatementPartnerId = id; this.renderPartnerStatement(); },
  openPartnerStatement(id) { this.selectedStatementPartnerId = id; this.navigateTo('statement'); },
  shareCurrentStatementWhatsApp() {
    const p = Store.state.partners.find((x) => x.id === this.selectedStatementPartnerId);
    ExportService.shareStatementViaWhatsApp(Calc.calculatePartnerStatement(this.selectedStatementPartnerId, Store.state.sales, Store.state.settlements, Store.state.partnerLoans), p);
  },
  exportCurrentStatementPDF() {
    const p = Store.state.partners.find((x) => x.id === this.selectedStatementPartnerId);
    ExportService.exportStatementPDF(Calc.calculatePartnerStatement(this.selectedStatementPartnerId, Store.state.sales, Store.state.settlements, Store.state.partnerLoans), p);
  },

  renderSettlements() {
    const sel = document.getElementById('settlePartnerSelect');
    if (sel) sel.innerHTML = Store.state.partners.map((p) => `<option value="${p.id}">${p.name} (${p.defaultPercentage}%)</option>`).join('');
    this.onSettlePartnerChange();
    this.renderSettlementsHistoryTable();
  },
  onSettlePartnerChange() {
    const sel = document.getElementById('settlePartnerSelect');
    if (!sel) return;
    const stmt = Calc.calculatePartnerStatement(sel.value, Store.state.sales, Store.state.settlements, Store.state.partnerLoans);
    const bal = document.getElementById('settleAvailableBalance');
    if (bal) bal.textContent = Calc.formatEGP(stmt.balanceDue);
    this.checkSettleAmountWarning();
  },
  checkSettleAmountWarning() {
    const sel = document.getElementById('settlePartnerSelect'), amt = document.getElementById('settleAmountInput'), warn = document.getElementById('settleWarningBox');
    if (!sel || !amt || !warn) return;
    const stmt = Calc.calculatePartnerStatement(sel.value, Store.state.sales, Store.state.settlements, Store.state.partnerLoans);
    const val = Calc.parseNumber(amt.value);
    if (val > stmt.balanceDue) { warn.classList.remove('hidden'); warn.innerHTML = `⚠️ المبلغ (${Calc.formatEGP(val)}) أكبر من الرصيد المتاح (${Calc.formatEGP(stmt.balanceDue)})`; }
    else warn.classList.add('hidden');
  },
  handleNewSettlementSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) { this.showToast('⛔ الصرف متاح للمدير فقط', 'danger'); return; }
    const sel = document.getElementById('settlePartnerSelect'), dt = document.getElementById('settleDateInput'), amt = document.getElementById('settleAmountInput'), note = document.getElementById('settleNoteInput');
    const amount = Calc.parseNumber(amt.value);
    if (amount <= 0) { this.showToast('⚠️ يرجى إدخال مبلغ صحيح', 'warning'); return; }
    Store.addSettlement({ partner_id: sel.value, settlement_date: dt.value || new Date().toISOString().split('T')[0], amount, note: note.value.trim() });
    this.showToast('💸 تم تسجيل عملية الصرف بنجاح!', 'success');
    amt.value = ''; note.value = '';
    this.renderSettlements();
  },
  renderSettlementsHistoryTable() {
    const tbody = document.getElementById('settlementsHistoryTableBody');
    if (!tbody) return;
    tbody.innerHTML = Store.state.settlements.length === 0 ? `<tr><td colspan="6" class="p-8 text-center text-stone-400">لا توجد عمليات صرف</td></tr>` : Store.state.settlements.map((st, idx) => {
      const p = Store.state.partners.find((x) => x.id === st.partner_id);
      return `<tr class="border-b border-stone-100 dark:border-stone-800 text-xs"><td class="p-3">${idx + 1}</td><td class="p-3">${st.settlement_date}</td><td class="p-3 font-bold">${p?.name || st.partner_id}</td><td class="p-3 font-black text-[#C8553D]">${Calc.formatEGP(st.amount)}</td><td class="p-3">${st.note || '-'}</td><td class="p-3 text-center"><button onclick="App.deleteSettlementItem('${st.id}')" class="role-admin-only text-rose-500">🗑️</button></td></tr>`;
    }).join('');
  },
  deleteSettlementItem(id) { if (!this.canEditAll()) { this.showToast('⛔ الحذف متاح للمدير فقط', 'danger'); return; } if (confirm('حذف الدفعة؟')) { Store.deleteSettlement(id); this.renderSettlements(); } },
  openNewSettlementModal(partnerId) { this.navigateTo('settlements'); const sel = document.getElementById('settlePartnerSelect'); if (sel) { sel.value = partnerId; this.onSettlePartnerChange(); } },

  // ==========================================================================
  // PARTNER-TO-PARTNER LOANS (سلف من شريك لشريك)
  // ==========================================================================
  loansPartnerFilter: 'all',
  loansTypeFilter: 'all',

  toggleLoanFormDrawer() {
    document.getElementById('addLoanModal')?.classList.add('active');
  },
  closeLoanFormDrawer() {
    document.getElementById('addLoanModal')?.classList.remove('active');
  },
  selectLoanPartnerFilter(partnerId) {
    if (partnerId !== 'all' && this.loansPartnerFilter === partnerId) {
      this.loansPartnerFilter = 'all';
    } else {
      this.loansPartnerFilter = partnerId;
    }
    this.renderLoansView();
  },

  renderLoansView() {
    const sel = document.getElementById('loanBorrowerSelect');
    const dateEl = document.getElementById('loanDateInput');
    if (dateEl && !dateEl.value) dateEl.value = new Date().toISOString().split('T')[0];
    if (sel && sel.options.length === 0) {
      sel.innerHTML = Store.state.partners.map((p) => `<option value="${p.id}">${p.name} (${p.defaultPercentage}%)</option>`).join('');
      if (Store.state.partners.some((p) => p.id === 'khodary')) sel.value = 'khodary';
    }
    this.renderLoansPartnerSummaryCards();
    this.recalculateLoanSplit();
    this.renderLoansHistoryTable();
    this.applyRolePermissions();
  },

  renderLoansPartnerSummaryCards() {
    const cont = document.getElementById('loansPartnerSummaryCards');
    if (!cont) return;
    const loans = Store.state.partnerLoans || [];
    cont.innerHTML = Store.state.partners.map((p) => {
      const stmt = Calc.calculatePartnerStatement(p.id, Store.state.sales, Store.state.settlements, loans);
      const isSelected = this.loansPartnerFilter === p.id;
      const totalOwed = Calc.round(stmt.personalLoansBorrowed + stmt.companyLoansBorrowed);
      const netSign = stmt.netLoans > 0 ? '+' : '';
      return `
        <div onclick="App.selectLoanPartnerFilter('${p.id}')"
          class="card-sales p-4 cursor-pointer hover:scale-[1.01] transition-all border-t-4 ${isSelected ? 'ring-2 ring-[#C8553D] shadow-lg bg-[#C8553D]/5' : ''}"
          style="border-top-color:${p.color || '#C8553D'}" title="اضغط لعرض سلف ${p.name} فقط">
          <div class="flex items-center justify-between mb-3">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-xl flex items-center justify-center font-black text-white text-xs" style="background-color:${p.color || '#C8553D'}">${p.name.substring(0, 1)}</div>
              <span class="font-black text-sm">${p.name}</span>
            </div>
            <span class="text-[11px] font-black px-2 py-0.5 rounded-full ${stmt.netLoans >= 0 ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}">
              الصافي: ${netSign}${Calc.formatEGP(stmt.netLoans)}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2 text-xs">
            <div class="p-2 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              <span class="block text-[10px] opacity-80">له (دفع لغيره):</span>
              <strong class="text-sm font-black">+${Calc.formatEGP(stmt.loansLent)}</strong>
            </div>
            <div class="p-2 rounded-xl bg-rose-500/10 text-rose-700 dark:text-rose-400">
              <span class="block text-[10px] opacity-80">عليه (استلف):</span>
              <strong class="text-sm font-black">-${Calc.formatEGP(totalOwed)}</strong>
            </div>
          </div>
          <div class="mt-2.5 pt-2.5 border-t border-stone-200/80 dark:border-stone-800 space-y-1.5 text-[11px]">
            ${Store.state.partners.filter((op) => op.id !== p.id).map((op) => {
              const netVal = Calc.round((stmt.pairNet && stmt.pairNet[op.id]) || 0);
              if (netVal > 0.01) {
                return `<div class="flex justify-between items-center px-2 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold"><span>🟢 ليه عند ${op.name}:</span><span class="font-black">${Calc.formatEGP(netVal)}</span></div>`;
              } else if (netVal < -0.01) {
                return `<div class="flex justify-between items-center px-2 py-1 rounded-lg bg-rose-500/10 text-rose-700 dark:text-rose-400 font-bold"><span>🔴 عليه لـ ${op.name}:</span><span class="font-black">${Calc.formatEGP(Math.abs(netVal))}</span></div>`;
              }
              return `<div class="flex justify-between items-center px-2 py-0.5 text-stone-400 font-semibold"><span>⚪️ ${op.name}:</span><span>خالص (0 ج.م)</span></div>`;
            }).join('')}
            ${stmt.companyLoansBorrowed > 0 ? `<div class="flex justify-between items-center px-2 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-bold"><span>🏦 عليه للشركة:</span><span class="font-black">${Calc.formatEGP(stmt.companyLoansBorrowed)}</span></div>` : ''}
          </div>
        </div>`;
    }).join('');
  },

  loanSplitMode: 'usha',

  recalculateLoanSplit() {
    const sel = document.getElementById('loanBorrowerSelect');
    const amtEl = document.getElementById('loanAmountInput');
    const lendersCont = document.getElementById('loanLendersSplitContainer');
    const quickBtns = document.getElementById('loanQuickSplitBtns');
    if (!sel || !lendersCont) return;

    const borrowerId = sel.value;
    const totalLoan = Calc.parseNumber(amtEl?.value);
    const otherPartners = Store.state.partners.filter((p) => p.id !== borrowerId);
    const sumOtherPct = otherPartners.reduce((s, p) => s + (Number(p.defaultPercentage) || 0), 0);

    // Default to 'usha' unless 'usha' is the borrower, then fall back to 'proportional'
    let activeMode = this.loanSplitMode || 'usha';
    if (activeMode !== 'proportional' && !otherPartners.some((p) => p.id === activeMode)) {
      activeMode = otherPartners.some((p) => p.id === 'usha') ? 'usha' : 'proportional';
    }

    if (quickBtns) {
      const btnCls = (isActive) =>
        isActive
          ? 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-[#C8553D] text-white shadow-sm'
          : 'px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white dark:bg-[#241715] border border-stone-200 dark:border-stone-700';
      quickBtns.innerHTML = `
        ${otherPartners.map((p) => `<button type="button" onclick="App.applyLoanQuickSplit('${p.id}')" class="${btnCls(activeMode === p.id)}">من ${p.name} بالكامل</button>`).join('')}
        <button type="button" onclick="App.applyLoanQuickSplit('proportional')" class="${btnCls(activeMode === 'proportional')}">توزيع نسبي تلقائي</button>
      `;
    }

    lendersCont.innerHTML = otherPartners.map((p) => {
      let defaultShare = 0;
      if (totalLoan > 0) {
        if (activeMode === 'proportional') {
          const ratio = sumOtherPct > 0 ? (Number(p.defaultPercentage) || 0) / sumOtherPct : 1 / otherPartners.length;
          defaultShare = Calc.round(totalLoan * ratio);
        } else {
          defaultShare = p.id === activeMode ? totalLoan : 0;
        }
      }
      return `
        <div class="p-3 rounded-xl bg-white dark:bg-[#241715] border border-purple-500/20">
          <label class="block text-xs font-bold mb-1" style="color:${p.color || '#C8553D'}">حصة ${p.name} في السلفة:</label>
          <div class="modern-input-wrapper">
            <input type="text" inputmode="numeric" id="loanLenderInput_${p.id}" data-lender-id="${p.id}"
              class="loan-lender-input modern-input py-1.5 font-black text-sm" value="${defaultShare ? Calc.formatNumber(defaultShare) : '0'}"
              oninput="App.formatSimpleNumeric(this); App.validateLoanSplitSum();">
            <span class="modern-input-currency">ج.م</span>
          </div>
        </div>`;
    }).join('');
    this.validateLoanSplitSum();
  },

  applyLoanQuickSplit(mode) {
    this.loanSplitMode = mode;
    this.recalculateLoanSplit();
  },

  formatSimpleNumeric(input) {
    const raw = Calc.parseNumber(input.value);
    if (!input.value.trim()) { input.value = ''; return; }
    input.value = Calc.formatNumber(raw);
  },

  validateLoanSplitSum() {
    const amtEl = document.getElementById('loanAmountInput');
    const badge = document.getElementById('loanSplitSumBadge');
    if (!amtEl || !badge) return true;
    const totalLoan = Calc.parseNumber(amtEl.value);
    let sum = 0;
    document.querySelectorAll('.loan-lender-input').forEach((inp) => { sum += Calc.parseNumber(inp.value); });
    sum = Calc.round(sum);
    const ok = Math.abs(sum - totalLoan) < 0.5;
    badge.className = ok ? 'text-xs font-bold text-emerald-600' : 'text-xs font-bold text-rose-600';
    badge.textContent = ok
      ? `✅ مجموع التقسيم: ${Calc.formatEGP(sum)} (مطابق لمبلغ السلفة)`
      : `⚠️ مجموع التقسيم: ${Calc.formatEGP(sum)} (يجب أن يساوي ${Calc.formatEGP(totalLoan)})`;
    return ok;
  },

  handleNewLoanSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) { this.showToast('⛔ تسجيل السلف متاح للمدير فقط', 'danger'); return; }
    const sel = document.getElementById('loanBorrowerSelect');
    const dt = document.getElementById('loanDateInput');
    const amtEl = document.getElementById('loanAmountInput');
    const noteEl = document.getElementById('loanNoteInput');

    const amount = Calc.parseNumber(amtEl?.value);
    if (amount <= 0) { this.showToast('⚠️ يرجى إدخال مبلغ السلفة', 'warning'); return; }
    if (!this.validateLoanSplitSum()) { this.showToast('⚠️ مجموع تقسيم السلفة على الشركاء لا يساوي مبلغ السلفة', 'warning'); return; }

    const lenderShares = [];
    document.querySelectorAll('.loan-lender-input').forEach((inp) => {
      const pId = inp.getAttribute('data-lender-id');
      const pObj = Store.state.partners.find((p) => p.id === pId);
      const val = Calc.parseNumber(inp.value);
      if (val > 0) lenderShares.push({ partnerId: pId, partnerName: pObj?.name || pId, amount: val });
    });

    Store.addPartnerLoan({
      loan_date: dt.value || new Date().toISOString().split('T')[0],
      borrower_id: sel.value,
      amount,
      lender_shares: lenderShares,
      note: noteEl?.value.trim() || ''
    });

    const borrowerName = Store.state.partners.find((p) => p.id === sel.value)?.name || '';
    this.showToast(`🤝 تم تسجيل سلفة ${borrowerName} (${Calc.formatEGP(amount)}) وتحديث الأرصدة!`, 'success');
    amtEl.value = '';
    if (noteEl) noteEl.value = '';
    this.closeLoanFormDrawer();
    this.renderLoansView();
  },

  renderLoansHistoryTable() {
    const cont = document.getElementById('loansHistoryCardsList');
    if (!cont) return;

    // Update filter buttons & title
    ['all', 'partner', 'company'].forEach((t) => {
      const btn = document.getElementById(`loanTypeBtn_${t}`);
      if (btn) {
        const active = this.loansTypeFilter === t;
        btn.className = active ? 'px-3 py-1 rounded-xl font-bold bg-[#C8553D] text-white' : 'px-3 py-1 rounded-xl font-bold bg-stone-100 dark:bg-stone-800';
      }
    });
    const resetBtn = document.getElementById('btnResetLoanPartnerFilter');
    if (resetBtn) resetBtn.classList.toggle('hidden', this.loansPartnerFilter === 'all');
    const titleEl = document.getElementById('loansListTitle');
    if (titleEl) {
      if (this.loansPartnerFilter === 'all') titleEl.textContent = '📜 سجل السلف (الكل)';
      else {
        const pName = Store.state.partners.find((p) => p.id === this.loansPartnerFilter)?.name || '';
        titleEl.textContent = `📜 سلف ${pName} فقط`;
      }
    }

    let loans = [...(Store.state.partnerLoans || [])];
    if (this.loansTypeFilter === 'company') {
      loans = loans.filter((l) => (l.lender_shares || []).some((ls) => ls.partnerId === 'company'));
    } else if (this.loansTypeFilter === 'partner') {
      loans = loans.filter((l) => !(l.lender_shares || []).some((ls) => ls.partnerId === 'company'));
    }
    if (this.loansPartnerFilter !== 'all') {
      const pf = this.loansPartnerFilter;
      loans = loans.filter((l) => l.borrower_id === pf || (l.lender_shares || []).some((ls) => ls.partnerId === pf));
    }

    if (loans.length === 0) {
      cont.innerHTML = `<div class="p-10 text-center text-stone-400 border border-dashed border-stone-200 dark:border-stone-800 rounded-2xl text-xs">لا توجد سلف مطابقة في هذا القسم</div>`;
      this.applyRolePermissions();
      return;
    }

    cont.innerHTML = loans.map((l) => {
      const borrower = Store.state.partners.find((p) => p.id === l.borrower_id);
      const isCompanyLoan = (l.lender_shares || []).some((ls) => ls.partnerId === 'company');
      const typeBadge = isCompanyLoan
        ? '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-500/15 text-indigo-600">🏦 سلفة من الشركة</span>'
        : '<span class="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-600">🤝 سلفة أشخاص</span>';

      const splitPills = (l.lender_shares || []).map((ls) => {
        if (ls.partnerId === 'company') return `<span class="px-2.5 py-1 rounded-xl bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-bold">خزينة الشركة: ${Calc.formatEGP(ls.amount)}</span>`;
        const pObj = Store.state.partners.find((p) => p.id === ls.partnerId);
        return `<span class="px-2.5 py-1 rounded-xl bg-stone-100 dark:bg-stone-800 text-xs font-semibold">${pObj?.name || ls.partnerName}: <strong class="text-emerald-600">${Calc.formatEGP(ls.amount)}</strong></span>`;
      }).join('');

      return `
        <div class="p-4 rounded-2xl bg-stone-50/70 dark:bg-[#1D1210] border border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1.5">
            <div class="flex items-center gap-2 flex-wrap">
              ${typeBadge}
              <span class="font-black text-sm" style="color:${borrower?.color || '#C8553D'}">سلفة ${borrower?.name || l.borrower_id}</span>
              <span class="text-xs text-stone-400 font-semibold">• ${l.loan_date}</span>
            </div>
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[11px] text-stone-500 font-bold">المُقرض:</span>
              ${splitPills}
            </div>
            ${l.note ? `<p class="text-[11px] text-stone-500">${l.note}</p>` : ''}
          </div>
          <div class="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-stone-200 dark:border-stone-800">
            <span class="text-lg font-black text-purple-600 dark:text-purple-400">${Calc.formatEGP(l.amount)}</span>
            <button onclick="App.deleteLoanItem('${l.id}')" class="role-admin-only btn-outline text-xs py-1 px-2.5 text-rose-500">🗑️</button>
          </div>
        </div>`;
    }).join('');
    this.applyRolePermissions();
  },

  deleteLoanItem(id) {
    if (!this.canEditAll()) { this.showToast('⛔ الحذف متاح للمدير فقط', 'danger'); return; }
    if (confirm('هل أنت متأكد من حذف هذه السلفة؟')) {
      Store.deletePartnerLoan(id);
      this.renderLoansView();
    }
  },

  renderSettings() {
    const { partners, settings } = Store.state;
    this.renderSettingsUsers();
    const container = document.getElementById('settingsPartnerPercentages');
    if (container) {
      container.innerHTML = partners.map((p) => `<div class="p-3.5 rounded-2xl border border-stone-200 dark:border-stone-800 flex items-center justify-between"><span class="font-extrabold text-sm">${p.name}</span><div class="flex items-center gap-2 w-32"><input type="number" step="0.1" id="settingsPct_${p.id}" class="modern-input text-center font-black text-sm" value="${p.defaultPercentage}" oninput="App.checkSettingsPercentagesSum()"><span>%</span></div></div>`).join('');
      this.checkSettingsPercentagesSum();
    }
    const sbUrl = document.getElementById('settingsSupabaseUrl'), sbKey = document.getElementById('settingsSupabaseKey'), wh = document.getElementById('settingsWebhookUrl');
    if (sbUrl) sbUrl.value = settings.supabaseUrl || '';
    if (sbKey) sbKey.value = settings.supabaseAnonKey || '';
    if (wh) wh.value = settings.webhookUrl || '';
  },

  renderSettingsUsers() {
    const listEl = document.getElementById('settingsUsersList');
    if (!listEl) return;
    const users = Store.state.appUsers || [];
    listEl.innerHTML = users.map((u, idx) => `
      <div class="p-3.5 rounded-2xl bg-stone-50 dark:bg-[#1D1210] border border-stone-200 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
        <div class="sm:col-span-3">
          <label class="block text-[10px] text-stone-400 font-bold mb-0.5">الاسم الظاهر</label>
          <input type="text" id="usrName_${idx}" class="modern-input py-1.5 text-xs font-bold" value="${u.displayName}">
        </div>
        <div class="sm:col-span-3">
          <label class="block text-[10px] text-stone-400 font-bold mb-0.5">اسم المستخدم</label>
          <input type="text" id="usrLogin_${idx}" class="modern-input py-1.5 text-xs font-mono" value="${u.username}">
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[10px] text-stone-400 font-bold mb-0.5">كلمة المرور</label>
          <input type="text" id="usrPass_${idx}" class="modern-input py-1.5 text-xs font-mono" value="${u.password}">
        </div>
        <div class="sm:col-span-2">
          <label class="block text-[10px] text-stone-400 font-bold mb-0.5">الصلاحية</label>
          <select id="usrRole_${idx}" class="modern-input py-1.5 text-xs">
            <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>مدير كامل</option>
            <option value="treasury" ${u.role === 'treasury' ? 'selected' : ''}>تعديل الرصيد</option>
            <option value="viewer" ${u.role === 'viewer' ? 'selected' : ''}>مشاهدة فقط</option>
          </select>
        </div>
        <div class="sm:col-span-2 flex items-center gap-1.5 pt-3 sm:pt-4 justify-end">
          <button type="button" onclick="App.saveAppUserFromSettings('${u.username}', ${idx})" class="btn-primary py-1.5 px-2.5 text-[11px]">حفظ</button>
          <button type="button" onclick="App.deleteAppUserFromSettings('${u.username}')" class="btn-outline py-1.5 px-2 text-xs text-rose-500" title="حذف">🗑️</button>
        </div>
      </div>
    `).join('');
  },

  saveAppUserFromSettings(oldUsername, idx) {
    if (!this.canEditAll()) return;
    try {
      Store.updateAppUser(oldUsername, {
        displayName: document.getElementById(`usrName_${idx}`)?.value,
        username: document.getElementById(`usrLogin_${idx}`)?.value,
        password: document.getElementById(`usrPass_${idx}`)?.value,
        role: document.getElementById(`usrRole_${idx}`)?.value
      });
      this.showToast('✅ تم حفظ بيانات المستخدم والصلاحية بنجاح!', 'success');
      this.renderSettingsUsers();
    } catch (err) {
      this.showToast(`⚠️ ${err.message}`, 'warning');
    }
  },

  deleteAppUserFromSettings(username) {
    if (!this.canEditAll()) return;
    if (!confirm(`هل أنت متأكد من حذف المستخدم "${username}"؟`)) return;
    try {
      Store.deleteAppUser(username);
      this.showToast('🗑️ تم حذف المستخدم', 'info');
      this.renderSettingsUsers();
    } catch (err) {
      this.showToast(`⚠️ ${err.message}`, 'warning');
    }
  },

  handleAddNewUserSubmit(e) {
    e.preventDefault();
    if (!this.canEditAll()) return;
    try {
      Store.addAppUser({
        displayName: document.getElementById('newUserDisplayName')?.value,
        username: document.getElementById('newUserUsername')?.value,
        password: document.getElementById('newUserPassword')?.value,
        role: document.getElementById('newUserRole')?.value
      });
      document.getElementById('newUserDisplayName').value = '';
      document.getElementById('newUserUsername').value = '';
      document.getElementById('newUserPassword').value = '';
      this.showToast('✅ تم إضافة المستخدم الجديد بنجاح!', 'success');
      this.renderSettingsUsers();
    } catch (err) {
      this.showToast(`⚠️ ${err.message}`, 'warning');
    }
  },
  checkSettingsPercentagesSum() {
    const list = Store.state.partners.map((p) => ({ id: p.id, name: p.name, percentage: Number(document.getElementById(`settingsPct_${p.id}`)?.value) || 0 }));
    const val = Calc.validatePercentages(list);
    const badge = document.getElementById('settingsPercentagesSumBadge');
    if (badge) {
      badge.className = val.isValid ? 'text-xs font-black px-3 py-1.5 rounded-full bg-emerald-500/15 text-emerald-600' : 'text-xs font-black px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-600';
      badge.textContent = val.isValid ? 'المجموع: 100% (صحيح)' : `المجموع: ${val.sum}%`;
    }
  },
  savePartnerDefaultsFromSettings() {
    try {
      Store.updatePartnerDefaults(Store.state.partners.map((p) => ({ ...p, defaultPercentage: Number(document.getElementById(`settingsPct_${p.id}`)?.value) || 0 })));
      this.showToast('✅ تم حفظ النسب!', 'success');
    } catch (err) { this.showToast(`⚠️ ${err.message}`, 'warning'); }
  },
  async saveSupabaseCredentials() {
    Store.updateSettings({ supabaseUrl: document.getElementById('settingsSupabaseUrl')?.value.trim(), supabaseAnonKey: document.getElementById('settingsSupabaseKey')?.value.trim() });
    if (window.SupabaseService) {
      await SupabaseService.init();
      const ok = await SupabaseService.testConnection();
      this.showToast(ok ? '🟢 متصل بنجاح وتمت المزامنة!' : '🔴 تعذر الاتصال', ok ? 'success' : 'warning');
    }
  },
  async testWebhookFromSettings() {
    const url = document.getElementById('settingsWebhookUrl')?.value.trim();
    if (!url) { this.showToast('⚠️ أدخل الرابط أولاً', 'warning'); return; }
    Store.updateSettings({ webhookUrl: url });
    const res = await WebhookService.testWebhook(url);
    this.showToast(res.success ? '✅ تم إرسال الحدث التجريبي!' : '⚠️ فشل الإرسال', res.success ? 'success' : 'warning');
  },
  downloadJSONBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([Store.exportBackupJSON()], { type: 'application/json' }));
    a.download = `Sales_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
  },
  importJSONBackup(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { try { Store.importBackupJSON(ev.target.result); this.showToast('✅ تمت الاستعادة!', 'success'); this.navigateTo('dashboard'); } catch (err) { this.showToast('❌ ملف غير صالح', 'danger'); } };
    reader.readAsText(file);
  },
  exportAllSalesToExcel() { if (window.ExportService) ExportService.exportSalesToExcel(Store.state.sales, Store.state.partners, Store.state.settlements); },
  confirmClearAllData() {
    if (!this.canEditAll()) { this.showToast('⛔ هذا الإجراء متاح للمدير فقط', 'danger'); return; }
    if (confirm('⚠️ هل أنت متأكد من مسح كل البيانات (رصيد الشركة، المصاريف، العمليات، السلف) من المتصفح والسيرفر لتبدأ على نظافة؟')) {
      Store.clearAllBusinessData();
      this.showToast('🧹 تم مسح وتصفير كل البيانات بنجاح!', 'success');
      this.navigateTo('company');
    }
  },
  showSqlSchemaModal() { document.getElementById('sqlSchemaModal')?.classList.add('active'); },
  closeSqlSchemaModal() { document.getElementById('sqlSchemaModal')?.classList.remove('active'); },
  copySqlSchemaCode() { navigator.clipboard.writeText(document.getElementById('sqlSchemaCode')?.textContent || ''); this.showToast('📋 تم النسخ!', 'success'); },

  showLoginModal() {
    const modal = document.getElementById('loginModal');
    if (!modal) return;
    document.getElementById('loginErrorMsg')?.classList.add('hidden');
    modal.classList.add('active');
  },
  hideLoginModal() {
    document.getElementById('loginModal')?.classList.remove('active');
  },
  handleLoginSubmit(e) {
    e.preventDefault();
    const u = document.getElementById('loginUsername')?.value.trim();
    const p = document.getElementById('loginPassword')?.value;
    const errEl = document.getElementById('loginErrorMsg');
    const user = Store.loginWithCredentials(u, p);
    if (user) {
      if (errEl) errEl.classList.add('hidden');
      document.getElementById('loginPassword').value = '';
      this.hideLoginModal();
      this.showToast(`أهلاً بك يا ${user.displayName}! 👋`, 'success');
      if (!this.canEditAll() && (this.currentView === 'add-sale' || this.currentView === 'settings')) {
        this.navigateTo('company');
      } else {
        this.renderHeader();
        this.renderCurrentView();
        this.applyRolePermissions();
      }
    } else {
      if (errEl) {
        errEl.textContent = '❌ اسم المستخدم أو كلمة المرور غير صحيحة';
        errEl.classList.remove('hidden');
      }
    }
  },
  showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.style.borderRight = `4px solid ${type === 'success' ? '#1E9E6B' : type === 'warning' ? '#DE932A' : type === 'danger' ? '#D84242' : '#8A7068'}`;
    toast.innerHTML = `<span class="flex-1">${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 4000);
  },
  fireConfetti() { if (typeof confetti === 'function') confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 }, colors: ['#C8553D', '#3EC1C9', '#E8A33D', '#1E9E6B'] }); }
};
window.addEventListener('DOMContentLoaded', () => App.init());
if (typeof window !== 'undefined') window.App = App;
