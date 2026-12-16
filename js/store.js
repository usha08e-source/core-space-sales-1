/**
 * Sales PWA - Central State Management & Storage Layer
 * Updated with:
 * - Osha (65%), Abdelrahman (22.5%), Khodary (12.5%)
 * - Pre-configured isolated Supabase server connection
 * - Valid UUID generation for PostgreSQL compatibility
 */

const DEFAULT_SUPABASE_URL = 'http://31.220.93.65:9000';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_5P_VM3IgahU8L9piC6RKWq_cgCBwlgW';

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const Store = {
  // أوشا 65% | عبد الرحمن 22.5% | أحمد الخضري 12.5%
  defaultPartners: [
    { id: 'usha', name: 'أوشا', defaultPercentage: 65.0, pin: '1111', color: '#C8553D', role: 'me' },
    { id: 'abdelrahman', name: 'عبد الرحمن', defaultPercentage: 22.5, pin: '2222', color: '#3EC1C9', role: 'partner' },
    { id: 'khodary', name: 'أحمد الخضري', defaultPercentage: 12.5, pin: '3333', color: '#E8A33D', role: 'partner' }
  ],

  defaultSubscriptions: [
    { id: 'sub-fb-groups', name: 'جروبات فيس بوك', price: 200 },
    { id: 'sub-capcut', name: 'اشتراك كاب كات', price: 150 },
    { id: 'sub-internet', name: 'إنترنت شهري', price: 250 },
    { id: 'sub-balance', name: 'رصيد', price: 25 }
  ],

  appUsers: [
    {
      username: 'Mohamedosha_admin',
      password: 'And-a-spi3$_corespace',
      role: 'admin',
      displayName: 'أوشا (المدير)',
      color: '#C8553D'
    },
    {
      username: 'Core_space_admin',
      password: 'Core_space_login',
      role: 'viewer',
      displayName: 'مشاهدة فقط',
      color: '#8A8F98'
    },
    {
      username: 'core_space_edit',
      password: 'core_space_edit2',
      role: 'treasury',
      displayName: 'تعديل الرصيد والمصاريف',
      color: '#3EC1C9'
    }
  ],

  state: {
    partners: [],
    sales: [],
    settlements: [],
    companyFunds: [],
    dailyExpenses: [],
    partnerLoans: [],
    subscriptionsPresets: [],
    appUsers: [],
    settings: {
      supabaseUrl: DEFAULT_SUPABASE_URL,
      supabaseAnonKey: DEFAULT_SUPABASE_ANON_KEY,
      webhookUrl: '',
      pinLockEnabled: false,
      soundEnabled: true,
      theme: 'light',
      currency: 'EGP'
    },
    auth: {
      isAuthenticated: false,
      username: null,
      role: null,
      displayName: null,
      color: '#C8553D',
      currentPartnerId: 'usha'
    },
    syncStatus: {
      isOnline: navigator.onLine,
      isSupabaseConnected: false,
      isSyncing: false,
      lastSyncTime: null
    }
  },

  listeners: [],

  async init() {
    this.loadFromLocalStorage();

    // Ensure default Supabase connection is always populated if empty
    if (!this.state.settings.supabaseUrl) {
      this.state.settings.supabaseUrl = DEFAULT_SUPABASE_URL;
    }
    if (!this.state.settings.supabaseAnonKey) {
      this.state.settings.supabaseAnonKey = DEFAULT_SUPABASE_ANON_KEY;
    }

    if (
      !this.state.partners ||
      this.state.partners.length === 0 ||
      this.state.partners.some((p) => p.id === 'abdelrahman' && p.defaultPercentage === 12.5)
    ) {
      this.state.partners = JSON.parse(JSON.stringify(this.defaultPartners));
    }

    if (!this.state.subscriptionsPresets || this.state.subscriptionsPresets.length === 0) {
      this.state.subscriptionsPresets = JSON.parse(JSON.stringify(this.defaultSubscriptions));
    }

    if (!this.state.appUsers || this.state.appUsers.length === 0) {
      this.state.appUsers = JSON.parse(JSON.stringify(this.appUsers));
    }

    // Automatically remove old dummy sample records if present so user starts 100% clean
    const dummySaleIds = ['11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102'];
    const dummySettleIds = [
      '22222222-2222-4222-8222-222222222201',
      '22222222-2222-4222-8222-222222222202',
      '22222222-2222-4222-8222-222222222203'
    ];
    this.state.sales = (this.state.sales || []).filter((s) => !dummySaleIds.includes(s.id));
    this.state.settlements = (this.state.settlements || []).filter((st) => !dummySettleIds.includes(st.id));

    this.saveToLocalStorage();
    this.notify();

    window.addEventListener('online', () => {
      this.state.syncStatus.isOnline = true;
      this.notify();
      if (window.SupabaseService) window.SupabaseService.syncAll();
    });

    window.addEventListener('offline', () => {
      this.state.syncStatus.isOnline = false;
      this.notify();
    });
  },

  subscribe(callback) {
    if (typeof callback === 'function') {
      this.listeners.push(callback);
    }
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  },

  notify() {
    this.listeners.forEach((callback) => {
      try {
        callback(this.state);
      } catch (err) {
        console.error('Store notify error:', err);
      }
    });
  },

  saveToLocalStorage() {
    try {
      localStorage.setItem('sales_pwa_partners_v2', JSON.stringify(this.state.partners));
      localStorage.setItem('sales_pwa_sales_v2', JSON.stringify(this.state.sales));
      localStorage.setItem('sales_pwa_settlements_v2', JSON.stringify(this.state.settlements));
      localStorage.setItem('sales_pwa_company_funds_v2', JSON.stringify(this.state.companyFunds));
      localStorage.setItem('sales_pwa_daily_expenses_v2', JSON.stringify(this.state.dailyExpenses));
      localStorage.setItem('sales_pwa_partner_loans_v2', JSON.stringify(this.state.partnerLoans));
      localStorage.setItem('sales_pwa_subs_presets_v2', JSON.stringify(this.state.subscriptionsPresets));
      localStorage.setItem('sales_pwa_users_v2', JSON.stringify(this.state.appUsers));
      localStorage.setItem('sales_pwa_settings_v2', JSON.stringify(this.state.settings));
      localStorage.setItem('sales_pwa_auth_v2', JSON.stringify(this.state.auth));
    } catch (e) {
      console.error('Error saving to localStorage:', e);
    }
  },

  loadFromLocalStorage() {
    try {
      const p = localStorage.getItem('sales_pwa_partners_v2');
      const s = localStorage.getItem('sales_pwa_sales_v2');
      const st = localStorage.getItem('sales_pwa_settlements_v2');
      const cf = localStorage.getItem('sales_pwa_company_funds_v2');
      const de = localStorage.getItem('sales_pwa_daily_expenses_v2');
      const pl = localStorage.getItem('sales_pwa_partner_loans_v2');
      const sp = localStorage.getItem('sales_pwa_subs_presets_v2');
      const us = localStorage.getItem('sales_pwa_users_v2');
      const set = localStorage.getItem('sales_pwa_settings_v2');
      const auth = localStorage.getItem('sales_pwa_auth_v2');

      if (p) this.state.partners = JSON.parse(p);
      if (s) this.state.sales = JSON.parse(s);
      if (st) this.state.settlements = JSON.parse(st);
      if (cf) this.state.companyFunds = JSON.parse(cf);
      if (de) this.state.dailyExpenses = JSON.parse(de);
      if (pl) this.state.partnerLoans = JSON.parse(pl);
      if (sp) this.state.subscriptionsPresets = JSON.parse(sp);
      if (us) this.state.appUsers = JSON.parse(us);
      else this.state.appUsers = JSON.parse(JSON.stringify(this.appUsers));
      if (set) this.state.settings = { ...this.state.settings, ...JSON.parse(set) };
      if (auth) {
        const parsedAuth = JSON.parse(auth);
        if (parsedAuth.username && parsedAuth.isAuthenticated) {
          const usersPool = (this.state.appUsers && this.state.appUsers.length > 0) ? this.state.appUsers : this.appUsers;
          const validUser = usersPool.find((u) => u.username === parsedAuth.username);
          if (validUser) {
            this.state.auth = {
              isAuthenticated: true,
              username: validUser.username,
              role: validUser.role,
              displayName: validUser.displayName,
              color: validUser.color,
              currentPartnerId: parsedAuth.currentPartnerId || 'usha'
            };
          }
        }
      }
    } catch (e) {
      console.error('Error loading from localStorage:', e);
    }
  },

  injectSampleData() {
    const today = new Date();
    const formatDate = (daysAgo) => {
      const d = new Date(today);
      d.setDate(d.getDate() - daysAgo);
      return d.toISOString().split('T')[0];
    };

    const partners = this.state.partners;

    const s1Commission = 180000;
    const s1Collected = 180000;
    const s1Ads = 6000;
    const s1Trans = 3000;
    const s1Other = 1000;
    const s1Expenses = s1Ads + s1Trans + s1Other;
    const s1Shares = Calc.calculatePartnerSharesWithImmediateExpenseDeduction(s1Commission, s1Collected, s1Expenses, partners);

    const s2Commission = 240000;
    const s2Collected = 120000;
    const s2Ads = 12000;
    const s2Trans = 5000;
    const s2Other = 3000;
    const s2Expenses = s2Ads + s2Trans + s2Other;
    const s2Shares = Calc.calculatePartnerSharesWithImmediateExpenseDeduction(s2Commission, s2Collected, s2Expenses, partners);

    this.state.sales = [
      {
        id: '11111111-1111-4111-8111-111111111101',
        sale_date: formatDate(12),
        property: 'شقة الحلو 154 - كمبوند بالم هيلز',
        seller_name: 'أ/ سمير محمود (صاحب الشقة)',
        buyer_name: 'م/ طارق عبد العزيز',
        sale_value: 4150000,
        total_commission: s1Commission,
        total_collected: s1Collected,
        remaining_commission: 0,
        expense_ads: s1Ads,
        expense_transport: s1Trans,
        expense_other: s1Other,
        total_expenses: s1Expenses,
        net_profit: s1Commission - s1Expenses,
        status: 'fully_collected',
        notes: 'تم استلام كامل العمولة وصرف المصروفات',
        shares: s1Shares
      },
      {
        id: '11111111-1111-4111-8111-111111111102',
        sale_date: formatDate(4),
        property: 'بنتهاوس 280م - ماونتن فيو أي سيتي',
        seller_name: 'د/ شريف فوزي (البائع)',
        buyer_name: 'أ/ كريم فهمي (المشتري)',
        sale_value: 8500000,
        total_commission: s2Commission,
        total_collected: s2Collected,
        remaining_commission: 120000,
        expense_ads: s2Ads,
        expense_transport: s2Trans,
        expense_other: s2Other,
        total_expenses: s2Expenses,
        net_profit: s2Commission - s2Expenses,
        status: 'partial',
        notes: 'متبقي دفعة 120,000 ج.م تستحق عند استلام الوحدة',
        shares: s2Shares
      }
    ];

    this.state.settlements = [
      {
        id: '22222222-2222-4222-8222-222222222201',
        partner_id: 'usha',
        settlement_date: formatDate(8),
        amount: 80000,
        note: 'تحويل بنكي'
      },
      {
        id: '22222222-2222-4222-8222-222222222202',
        partner_id: 'abdelrahman',
        settlement_date: formatDate(8),
        amount: 25000,
        note: 'سحب كاش'
      },
      {
        id: '22222222-2222-4222-8222-222222222203',
        partner_id: 'khodary',
        settlement_date: formatDate(8),
        amount: 15000,
        note: 'فودافون كاش'
      }
    ];
  },

  addSale(saleData) {
    const newId = saleData.id || generateUUID();
    const sale = {
      ...saleData,
      id: newId,
      created_at: new Date().toISOString()
    };
    this.state.sales.unshift(sale);
    this.saveToLocalStorage();
    this.notify();

    if (window.WebhookService) {
      window.WebhookService.dispatch('sale.approved', sale);
    }
    if (window.SupabaseService) {
      window.SupabaseService.upsertSale(sale);
    }
    return sale;
  },

  updateSale(saleId, updatedData) {
    const idx = this.state.sales.findIndex((s) => s.id === saleId);
    if (idx !== -1) {
      this.state.sales[idx] = {
        ...this.state.sales[idx],
        ...updatedData,
        updated_at: new Date().toISOString()
      };
      this.saveToLocalStorage();
      this.notify();

      if (window.SupabaseService) {
        window.SupabaseService.upsertSale(this.state.sales[idx]);
      }
      return this.state.sales[idx];
    }
    return null;
  },

  deleteSale(saleId) {
    this.state.sales = this.state.sales.filter((s) => s.id !== saleId);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.deleteSale(saleId);
    }
  },

  getSale(saleId) {
    return this.state.sales.find((s) => s.id === saleId) || null;
  },

  addSettlement(settlementData) {
    const newSettlement = {
      id: settlementData.id || generateUUID(),
      partner_id: settlementData.partner_id || settlementData.partnerId,
      settlement_date: settlementData.settlement_date || new Date().toISOString().split('T')[0],
      amount: Number(settlementData.amount) || 0,
      note: settlementData.note || '',
      created_at: new Date().toISOString()
    };

    this.state.settlements.unshift(newSettlement);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.upsertSettlement(newSettlement);
    }
    return newSettlement;
  },

  deleteSettlement(settlementId) {
    this.state.settlements = this.state.settlements.filter((s) => s.id !== settlementId);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.deleteSettlement(settlementId);
    }
  },

  // --------------------------------------------------------------------------
  // COMPANY BALANCE & DAILY EXPENSES
  // --------------------------------------------------------------------------
  addCompanyFund(fundData) {
    const newFund = {
      id: fundData.id || generateUUID(),
      fund_date: fundData.fund_date || new Date().toISOString().split('T')[0],
      amount: Number(fundData.amount) || 0,
      note: fundData.note || '',
      created_at: new Date().toISOString()
    };
    this.state.companyFunds.unshift(newFund);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.upsertCompanyFund(newFund);
    }
    return newFund;
  },

  deleteCompanyFund(fundId) {
    this.state.companyFunds = this.state.companyFunds.filter((f) => f.id !== fundId);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.deleteCompanyFund(fundId);
    }
  },

  addDailyExpense(expenseData) {
    const newExp = {
      id: expenseData.id || generateUUID(),
      expense_date: expenseData.expense_date || new Date().toISOString().split('T')[0],
      category: expenseData.category || 'other',
      title: expenseData.title || '',
      amount: Number(expenseData.amount) || 0,
      note: expenseData.note || '',
      created_at: new Date().toISOString()
    };
    this.state.dailyExpenses.unshift(newExp);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.upsertDailyExpense(newExp);
    }
    return newExp;
  },

  deleteDailyExpense(expenseId) {
    this.state.dailyExpenses = this.state.dailyExpenses.filter((e) => e.id !== expenseId);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.deleteDailyExpense(expenseId);
    }
  },

  addSubscriptionPreset(name, price) {
    const cleanName = String(name || '').trim();
    const numPrice = Number(price) || 0;
    if (!cleanName) return null;
    const item = { id: `sub-${Date.now()}`, name: cleanName, price: numPrice };
    this.state.subscriptionsPresets.push(item);
    this.saveToLocalStorage();
    this.notify();
    return item;
  },

  // --------------------------------------------------------------------------
  // PARTNER LOANS (سلف من شريك لشريك)
  // --------------------------------------------------------------------------
  addPartnerLoan(loanData) {
    const newLoan = {
      id: loanData.id || generateUUID(),
      loan_date: loanData.loan_date || new Date().toISOString().split('T')[0],
      borrower_id: loanData.borrower_id,
      amount: Number(loanData.amount) || 0,
      lender_shares: loanData.lender_shares || [],
      note: loanData.note || '',
      created_at: new Date().toISOString()
    };
    this.state.partnerLoans.unshift(newLoan);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.upsertPartnerLoan(newLoan);
    }
    return newLoan;
  },

  deletePartnerLoan(loanId) {
    this.state.partnerLoans = this.state.partnerLoans.filter((l) => l.id !== loanId);
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.deletePartnerLoan(loanId);
    }
  },

  updatePartnerDefaults(partnersList) {
    const val = Calc.validatePercentages(partnersList);
    if (!val.isValid) {
      throw new Error(`مجموع النسب يجب أن يساوي 100% بالضبط. المجموع الحالي: ${val.sum}%`);
    }

    this.state.partners = partnersList.map((p) => ({
      ...p,
      defaultPercentage: Number(p.defaultPercentage) || 0
    }));

    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.savePartners(this.state.partners);
    }
  },

  updateSettings(newSettings) {
    this.state.settings = {
      ...this.state.settings,
      ...newSettings
    };
    this.saveToLocalStorage();
    this.notify();

    if (window.SupabaseService) {
      window.SupabaseService.saveSettings(this.state.settings);
    }
  },

  loginWithCredentials(username, password) {
    const cleanUser = String(username || '').trim();
    const cleanPass = String(password || '');
    const usersPool = (this.state.appUsers && this.state.appUsers.length > 0) ? this.state.appUsers : this.appUsers;
    const found = usersPool.find((u) => u.username === cleanUser && u.password === cleanPass);
    if (!found) return false;
    this.state.auth = {
      isAuthenticated: true,
      username: found.username,
      role: found.role,
      displayName: found.displayName,
      color: found.color,
      currentPartnerId: 'usha'
    };
    this.saveToLocalStorage();
    this.notify();
    return found;
  },

  addAppUser(userData) {
    const cleanUsername = String(userData.username || '').trim();
    if (!cleanUsername || !userData.password) throw new Error('يرجى إدخال اسم المستخدم وكلمة المرور');
    if (this.state.appUsers.some((u) => u.username.toLowerCase() === cleanUsername.toLowerCase())) {
      throw new Error('اسم المستخدم موجود بالفعل');
    }
    const roleColors = { admin: '#C8553D', treasury: '#3EC1C9', viewer: '#8A8F98' };
    const newUser = {
      username: cleanUsername,
      password: String(userData.password),
      role: userData.role || 'viewer',
      displayName: String(userData.displayName || cleanUsername).trim(),
      color: roleColors[userData.role] || '#3EC1C9'
    };
    this.state.appUsers.push(newUser);
    this.saveToLocalStorage();
    this.notify();
    return newUser;
  },

  updateAppUser(oldUsername, updated) {
    const idx = this.state.appUsers.findIndex((u) => u.username === oldUsername);
    if (idx === -1) throw new Error('المستخدم غير موجود');
    const newUsername = String(updated.username || '').trim();
    if (!newUsername || !updated.password) throw new Error('اسم المستخدم وكلمة المرور مطلوبان');
    if (newUsername !== oldUsername && this.state.appUsers.some((u) => u.username.toLowerCase() === newUsername.toLowerCase())) {
      throw new Error('اسم المستخدم الجديد مستخدم بالفعل');
    }
    const roleColors = { admin: '#C8553D', treasury: '#3EC1C9', viewer: '#8A8F98' };
    this.state.appUsers[idx] = {
      username: newUsername,
      password: String(updated.password),
      role: updated.role || this.state.appUsers[idx].role,
      displayName: String(updated.displayName || newUsername).trim(),
      color: roleColors[updated.role] || this.state.appUsers[idx].color
    };
    // If editing currently logged-in user, update active session too
    if (this.state.auth.username === oldUsername) {
      this.state.auth.username = newUsername;
      this.state.auth.role = this.state.appUsers[idx].role;
      this.state.auth.displayName = this.state.appUsers[idx].displayName;
      this.state.auth.color = this.state.appUsers[idx].color;
    }
    this.saveToLocalStorage();
    this.notify();
  },

  deleteAppUser(username) {
    if (this.state.auth.username === username) {
      throw new Error('لا يمكنك حذف الحساب الذي تستخدمه حالياً');
    }
    const target = this.state.appUsers.find((u) => u.username === username);
    if (target?.role === 'admin' && this.state.appUsers.filter((u) => u.role === 'admin').length <= 1) {
      throw new Error('يجب أن يبقى مدير واحد على الأقل في النظام');
    }
    this.state.appUsers = this.state.appUsers.filter((u) => u.username !== username);
    this.saveToLocalStorage();
    this.notify();
  },

  logout() {
    this.state.auth = {
      isAuthenticated: false,
      username: null,
      role: null,
      displayName: null,
      color: '#C8553D',
      currentPartnerId: 'usha'
    };
    this.saveToLocalStorage();
    this.notify();
  },

  exportBackupJSON() {
    const backupData = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      partners: this.state.partners,
      sales: this.state.sales,
      settlements: this.state.settlements,
      companyFunds: this.state.companyFunds,
      dailyExpenses: this.state.dailyExpenses,
      partnerLoans: this.state.partnerLoans,
      subscriptionsPresets: this.state.subscriptionsPresets,
      appUsers: this.state.appUsers,
      settings: this.state.settings
    };
    return JSON.stringify(backupData, null, 2);
  },

  importBackupJSON(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (!data.partners || !data.sales) {
        throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
      }
      this.state.partners = data.partners;
      this.state.sales = data.sales;
      this.state.settlements = data.settlements || [];
      this.state.companyFunds = data.companyFunds || [];
      this.state.dailyExpenses = data.dailyExpenses || [];
      this.state.partnerLoans = data.partnerLoans || [];
      if (data.subscriptionsPresets) this.state.subscriptionsPresets = data.subscriptionsPresets;
      if (data.appUsers) this.state.appUsers = data.appUsers;
      if (data.settings) {
        this.state.settings = { ...this.state.settings, ...data.settings };
      }
      this.saveToLocalStorage();
      this.notify();
      return true;
    } catch (err) {
      console.error('Import backup failed:', err);
      throw err;
    }
  },

  clearAllBusinessData() {
    this.state.sales = [];
    this.state.settlements = [];
    this.state.companyFunds = [];
    this.state.dailyExpenses = [];
    this.state.partnerLoans = [];
    this.saveToLocalStorage();
    this.notify();
    if (window.SupabaseService) {
      window.SupabaseService.clearAllBusinessTables();
    }
  },

  resetToDefaultData() {
    this.clearAllBusinessData();
  }
};

if (typeof window !== 'undefined') {
  window.Store = Store;
}
