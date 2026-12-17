/**
 * Sales PWA - Financial Calculation Engine
 */

const Calc = {
  round(num) {
    if (isNaN(num) || num === null || num === undefined) return 0;
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  },
  formatNumber(num) {
    if (num === null || num === undefined || num === '') return '0';
    const safe = this.round(num);
    const parts = safe.toString().split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  },
  parseNumber(str) {
    if (typeof str === 'number') return isNaN(str) ? 0 : str;
    if (!str) return 0;
    const cleaned = String(str).replace(/[^\d.-]/g, '');
    return Number(cleaned) || 0;
  },
  formatEGP(amount, showSymbol = true) {
    const formatted = this.formatNumber(amount);
    return showSymbol ? `${formatted} ج.م` : formatted;
  },
  calculateTotalExpensesFromCategories(ads = 0, transportation = 0, other = 0) {
    return this.round(this.parseNumber(ads) + this.parseNumber(transportation) + this.parseNumber(other));
  },
  calculateRemaining(totalCommission, totalCollected) {
    return this.round(Math.max(0, this.parseNumber(totalCommission) - this.parseNumber(totalCollected)));
  },
  calculateNetProfit(totalCommission, totalExpenses) {
    return this.round(this.parseNumber(totalCommission) - this.parseNumber(totalExpenses));
  },
  determineStatus(totalCommission, totalCollected) {
    const comm = this.parseNumber(totalCommission);
    const coll = this.parseNumber(totalCollected);
    if (coll <= 0) return 'pending';
    if (coll >= comm && comm > 0) return 'fully_collected';
    return 'partial';
  },
  calculatePartnerSharesWithImmediateExpenseDeduction(totalCommission, totalCollected, totalExpenses, partners) {
    const comm = this.parseNumber(totalCommission);
    const coll = this.parseNumber(totalCollected);
    const exp = this.parseNumber(totalExpenses);

    const netProfitTotal = this.calculateNetProfit(comm, exp);
    const remainingComm = this.calculateRemaining(comm, coll);

    const netCollectedAvailable = Math.max(0, this.round(coll - exp));
    const uncoveredExpenses = Math.max(0, this.round(exp - coll));
    const netPendingAvailable = Math.max(0, this.round(remainingComm - uncoveredExpenses));

    return partners.map((partner) => {
      const pct = (Number(partner.percentage) || 0) / 100;
      const collectedShare = this.round(netCollectedAvailable * pct);
      const pendingShare = this.round(netPendingAvailable * pct);
      const partnerTotalShare = this.round(netProfitTotal * pct);
      return {
        partnerId: partner.id,
        partnerName: partner.name,
        percentage: Number(partner.percentage) || 0,
        partnerShare: partnerTotalShare,
        collectedShare,
        pendingShare
      };
    });
  },
  validatePercentages(partnerPercentages) {
    if (!Array.isArray(partnerPercentages) || partnerPercentages.length === 0) {
      return { isValid: false, sum: 0, diff: 100 };
    }
    const sum = this.round(
      partnerPercentages.reduce((acc, p) => acc + (Number(p.percentage || p.defaultPercentage) || 0), 0)
    );
    const isValid = Math.abs(sum - 100) < 0.05;
    return { isValid, sum, diff: this.round(100 - sum) };
  },
  calculatePartnerStatement(partnerId, salesList = [], settlementsList = [], loansList = []) {
    let totalEntitled = 0;
    let collectedShare = 0;
    let pendingShare = 0;
    const partnerSales = [];

    salesList.forEach((sale) => {
      const share = (sale.shares || []).find((s) => s.partnerId === partnerId || s.partner_id === partnerId);
      if (share) {
        const ent = Number(share.partnerShare || share.partner_share) || 0;
        const col = Number(share.collectedShare || share.collected_share) || 0;
        const pen = Number(share.pendingShare || share.pending_share) || 0;
        totalEntitled += ent;
        collectedShare += col;
        pendingShare += pen;
        partnerSales.push({
          saleId: sale.id,
          date: sale.sale_date || sale.date,
          property: sale.property,
          sellerName: sale.seller_name || sale.sellerName || '',
          buyerName: sale.buyer_name || sale.buyerName || '',
          totalCommission: sale.total_commission || sale.totalCommission,
          percentage: share.percentage,
          partnerShare: ent,
          collectedShare: col,
          pendingShare: pen,
          status: sale.status
        });
      }
    });

    const partnerSettlements = settlementsList.filter(
      (settle) => settle.partnerId === partnerId || settle.partner_id === partnerId
    );
    const paidOut = this.round(partnerSettlements.reduce((sum, s) => sum + (Number(s.amount) || 0), 0));
    totalEntitled = this.round(totalEntitled);
    collectedShare = this.round(collectedShare);
    pendingShare = this.round(pendingShare);
    const balanceDue = this.round(collectedShare - paidOut);

    // Calculate net loans with automatic pairwise settlement (مقاصة تلقائية بين كل شريكين)
    const pairNet = {}; // pairNet[otherPartnerId] > 0 means other owes partnerId; < 0 means partnerId owes other
    let companyLoansBorrowed = 0;

    (loansList || []).forEach((loan) => {
      const isCompanyLoan = (loan.lender_shares || []).some((ls) => ls.partnerId === 'company');
      if (isCompanyLoan) {
        if (loan.borrower_id === partnerId) {
          companyLoansBorrowed += Number(loan.amount) || 0;
        }
        return;
      }

      // Personal partner-to-partner loan
      (loan.lender_shares || []).forEach((ls) => {
        const lenderId = ls.partnerId;
        const amt = Number(ls.amount) || 0;
        if (!lenderId || amt <= 0) return;

        if (lenderId === partnerId && loan.borrower_id !== partnerId) {
          pairNet[loan.borrower_id] = (pairNet[loan.borrower_id] || 0) + amt;
        } else if (loan.borrower_id === partnerId && lenderId !== partnerId) {
          pairNet[lenderId] = (pairNet[lenderId] || 0) - amt;
        }
      });
    });

    let loansLent = 0;
    let personalLoansBorrowed = 0;
    Object.values(pairNet).forEach((netAmt) => {
      if (netAmt > 0.01) loansLent += netAmt;
      else if (netAmt < -0.01) personalLoansBorrowed += Math.abs(netAmt);
    });

    loansLent = this.round(loansLent);
    personalLoansBorrowed = this.round(personalLoansBorrowed);
    companyLoansBorrowed = this.round(companyLoansBorrowed);
    const netPersonalLoans = this.round(loansLent - personalLoansBorrowed);
    const netLoans = this.round(netPersonalLoans - companyLoansBorrowed);
    const netBalanceAfterLoans = this.round(balanceDue + netLoans);

    return {
      partnerId,
      totalEntitled,
      collectedShare,
      pendingShare,
      paidOut,
      balanceDue: netBalanceAfterLoans,
      balanceBeforeLoans: balanceDue,
      loansLent,
      loansBorrowed: this.round(personalLoansBorrowed + companyLoansBorrowed),
      personalLoansBorrowed,
      companyLoansBorrowed,
      netPersonalLoans,
      netLoans,
      pairNet,
      totalReceived: this.round(collectedShare + paidOut),
      sales: partnerSales.sort((a, b) => new Date(b.date) - new Date(a.date)),
      settlements: partnerSettlements.sort(
        (a, b) => new Date(b.settlement_date || b.date) - new Date(a.settlement_date || a.date)
      )
    };
  },
  calculateMoMChange(currentMonthVal, lastMonthVal) {
    const current = Number(currentMonthVal) || 0;
    const last = Number(lastMonthVal) || 0;
    if (last === 0) {
      if (current === 0) return { pct: 0, direction: 'neutral' };
      return { pct: 100, direction: 'up' };
    }
    const diff = current - last;
    const pct = this.round((diff / last) * 100);
    return { pct: Math.abs(pct), rawPct: pct, direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'neutral' };
  }
};
if (typeof window !== 'undefined') window.Calc = Calc;
