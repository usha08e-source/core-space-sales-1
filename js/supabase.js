/**
 * Sales PWA - Isolated Supabase Integration
 * Uses dedicated prefixed tables (sales_pwa_*) so data never mixes with other projects
 * sharing the same Supabase/PostgreSQL instance.
 */

const TABLES = {
  PARTNERS: 'sales_pwa_partners',
  SALES: 'sales_pwa_sales',
  SHARES: 'sales_pwa_shares',
  SETTLEMENTS: 'sales_pwa_settlements',
  SETTINGS: 'sales_pwa_settings',
  COMPANY_FUNDS: 'sales_pwa_company_funds',
  DAILY_EXPENSES: 'sales_pwa_daily_expenses',
  PARTNER_LOANS: 'sales_pwa_partner_loans'
};

const isValidUUID = (val) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

const SupabaseService = {
  client: null,
  realtimeChannel: null,
  isInitialized: false,

  getEffectiveUrl(rawUrl) {
    const url = (rawUrl || '').trim();
    // On HTTPS hosts (like Vercel), proxy HTTP Supabase through Vercel's /supabase-api rewrite to avoid Mixed Content blocks
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      url.startsWith('http://')
    ) {
      return `${window.location.origin}/supabase-api`;
    }
    return url;
  },

  async init() {
    const { supabaseUrl, supabaseAnonKey } = Store.state.settings;

    if (!supabaseUrl || !supabaseAnonKey) {
      Store.state.syncStatus.isSupabaseConnected = false;
      Store.notify();
      return;
    }

    try {
      if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
        return;
      }

      const effectiveUrl = this.getEffectiveUrl(supabaseUrl);
      this.client = window.supabase.createClient(effectiveUrl, supabaseAnonKey.trim(), {
        auth: { persistSession: true, autoRefreshToken: true }
      });

      this.isInitialized = true;
      const isConnected = await this.testConnection();
      if (isConnected) {
        await this.syncAll();
        this.setupRealtimeListeners();
      }
    } catch (err) {
      console.error('Supabase init error:', err);
    }
  },

  async testConnection() {
    this.lastError = '';
    if (!this.client) {
      const { supabaseUrl, supabaseAnonKey } = Store.state.settings;
      if (!supabaseUrl || !supabaseAnonKey || typeof window.supabase === 'undefined') {
        this.lastError = 'بيانات الاتصال غير مكتملة';
        return false;
      }
      this.client = window.supabase.createClient(this.getEffectiveUrl(supabaseUrl), supabaseAnonKey.trim());
    }

    try {
      const { error } = await this.client.from(TABLES.PARTNERS).select('id').limit(1);
      if (error) {
        this.lastError = `${error.code || ''} ${error.message || 'خطأ في الاستعلام'}`.trim();
        console.warn('Supabase connection check:', this.lastError);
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

  async pushAllLocalToCloud() {
    if (!this.client || !Store.state.syncStatus.isOnline) return false;
    try {
      await this.savePartners(Store.state.partners || []);
      for (const s of Store.state.sales || []) {
        await this.upsertSale(s);
      }
      for (const st of Store.state.settlements || []) {
        await this.upsertSettlement(st);
      }
      for (const f of Store.state.companyFunds || []) {
        await this.upsertCompanyFund(f);
      }
      for (const e of Store.state.dailyExpenses || []) {
        await this.upsertDailyExpense(e);
      }
      for (const l of Store.state.partnerLoans || []) {
        await this.upsertPartnerLoan(l);
      }
      return true;
    } catch (err) {
      console.error('pushAllLocalToCloud error:', err);
      return false;
    }
  },

  async syncAll() {
    if (!this.client || !Store.state.syncStatus.isOnline) return;

    Store.state.syncStatus.isSyncing = true;
    Store.notify();

    try {
      // 1. Partners
      const { data: partnersData } = await this.client.from(TABLES.PARTNERS).select('*');
      if (partnersData && partnersData.length > 0) {
        Store.state.partners = partnersData.map((p) => ({
          id: p.id,
          name: p.name,
          defaultPercentage: Number(p.default_percentage) || 0,
          pin: p.pin || '1111',
          color: p.color || '#C8553D'
        }));
      }

      // 2. Sales + Shares
      const { data: salesData, error: salesErr } = await this.client
        .from(TABLES.SALES)
        .select(`*, ${TABLES.SHARES} (*)`)
        .order('sale_date', { ascending: false });

      if (!salesErr && salesData) {
        if (salesData.length === 0 && (Store.state.sales || []).length > 0) {
          // Cloud is empty while browser has data entered offline -> push local data up to cloud!
          await this.pushAllLocalToCloud();
        } else {
          Store.state.sales = salesData.map((s) => ({
            id: s.id,
            sale_date: s.sale_date,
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
            shares: (s[TABLES.SHARES] || []).map((sh) => ({
              partnerId: sh.partner_id,
              percentage: Number(sh.percentage) || 0,
              partnerShare: Number(sh.partner_share) || 0,
              collectedShare: Number(sh.collected_share) || 0,
              pendingShare: Number(sh.pending_share) || 0
            }))
          }));
        }
      }

      // 3. Settlements
      const { data: settlementsData } = await this.client
        .from(TABLES.SETTLEMENTS)
        .select('*')
        .order('settlement_date', { ascending: false });

      if (settlementsData) {
        if (settlementsData.length === 0 && (Store.state.settlements || []).length > 0) {
          for (const st of Store.state.settlements) await this.upsertSettlement(st);
        } else {
          Store.state.settlements = settlementsData.map((st) => ({
            id: st.id,
            partner_id: st.partner_id,
            settlement_date: st.settlement_date,
            amount: Number(st.amount) || 0,
            note: st.note
          }));
        }
      }

      // 4. Company Funds
      const { data: fundsData } = await this.client
        .from(TABLES.COMPANY_FUNDS)
        .select('*')
        .order('fund_date', { ascending: false });
      if (fundsData) {
        if (fundsData.length === 0 && (Store.state.companyFunds || []).length > 0) {
          for (const f of Store.state.companyFunds) await this.upsertCompanyFund(f);
        } else {
          Store.state.companyFunds = fundsData.map((f) => ({
            id: f.id,
            fund_date: f.fund_date,
            amount: Number(f.amount) || 0,
            note: f.note || ''
          }));
        }
      }

      // 5. Daily Expenses
      const { data: dailyExpData } = await this.client
        .from(TABLES.DAILY_EXPENSES)
        .select('*')
        .order('expense_date', { ascending: false });
      if (dailyExpData) {
        if (dailyExpData.length === 0 && (Store.state.dailyExpenses || []).length > 0) {
          for (const e of Store.state.dailyExpenses) await this.upsertDailyExpense(e);
        } else {
          Store.state.dailyExpenses = dailyExpData.map((e) => ({
            id: e.id,
            expense_date: e.expense_date,
            category: e.category || 'other',
            title: e.title || '',
            amount: Number(e.amount) || 0,
            note: e.note || ''
          }));
        }
      }

      // 6. Partner Loans
      const { data: loansData } = await this.client
        .from(TABLES.PARTNER_LOANS)
        .select('*')
        .order('loan_date', { ascending: false });
      if (loansData) {
        if (loansData.length === 0 && (Store.state.partnerLoans || []).length > 0) {
          for (const l of Store.state.partnerLoans) await this.upsertPartnerLoan(l);
        } else {
          Store.state.partnerLoans = loansData.map((l) => ({
            id: l.id,
            loan_date: l.loan_date,
            borrower_id: l.borrower_id,
            amount: Number(l.amount) || 0,
            lender_shares: l.lender_shares || [],
            note: l.note || ''
          }));
        }
      }

      Store.saveToLocalStorage();
      Store.state.syncStatus.isSupabaseConnected = true;
      Store.state.syncStatus.lastSyncTime = new Date().toLocaleTimeString('ar-EG');
    } catch (err) {
      console.error('Error during Supabase syncAll:', err);
    } finally {
      Store.state.syncStatus.isSyncing = false;
      Store.notify();
    }
  },

  setupRealtimeListeners() {
    if (!this.client || this.realtimeChannel) return;

    try {
      this.realtimeChannel = this.client
        .channel('sales_pwa_realtime_changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.SALES }, () => this.syncAll())
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.SETTLEMENTS }, () => this.syncAll())
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.PARTNERS }, () => this.syncAll())
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.COMPANY_FUNDS }, () => this.syncAll())
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.DAILY_EXPENSES }, () => this.syncAll())
        .on('postgres_changes', { event: '*', schema: 'public', table: TABLES.PARTNER_LOANS }, () => this.syncAll())
        .subscribe();
    } catch (err) {
      console.warn('Realtime subscription error:', err);
    }
  },

  async upsertSale(sale) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;

    try {
      const payload = {
        sale_date: sale.sale_date,
        property: sale.property,
        seller_name: sale.seller_name || '',
        buyer_name: sale.buyer_name || '',
        sale_value: sale.sale_value || 0,
        total_commission: sale.total_commission,
        total_collected: sale.total_collected || 0,
        remaining_commission: sale.remaining_commission || 0,
        expense_ads: sale.expense_ads || 0,
        expense_transport: sale.expense_transport || 0,
        expense_other: sale.expense_other || 0,
        total_expenses: sale.total_expenses || 0,
        net_profit: sale.net_profit || 0,
        status: sale.status,
        notes: sale.notes || '',
        is_approved: true
      };
      if (isValidUUID(sale.id)) {
        payload.id = sale.id;
      }

      const { data: upsertedSale, error: saleErr } = await this.client
        .from(TABLES.SALES)
        .upsert(payload)
        .select('id')
        .single();

      if (saleErr) throw saleErr;

      const dbSaleId = upsertedSale?.id || sale.id;

      if (sale.shares && sale.shares.length > 0 && isValidUUID(dbSaleId)) {
        await this.client.from(TABLES.SHARES).delete().eq('sale_id', dbSaleId);
        const shareRows = sale.shares.map((sh) => ({
          sale_id: dbSaleId,
          partner_id: sh.partnerId,
          percentage: sh.percentage,
          partner_share: sh.partnerShare,
          collected_share: sh.collectedShare,
          pending_share: sh.pendingShare
        }));
        await this.client.from(TABLES.SHARES).insert(shareRows);
      }
    } catch (err) {
      console.error('Failed to upsert sale to Supabase:', err);
    }
  },

  async deleteSale(saleId) {
    if (!this.client || !Store.state.syncStatus.isOnline || !isValidUUID(saleId)) return;
    try {
      await this.client.from(TABLES.SALES).delete().eq('id', saleId);
    } catch (err) {
      console.error('Failed to delete sale from Supabase:', err);
    }
  },

  async upsertSettlement(settlement) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      const payload = {
        partner_id: settlement.partner_id,
        settlement_date: settlement.settlement_date,
        amount: settlement.amount,
        note: settlement.note || ''
      };
      if (isValidUUID(settlement.id)) {
        payload.id = settlement.id;
      }
      await this.client.from(TABLES.SETTLEMENTS).upsert(payload);
    } catch (err) {
      console.error('Failed to upsert settlement to Supabase:', err);
    }
  },

  async deleteSettlement(settlementId) {
    if (!this.client || !Store.state.syncStatus.isOnline || !isValidUUID(settlementId)) return;
    try {
      await this.client.from(TABLES.SETTLEMENTS).delete().eq('id', settlementId);
    } catch (err) {
      console.error('Failed to delete settlement from Supabase:', err);
    }
  },

  async savePartners(partnersList) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      const rows = partnersList.map((p) => ({
        id: p.id,
        name: p.name,
        default_percentage: p.defaultPercentage,
        pin: p.pin,
        color: p.color
      }));
      await this.client.from(TABLES.PARTNERS).upsert(rows);
    } catch (err) {
      console.error('Failed to save partners to Supabase:', err);
    }
  },

  async saveSettings(settings) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      await this.client.from(TABLES.SETTINGS).upsert({
        id: 'app_settings',
        data: settings
      });
    } catch (err) {
      console.error('Failed to save settings to Supabase:', err);
    }
  },

  async upsertCompanyFund(fund) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      const payload = { fund_date: fund.fund_date, amount: fund.amount, note: fund.note || '' };
      if (isValidUUID(fund.id)) payload.id = fund.id;
      await this.client.from(TABLES.COMPANY_FUNDS).upsert(payload);
    } catch (err) {
      console.error('Failed to upsert company fund:', err);
    }
  },

  async deleteCompanyFund(fundId) {
    if (!this.client || !Store.state.syncStatus.isOnline || !isValidUUID(fundId)) return;
    try {
      await this.client.from(TABLES.COMPANY_FUNDS).delete().eq('id', fundId);
    } catch (err) {
      console.error('Failed to delete company fund:', err);
    }
  },

  async upsertDailyExpense(exp) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      const payload = {
        expense_date: exp.expense_date,
        category: exp.category,
        title: exp.title || '',
        amount: exp.amount,
        note: exp.note || ''
      };
      if (isValidUUID(exp.id)) payload.id = exp.id;
      await this.client.from(TABLES.DAILY_EXPENSES).upsert(payload);
    } catch (err) {
      console.error('Failed to upsert daily expense:', err);
    }
  },

  async deleteDailyExpense(expId) {
    if (!this.client || !Store.state.syncStatus.isOnline || !isValidUUID(expId)) return;
    try {
      await this.client.from(TABLES.DAILY_EXPENSES).delete().eq('id', expId);
    } catch (err) {
      console.error('Failed to delete daily expense:', err);
    }
  },

  async upsertPartnerLoan(loan) {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    try {
      const payload = {
        loan_date: loan.loan_date,
        borrower_id: loan.borrower_id,
        amount: loan.amount,
        lender_shares: loan.lender_shares || [],
        note: loan.note || ''
      };
      if (isValidUUID(loan.id)) payload.id = loan.id;
      await this.client.from(TABLES.PARTNER_LOANS).upsert(payload);
    } catch (err) {
      console.error('Failed to upsert partner loan:', err);
    }
  },

  async deletePartnerLoan(loanId) {
    if (!this.client || !Store.state.syncStatus.isOnline || !isValidUUID(loanId)) return;
    try {
      await this.client.from(TABLES.PARTNER_LOANS).delete().eq('id', loanId);
    } catch (err) {
      console.error('Failed to delete partner loan:', err);
    }
  },

  async clearAllBusinessTables() {
    if (!this.client || !Store.state.syncStatus.isOnline) return;
    const dummyUuid = '00000000-0000-0000-0000-000000000000';
    try {
      await this.client.from(TABLES.SHARES).delete().neq('id', dummyUuid);
      await this.client.from(TABLES.SALES).delete().neq('id', dummyUuid);
      await this.client.from(TABLES.SETTLEMENTS).delete().neq('id', dummyUuid);
      await this.client.from(TABLES.COMPANY_FUNDS).delete().neq('id', dummyUuid);
      await this.client.from(TABLES.DAILY_EXPENSES).delete().neq('id', dummyUuid);
      await this.client.from(TABLES.PARTNER_LOANS).delete().neq('id', dummyUuid);
    } catch (err) {
      console.error('Failed to clear cloud tables:', err);
    }
  }
};

if (typeof window !== 'undefined') {
  window.SupabaseService = SupabaseService;
}
