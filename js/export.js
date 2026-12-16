/**
 * Sales PWA - Export & Sharing Services
 */
const ExportService = {
  shareStatementViaWhatsApp(statement, partner) {
    const pName = partner ? partner.name : 'الشريك';
    const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    let msg = `*📊 كشف حساب الشريك: ${pName}*\n🏢 *CORE SPACE SALES - إدارة عمولات العقارات*\n📅 *تاريخ التقرير:* ${today}\n═══════════════════════\n\n`;
    msg += `*💰 ملخص الحساب المالي:*\n• إجمالي المستحق: *${Calc.formatEGP(statement.totalEntitled)}*\n• المحصل كاش: *${Calc.formatEGP(statement.collectedShare)}* 🟢\n• المسدد (المسحوبات): *${Calc.formatEGP(statement.paidOut)}* 💸\n• *الرصيد المتاح للصرف:* *${Calc.formatEGP(statement.balanceDue)}* ⭐️\n• المعلق: *${Calc.formatEGP(statement.pendingShare)}* ⏳\n\n`;
    msg += `═══════════════════════\n*📋 العمليات (${statement.sales.length}):*\n`;
    statement.sales.forEach((s, idx) => {
      msg += `\n*${idx + 1}. ${s.property}*\n  - التاريخ: ${s.date} | النسبة: ${s.percentage}%\n  - حصتك: ${Calc.formatEGP(s.partnerShare)} | المحصل: ${Calc.formatEGP(s.collectedShare)} | المعلق: ${Calc.formatEGP(s.pendingShare)}\n`;
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  },

  exportStatementPDF(statement, partner) {
    const pName = partner ? partner.name : 'الشريك';
    const printArea = document.getElementById('printableArea');
    if (!printArea) return;
    const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    let salesRows = '';
    statement.sales.forEach((s, i) => {
      salesRows += `<tr><td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:center;">${i + 1}</td><td style="padding:10px;border-bottom:1px solid #EADBCE;">${s.date}</td><td style="padding:10px;border-bottom:1px solid #EADBCE;font-weight:800;">${s.property}</td><td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:center;">${s.percentage}%</td><td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:left;font-weight:800;">${Calc.formatEGP(s.partnerShare)}</td><td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:left;color:#1E9E6B;font-weight:800;">${Calc.formatEGP(s.collectedShare)}</td><td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:left;color:#DE932A;font-weight:800;">${Calc.formatEGP(s.pendingShare)}</td></tr>`;
    });
    printArea.innerHTML = `<div style="font-family:'Cairo',sans-serif;direction:rtl;color:#2D1A16;padding:24px;"><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #C8553D;padding-bottom:16px;margin-bottom:24px;"><div><h1 style="margin:0;font-size:26px;color:#C8553D;font-weight:900;">CORE SPACE SALES | كشف حساب الشريك</h1></div><div style="text-align:left;"><div style="display:inline-block;background-color:#3EC1C9;color:#fff;padding:6px 16px;border-radius:20px;font-weight:800;">${pName}</div><div style="color:#806861;font-size:12px;margin-top:6px;">${today}</div></div></div><table style="width:100%;border-collapse:collapse;font-size:13px;"><thead><tr style="background-color:#C8553D;color:#fff;"><th style="padding:10px;">#</th><th style="padding:10px;">التاريخ</th><th style="padding:10px;">العقار</th><th style="padding:10px;">النسبة</th><th style="padding:10px;">الحصة</th><th style="padding:10px;">المحصل</th><th style="padding:10px;">المعلق</th></tr></thead><tbody>${salesRows}</tbody></table></div>`;
    window.print();
  },

  exportCompanyReportToExcel(funds = [], expenses = []) {
    if (typeof XLSX === 'undefined') { alert('مكتبة الإكسيل قيد التحميل'); return; }
    const catLabel = { ads: 'مصاريف إعلانية', transportation: 'مصاريف مواصلات', subscriptions: 'اشتراكات', other: 'مصاريف أخرى', profit_payout: 'صرف أرباح شركاء', company_loan: 'سلف من الشركة' };
    const expRows = expenses.map((e, idx) => ({
      '#': idx + 1,
      'التاريخ': e.expense_date,
      'البند / النوع': catLabel[e.category] || 'مصاريف أخرى',
      'اسم المصروف (بتاعة إيه)': e.title || '-',
      'القيمة (ج.م)': Number(e.amount) || 0,
      'ملاحظات': e.note || ''
    }));
    const fundRows = funds.map((f, idx) => ({
      '#': idx + 1,
      'تاريخ الإيداع': f.fund_date,
      'المبلغ المودع (ج.م)': Number(f.amount) || 0,
      'البيان': f.note || ''
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), 'المصاريف اليومية');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fundRows), 'إيداعات رصيد الشركة');
    XLSX.writeFile(wb, `تقرير_رصيد_الشركة_${new Date().toISOString().split('T')[0]}.xlsx`);
  },

  exportCompanyReportPDF(summary, expenses = [], funds = []) {
    const printArea = document.getElementById('printableArea');
    if (!printArea) return;
    const catLabel = { ads: 'مصاريف إعلانية', transportation: 'مصاريف مواصلات', subscriptions: 'اشتراكات', other: 'مصاريف أخرى', profit_payout: 'صرف أرباح شركاء', company_loan: 'سلف من الشركة' };
    const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const expRows = expenses.map((e, i) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;text-align:center;">${i + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;">${e.expense_date}</td>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;font-weight:700;">${catLabel[e.category] || 'أخرى'}</td>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;font-weight:800;">${e.title || '-'}</td>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;color:#C8553D;font-weight:800;">${Calc.formatEGP(e.amount)}</td>
        <td style="padding:8px;border-bottom:1px solid #EADBCE;">${e.note || '-'}</td>
      </tr>`).join('');
    printArea.innerHTML = `
      <div style="font-family:'Cairo',sans-serif;direction:rtl;color:#2D1A16;padding:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #C8553D;padding-bottom:14px;margin-bottom:20px;">
          <div>
            <h1 style="margin:0;font-size:24px;color:#C8553D;font-weight:900;">CORE SPACE SALES | تقرير رصيد الشركة والمصاريف اليومية</h1>
          </div>
          <div style="font-size:12px;color:#806861;">${today}</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:20px;text-align:center;">
          <div style="background:#FAF4F0;padding:12px;border-radius:12px;"><div>إجمالي رصيد الشركة</div><strong style="font-size:16px;">${Calc.formatEGP(summary.totalFunds)}</strong></div>
          <div style="background:#FAF4F0;padding:12px;border-radius:12px;"><div>إجمالي المصاريف اليومية</div><strong style="font-size:16px;color:#C8553D;">${Calc.formatEGP(summary.totalExpenses)}</strong></div>
          <div style="background:#EBF8F9;padding:12px;border-radius:12px;border:2px solid #3EC1C9;"><div>الرصيد المتبقي الحالي</div><strong style="font-size:18px;color:#156267;">${Calc.formatEGP(summary.remainingBalance)}</strong></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;">
          <thead><tr style="background:#C8553D;color:#fff;"><th style="padding:8px;">#</th><th style="padding:8px;">التاريخ</th><th style="padding:8px;">البند</th><th style="padding:8px;">اسم المصروف (بتاعة إيه)</th><th style="padding:8px;">القيمة</th><th style="padding:8px;">ملاحظات</th></tr></thead>
          <tbody>${expRows || '<tr><td colspan="6" style="padding:16px;text-align:center;">لا توجد مصاريف مسجلة</td></tr>'}</tbody>
        </table>
      </div>`;
    window.print();
  },

  exportSalesToExcel(sales = [], partners = [], settlements = []) {
    if (typeof XLSX === 'undefined') { alert('مكتبة الإكسيل قيد التحميل'); return; }
    const salesData = sales.map((s, idx) => ({
      '#': idx + 1, 'تاريخ العملية': s.sale_date || s.date, 'العقار': s.property,
      'صاحب الشقة': s.seller_name || '', 'المشتري': s.buyer_name || '',
      'إجمالي العمولة': s.total_commission, 'المحصل كاش': s.total_collected, 'المتبقي': s.remaining_commission,
      'إجمالي المصروفات': s.total_expenses, 'صافي الربح': s.net_profit
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(salesData), 'العمليات');
    XLSX.writeFile(wb, `تقرير_مبيعات_${new Date().toISOString().split('T')[0]}.xlsx`);
  },

  exportSingleSalePDF(sale, partners = [], loans = []) {
    const printArea = document.getElementById('printableArea');
    if (!printArea || !sale) return;

    const saleLoans = (loans || []).filter(
      (l) => l.note && sale.property && l.note.includes(sale.property)
    );
    const loansHtml = saleLoans.length > 0 ? `
      <div style="background:#FAF4F0;border:1px solid #C8553D;border-right:4px solid #C8553D;border-radius:10px;padding:12px;margin-bottom:16px;">
        <h4 style="margin:0 0 8px 0;font-size:13px;font-weight:900;color:#C8553D;">🤝 السلف الناتجة عن تسليم كاش هذه العملية:</h4>
        <div style="space-y:4px;font-size:12px;">
          ${saleLoans.map((ln) => {
            const b = partners.find((p) => p.id === ln.borrower_id);
            const lendersTxt = (ln.lender_shares || []).map((ls) => {
              const lp = partners.find((p) => p.id === ls.partnerId);
              return `${lp?.name || ls.partnerName}: <strong>${Calc.formatEGP(ls.amount)}</strong>`;
            }).join(' • ');
            return `<div style="padding:4px 0;">• <strong>سلفة ${b?.name || ln.borrower_id}:</strong> <strong style="color:#C8553D;">${Calc.formatEGP(ln.amount)}</strong> (من ${lendersTxt})</div>`;
          }).join('')}
        </div>
      </div>` : '';

    const statusText =
      sale.status === 'fully_collected'
        ? '✅ محصل بالكامل'
        : sale.status === 'partial'
        ? '🟡 محصل جزئياً'
        : '🟠 معلق';

    const today = new Date().toLocaleDateString('ar-EG', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    const shareRows = (sale.shares || []).map((sh) => {
      const pObj = partners.find((p) => p.id === (sh.partnerId || sh.partner_id));
      return `
        <tr>
          <td style="padding:10px;border-bottom:1px solid #EADBCE;font-weight:800;">${pObj?.name || sh.partnerName || sh.partnerId}</td>
          <td style="padding:10px;border-bottom:1px solid #EADBCE;text-align:center;font-weight:700;">${sh.percentage}%</td>
          <td style="padding:10px;border-bottom:1px solid #EADBCE;color:#1E9E6B;font-weight:800;">${Calc.formatEGP(sh.collectedShare)}</td>
          <td style="padding:10px;border-bottom:1px solid #EADBCE;color:#DE932A;font-weight:800;">${Calc.formatEGP(sh.pendingShare)}</td>
          <td style="padding:10px;border-bottom:1px solid #EADBCE;font-weight:900;color:#C8553D;">${Calc.formatEGP(sh.partnerShare)}</td>
        </tr>`;
    }).join('');

    printArea.innerHTML = `
      <div style="font-family:'Cairo',sans-serif;direction:rtl;color:#2D1A16;padding:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #C8553D;padding-bottom:14px;margin-bottom:20px;">
          <div>
            <h1 style="margin:0;font-size:24px;color:#C8553D;font-weight:900;">CORE SPACE SALES | تقرير تفاصيل عملية بيع</h1>
            <p style="margin:4px 0 0 0;color:#806861;font-size:13px;">تقرير معتمد ومفصل لشركاء العملية</p>
          </div>
          <div style="text-align:left;">
            <div style="display:inline-block;background-color:#3EC1C9;color:#fff;padding:5px 14px;border-radius:20px;font-weight:800;font-size:12px;">${statusText}</div>
            <div style="color:#806861;font-size:11px;margin-top:6px;">تاريخ الطباعة: ${today}</div>
          </div>
        </div>

        <div style="background:#FAF4F0;border:1px solid #EADBCE;border-radius:14px;padding:16px;margin-bottom:18px;">
          <h2 style="margin:0 0 10px 0;font-size:18px;color:#C8553D;font-weight:900;">🏢 ${sale.property}</h2>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:10px;font-size:13px;">
            <div><strong>تاريخ العملية:</strong> ${sale.sale_date || '-'}</div>
            <div><strong>قيمة البيع الإجمالية:</strong> ${sale.sale_value ? Calc.formatEGP(sale.sale_value) : 'غير محددة'}</div>
            <div><strong>اسم صاحب الشقة (البائع):</strong> ${sale.seller_name || '-'}</div>
            <div><strong>اسم المشتري:</strong> ${sale.buyer_name || '-'}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px;text-align:center;">
          <div style="background:#fff;border:1px solid #EADBCE;border-radius:12px;padding:10px;">
            <div style="font-size:11px;color:#806861;">إجمالي العمولة</div>
            <div style="font-size:16px;font-weight:900;">${Calc.formatEGP(sale.total_commission)}</div>
          </div>
          <div style="background:#fff;border:1px solid #1E9E6B;border-radius:12px;padding:10px;">
            <div style="font-size:11px;color:#1E9E6B;">المبلغ المحصل كاش</div>
            <div style="font-size:16px;font-weight:900;color:#1E9E6B;">${Calc.formatEGP(sale.total_collected)}</div>
          </div>
          <div style="background:#fff;border:1px solid #DE932A;border-radius:12px;padding:10px;">
            <div style="font-size:11px;color:#DE932A;">المبلغ المتبقي (معلق)</div>
            <div style="font-size:16px;font-weight:900;color:#DE932A;">${Calc.formatEGP(sale.remaining_commission)}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:20px;text-align:center;font-size:12px;">
          <div style="background:#FAF4F0;border-radius:10px;padding:10px;">
            <div style="color:#806861;">بركة وصدقة (2.5%)</div>
            <strong style="color:#1E9E6B;">${Calc.formatEGP(sale.expense_ads || 0)}</strong>
          </div>
          <div style="background:#FAF4F0;border-radius:10px;padding:10px;">
            <div style="color:#806861;">تغذية رصيد الشركة</div>
            <strong style="color:#156267;">${Calc.formatEGP(sale.expense_transport || 0)}</strong>
          </div>
          <div style="background:#FAF4F0;border-radius:10px;padding:10px;">
            <div style="color:#806861;">مصاريف أخرى للعملية</div>
            <strong style="color:#C8553D;">${Calc.formatEGP(sale.expense_other || 0)}</strong>
          </div>
          <div style="background:#EBF8F9;border:1px solid #3EC1C9;border-radius:10px;padding:10px;">
            <div style="color:#156267;font-weight:700;">صافي الربح الموزع</div>
            <strong style="color:#156267;font-size:14px;">${Calc.formatEGP(sale.net_profit)}</strong>
          </div>
        </div>

        <h3 style="font-size:15px;font-weight:800;color:#C8553D;margin-bottom:10px;">🤝 توزيع الأرباح بين الشركاء</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
          <thead>
            <tr style="background:#C8553D;color:#fff;">
              <th style="padding:10px;text-align:right;border-radius:0 8px 8px 0;">الشريك</th>
              <th style="padding:10px;text-align:center;">النسبة</th>
              <th style="padding:10px;text-align:right;">المحصل كاش</th>
              <th style="padding:10px;text-align:right;">المعلق من الباقي</th>
              <th style="padding:10px;text-align:right;border-radius:8px 0 0 8px;">إجمالي الحصة</th>
            </tr>
          </thead>
          <tbody>${shareRows}</tbody>
        </table>

        ${loansHtml}

        ${sale.notes ? `
          <div style="background:#FAF4F0;border-right:4px solid #C8553D;padding:12px;border-radius:8px;font-size:12px;margin-bottom:16px;">
            <strong>📝 ملاحظات وتفاصيل إضافية:</strong> ${sale.notes}
          </div>` : ''}

        <div style="border-top:1px solid #EADBCE;padding-top:10px;display:flex;justify-content:space-between;color:#806861;font-size:11px;">
          <span>CORE SPACE SALES - نظام إدارة المبيعات والعمولات العقارية</span>
          <span>تم الاستخراج آلياً</span>
        </div>
      </div>`;

    const prevTitle = document.title;
    document.title = `تقرير_${(sale.property || 'عملية').replace(/[\\/:*?"<>|]/g, '_')}`;
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 500);
  }
};
if (typeof window !== 'undefined') window.ExportService = ExportService;
