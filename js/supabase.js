/**
 * Sales PWA - Cloud Sync Service
 * Uses Vercel's direct PostgreSQL API (/api/sync) when hosted on Vercel (bypasses PostgREST PGRST002),
 * and automatically pushes any offline/local browser data to the database when first connected.
 */

const SupabaseService = {
  useVercelApi: false,
  pollTimer: null,
  lastError: '',

  isVercelHost() {
    return typeof window !== 'undefined' && window.location.protocol === 'https:';
  },

  async init() {
    this.useVercelApi = this.isVercelHost();
    if (this.useVercelApi) {
      const ok = await this.testConnection();
      if (ok) {
        await this.syncAll();
        this.startPolling();
      }
      return;
    }

    // Local fallback (when not on Vercel)
    Store.state.syncStatus.isSupabaseConnected = false;
    Store.notify();
  },

  startPolling() {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => {
      if (Store.state.syncStatus.isOnline && !Store.state.syncStatus.isSyncing) {
        this.syncAll();
      }
    }, 15000);
  },

  async testConnection() {
    this.lastError = '';
    if (!this.isVercelHost()) {
      this.lastError = 'التطبيق يعمل محلياً - افتح رابط Vercel للمزامنة';
      Store.state.syncStatus.isSupabaseConnected = false;
      Store.notify();
      return false;
    }

    try {
      const res = await fetch('/api/sync', { method: 'GET' });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        this.lastError = json.error || `HTTP ${res.status}`;
        Store.state.syncStatus.isSupabaseConnected = false;
        Store.notify();
        return false;
      }
      Store.state.syncStatus.isSupabaseConnected = true;
      Store.state.syncStatus.lastSyncTime = new Date().toLocaleTimeString('ar-EG');
      Store.notify();
      return true;
    } catch (e) {
      this.lastError = e?.message || 'فشل الاتصال بالشبكة';
      Store.state.syncStatus.isSupabaseConnected = false;
      Store.notify();
      return false;
    }
  },

  async apiPost(action, data) {
    if (!this.isVercelHost() || !Store.state.syncStatus.isOnline) return null;
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, data })
      });
      return await res.json();
    } catch (err) {
      console.error(`API ${action} error:`, err);
      return null;
    }
  },

  async pushAllLocalToCloud() {
    if (!this.isVercelHost() || !Store.state.syncStatus.isOnline) return false;
    try {
      await this.apiPost('savePartners', Store.state.partners || []);
      for (const s of Store.state.sales || []) await this.apiPost('upsertSale', s);
      for (const st of Store.state.settlements || []) await this.apiPost('upsertSettlement', st);
      for (const f of Store.state.companyFunds || []) await this.apiPost('upsertCompanyFund', f);
      for (const e of Store.state.dailyExpenses || []) await this.apiPost('upsertDailyExpense', e);
      for (const l of Store.state.partnerLoans || []) await this.apiPost('upsertPartnerLoan', l);
      return true;
    } catch (err) {
      console.error('pushAllLocalToCloud error:', err);
      return false;
    }
  },

  async syncAll() {
    if (!this.isVercelHost() || !Store.state.syncStatus.isOnline) return;

    Store.state.syncStatus.isSyncing = true;
    Store.notify();

    try {
      const res = await fetch('/api/sync', { method: 'GET' });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        this.lastError = data.error || `HTTP ${res.status}`;
        Store.state.syncStatus.isSupabaseConnected = false;
        return;
      }

      // 1. Partners
      if (data.partners && data.partners.length > 0) {
        Store.state.partners = data.partners.map((p) => ({
          id: p.id,
          name: p.name,
          defaultPercentage: Number(p.default_percentage) || 0,
          pin: p.pin || '1111',
          color: p.color || '#C8553D'
        }));
      }

      // 2. Check if cloud is empty while local browser has data entered offline
      const cloudEmpty =
        (data.sales || []).length === 0 &&
        (data.companyFunds || []).length === 0 &&
        (data.dailyExpenses || []).length === 0 &&
        (data.partnerLoans || []).length === 0;

      const localHasData =
        (Store.state.sales || []).length > 0 ||
        (Store.state.companyFunds || []).length > 0 ||
        (Store.state.dailyExpenses || []).length > 0 ||
        (Store.state.partnerLoans || []).length > 0;

      if (cloudEmpty && localHasData) {
        await this.pushAllLocalToCloud();
        // Re-fetch after pushing local data
        const res2 = await fetch('/api/sync', { method: 'GET' });
        const data2 = await res2.json();
        if (data2.ok) Object.assign(data, data2);
      }

      // 3. Map Sales + Shares
      const sharesBySale = {};
      (data.shares || []).forEach((sh) => {
        if (!sharesBySale[sh.sale_id]) sharesBySale[sh.sale_id] = [];
        sharesBySale[sh.sale_id].push({
          partnerId: sh.partner_id,
          percentage: Number(sh.percentage) || 0,
          partnerShare: Number(sh.partner_share) || 0,
          collectedShare: Number(sh.collected_share) || 0,
          pendingShare: Number(sh.pending_share) || 0
        });
      });

      Store.state.sales = (data.sales || []).map((s) => ({
        id: s.id,
        sale_date: typeof s.sale_date === 'string' ? s.sale_date.split('T')[0] : s.sale_date,
        property: s.property,
        seller_name: s.seller_name || '',
        buyer_name: s.buyer_name || '',
        sale_value: Number(s.sale_value) || 0,
        total_commission: Number(s.total_commission) || 0,
        total_collected: Number(s.total_collected) || 0,
        remaining_commission: Number(s.remaining_commission) || 0,
        expense_ads: Number(s.expense_ads) || 0,
        expense_transport: Number(s.expense_transport) || 0,
        expense_other: Number(s.expense_other) || 0,
        total_expenses: Number(s.total_expenses) || 0,
        net_profit: Number(s.net_profit) || 0,
        status: s.status,
        notes: s.notes || '',
        is_approved: s.is_approved,
        shares: sharesBySale[s.id] || []
      }));

      Store.state.settlements = (data.settlements || []).map((st) => ({
        id: st.id,
        partner_id: st.partner_id,
        settlement_date: typeof st.settlement_date === 'string' ? st.settlement_date.split('T')[0] : st.settlement_date,
        amount: Number(st.amount) || 0,
        note: st.note || ''
      }));

      Store.state.companyFunds = (data.companyFunds || []).map((f) => ({
        id: f.id,
        fund_date: typeof f.fund_date === 'string' ? f.fund_date.split('T')[0] : f.fund_date,
        amount: Number(f.amount) || 0,
        note: f.note || ''
      }));

      Store.state.dailyExpenses = (data.dailyExpenses || []).map((e) => ({
        id: e.id,
        expense_date: typeof e.expense_date === 'string' ? e.expense_date.split('T')[0] : e.expense_date,
        category: e.category || 'other',
        title: e.title || '',
        amount: Number(e.amount) || 0,
        note: e.note || ''
      }));

      Store.state.partnerLoans = (data.partnerLoans || []).map((l) => ({
        id: l.id,
        loan_date: typeof l.loan_date === 'string' ? l.loan_date.split('T')[0] : l.loan_date,
        borrower_id: l.borrower_id,
        amount: Number(l.amount) || 0,
        lender_shares: l.lender_shares || [],
        note: l.note || ''
      }));

      Store.saveToLocalStorage();
      Store.state.syncStatus.isSupabaseConnected = true;
      Store.state.syncStatus.lastSyncTime = new Date().toLocaleTimeString('ar-EG');
    } catch (err) {
      this.lastError = err?.message || 'خطأ في المزامنة';
      console.error('Error during syncAll:', err);
    } finally {
      Store.state.syncStatus.isSyncing = false;
      Store.notify();
    }
  },

  async upsertSale(sale) { return this.apiPost('upsertSale', sale); },
  async deleteSale(saleId) { return this.apiPost('deleteSale', { id: saleId }); },
  async upsertSettlement(st) { return this.apiPost('upsertSettlement', st); },
  async deleteSettlement(id) { return this.apiPost('deleteSettlement', { id }); },
  async savePartners(list) { return this.apiPost('savePartners', list); },
  async saveSettings() { return null; },
  async upsertCompanyFund(f) { return this.apiPost('upsertCompanyFund', f); },
  async deleteCompanyFund(id) { return this.apiPost('deleteCompanyFund', { id }); },
  async upsertDailyExpense(e) { return this.apiPost('upsertDailyExpense', e); },
  async deleteDailyExpense(id) { return this.apiPost('deleteDailyExpense', { id }); },
  async upsertPartnerLoan(l) { return this.apiPost('upsertPartnerLoan', l); },
  async deletePartnerLoan(id) { return this.apiPost('deletePartnerLoan', { id }); },
  async clearAllBusinessTables() { return this.apiPost('clearAllBusinessTables', {}); }
};

if (typeof window !== 'undefined') {
  window.SupabaseService = SupabaseService;
}
