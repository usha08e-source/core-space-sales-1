/**
 * Sales PWA - Charting Engine
 */
const ChartsService = {
  palette: ['#C8553D', '#3EC1C9', '#E8A33D', '#8A8F98', '#2FA67A', '#7A4B3F'],
  instances: {},

  getThemeTokens() {
    const isDark = document.documentElement.classList.contains('dark');
    return {
      textColor: isDark ? '#F7EDE8' : '#3A1F1A',
      mutedColor: isDark ? '#B59B92' : '#8A7068',
      gridColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(58, 31, 26, 0.08)',
      cardBg: isDark ? '#241715' : '#FFFFFF'
    };
  },

  destroy(chartKey) {
    if (this.instances[chartKey]) {
      this.instances[chartKey].destroy();
      delete this.instances[chartKey];
    }
  },

  renderAll(filteredSales = [], partners = []) {
    if (typeof Chart === 'undefined') return;
    Chart.defaults.font.family = 'Cairo, system-ui, -apple-system, sans-serif';
    Chart.defaults.font.size = 12;
    this.renderMonthlyProfitChart(filteredSales);
    this.renderProfitByPartnerChart(filteredSales, partners);
    this.renderExpensesByTypeChart(filteredSales);
    this.renderCommissionTrendChart(filteredSales);
    this.renderCollectedVsPendingChart(filteredSales);
  },

  renderMonthlyProfitChart(sales) {
    const canvas = document.getElementById('chartMonthlyProfit');
    if (!canvas) return;
    this.destroy('monthlyProfit');
    const tokens = this.getThemeTokens();
    const monthMap = {};
    sales.forEach((s) => {
      const date = new Date(s.sale_date || s.date || Date.now());
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      monthMap[key] = (monthMap[key] || 0) + (Number(s.net_profit) || 0);
    });
    const sortedKeys = Object.keys(monthMap).sort();
    const labels = sortedKeys.length > 0 ? sortedKeys : ['لا توجد بيانات'];
    const data = sortedKeys.length > 0 ? sortedKeys.map((k) => monthMap[k]) : [0];
    const formattedLabels = labels.map((k) => {
      if (k === 'لا توجد بيانات') return k;
      const [year, month] = k.split('-');
      return new Date(parseInt(year), parseInt(month) - 1, 1).toLocaleDateString('ar-EG', { month: 'short', year: 'numeric' });
    });
    this.instances.monthlyProfit = new Chart(canvas, {
      type: 'bar',
      data: { labels: formattedLabels, datasets: [{ label: 'صافي الربح', data, backgroundColor: this.palette[0], borderRadius: 10, borderSkipped: false }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { rtl: true, callbacks: { label: (ctx) => ` صافي الربح: ${Calc.formatEGP(ctx.raw)}` } } },
        scales: { x: { grid: { display: false }, ticks: { color: tokens.mutedColor } }, y: { grid: { color: tokens.gridColor }, ticks: { color: tokens.mutedColor, callback: (val) => Calc.formatNumber(val) } } }
      }
    });
  },

  renderProfitByPartnerChart(sales, partners) {
    const canvas = document.getElementById('chartProfitByPartner');
    if (!canvas) return;
    this.destroy('profitByPartner');
    const tokens = this.getThemeTokens();
    const partnerTotals = {};
    partners.forEach((p) => { partnerTotals[p.id] = { name: p.name, total: 0 }; });
    sales.forEach((s) => {
      (s.shares || []).forEach((sh) => {
        const pId = sh.partnerId || sh.partner_id;
        if (partnerTotals[pId]) partnerTotals[pId].total += Number(sh.partnerShare || sh.partner_share) || 0;
      });
    });
    const labels = Object.values(partnerTotals).map((p) => p.name);
    const data = Object.values(partnerTotals).map((p) => Calc.round(p.total));
    this.instances.profitByPartner = new Chart(canvas, {
      type: 'pie',
      data: { labels, datasets: [{ data: data.some((v) => v > 0) ? data : [65, 22.5, 12.5], backgroundColor: [this.palette[0], this.palette[1], this.palette[2]], borderColor: tokens.cardBg, borderWidth: 2 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', rtl: true, labels: { color: tokens.textColor, font: { weight: '700' } } }, tooltip: { rtl: true, callbacks: { label: (ctx) => ` ${ctx.label}: ${Calc.formatEGP(ctx.raw)}` } } } }
    });
  },

  renderExpensesByTypeChart(sales) {
    const canvas = document.getElementById('chartExpensesByType');
    if (!canvas) return;
    this.destroy('expensesByType');
    const tokens = this.getThemeTokens();
    let ads = 0, trans = 0, other = 0;
    sales.forEach((s) => { ads += Number(s.expense_ads) || 0; trans += Number(s.expense_transport) || 0; other += Number(s.expense_other) || 0; });
    const data = [Calc.round(ads), Calc.round(trans), Calc.round(other)];
    this.instances.expensesByType = new Chart(canvas, {
      type: 'doughnut',
      data: { labels: ['مصاريف إعلانات', 'مصاريف مواصلات', 'مصاريف أخرى'], datasets: [{ data: data.some((v) => v > 0) ? data : [1, 1, 1], backgroundColor: [this.palette[0], this.palette[1], this.palette[2]], borderColor: tokens.cardBg, borderWidth: 2, cutout: '65%' }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', rtl: true, labels: { color: tokens.textColor, font: { weight: '700' } } }, tooltip: { rtl: true, callbacks: { label: (ctx) => ` ${ctx.label}: ${Calc.formatEGP(ctx.raw)}` } } } }
    });
  },

  renderCommissionTrendChart(sales) {
    const canvas = document.getElementById('chartCommissionTrend');
    if (!canvas) return;
    this.destroy('commissionTrend');
    const tokens = this.getThemeTokens();
    const sortedSales = [...sales].sort((a, b) => new Date(a.sale_date || a.date) - new Date(b.sale_date || b.date));
    const labels = sortedSales.map((s) => new Date(s.sale_date || s.date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' }));
    const data = sortedSales.map((s) => Number(s.total_commission) || 0);
    this.instances.commissionTrend = new Chart(canvas, {
      type: 'line',
      data: { labels: labels.length > 0 ? labels : ['لا توجد عمليات'], datasets: [{ label: 'إجمالي العمولة', data: data.length > 0 ? data : [0], borderColor: this.palette[1], backgroundColor: 'rgba(62, 193, 201, 0.12)', fill: true, tension: 0.35, pointBackgroundColor: this.palette[1], pointRadius: 4, pointHoverRadius: 6 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { rtl: true, callbacks: { label: (ctx) => ` العمولة: ${Calc.formatEGP(ctx.raw)}` } } }, scales: { x: { grid: { display: false }, ticks: { color: tokens.mutedColor } }, y: { grid: { color: tokens.gridColor }, ticks: { color: tokens.mutedColor, callback: (val) => Calc.formatNumber(val) } } } }
    });
  },

  renderCollectedVsPendingChart(sales) {
    const canvas = document.getElementById('chartCollectedVsPending');
    if (!canvas) return;
    this.destroy('collectedVsPending');
    const tokens = this.getThemeTokens();
    const recentSales = [...sales].sort((a, b) => new Date(b.sale_date || b.date) - new Date(a.sale_date || a.date)).slice(0, 7).reverse();
    const labels = recentSales.map((s) => ((s.property || 'عقار').length > 18 ? s.property.substring(0, 18) + '...' : s.property || 'عقار'));
    const collectedData = recentSales.map((s) => Number(s.total_collected) || 0);
    const pendingData = recentSales.map((s) => Number(s.remaining_commission) || 0);
    this.instances.collectedVsPending = new Chart(canvas, {
      type: 'bar',
      data: { labels: labels.length > 0 ? labels : ['لا توجد عمليات'], datasets: [{ label: 'المحصل كاش', data: collectedData.length > 0 ? collectedData : [0], backgroundColor: '#1E9E6B', borderRadius: 8 }, { label: 'المعلق من الباقي', data: pendingData.length > 0 ? pendingData : [0], backgroundColor: '#DE932A', borderRadius: 8 }] },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', rtl: true, labels: { color: tokens.textColor, font: { weight: '700' } } }, tooltip: { rtl: true, callbacks: { label: (ctx) => ` ${ctx.dataset.label}: ${Calc.formatEGP(ctx.raw)}` } } }, scales: { x: { stacked: true, grid: { display: false }, ticks: { color: tokens.mutedColor } }, y: { stacked: true, grid: { color: tokens.gridColor }, ticks: { color: tokens.mutedColor, callback: (val) => Calc.formatNumber(val) } } } }
    });
  }
};
if (typeof window !== 'undefined') window.ChartsService = ChartsService;
