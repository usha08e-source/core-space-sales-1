const { Pool } = require('pg');

let pool;
function getPool() {
  if (!pool) {
    const connStr = process.env.DATABASE_URL;
    if (!connStr) {
      throw new Error('DATABASE_URL environment variable is not set in Vercel');
    }
    pool = new Pool({
      connectionString: connStr,
      max: 5,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 8000
    });
  }
  return pool;
}

const isValidUUID = (val) =>
  typeof val === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  try {
    const db = getPool();

    if (req.method === 'GET') {
      const [partners, sales, shares, settlements, funds, dailyExp, loans] = await Promise.all([
        db.query('SELECT * FROM public.sales_pwa_partners'),
        db.query('SELECT * FROM public.sales_pwa_sales ORDER BY sale_date DESC, created_at DESC'),
        db.query('SELECT * FROM public.sales_pwa_shares'),
        db.query('SELECT * FROM public.sales_pwa_settlements ORDER BY settlement_date DESC, created_at DESC'),
        db.query('SELECT * FROM public.sales_pwa_company_funds ORDER BY fund_date DESC, created_at DESC'),
        db.query('SELECT * FROM public.sales_pwa_daily_expenses ORDER BY expense_date DESC, created_at DESC'),
        db.query('SELECT * FROM public.sales_pwa_partner_loans ORDER BY loan_date DESC, created_at DESC')
      ]);

      return res.status(200).json({
        ok: true,
        partners: partners.rows,
        sales: sales.rows,
        shares: shares.rows,
        settlements: settlements.rows,
        companyFunds: funds.rows,
        dailyExpenses: dailyExp.rows,
        partnerLoans: loans.rows
      });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
      const { action, data } = body;

      if (action === 'upsertSale' && data) {
        const s = data;
        const saleId = isValidUUID(s.id) ? s.id : null;
        const result = await db.query(
          `INSERT INTO public.sales_pwa_sales (
            id, sale_date, property, seller_name, buyer_name, sale_value,
            total_commission, total_collected, remaining_commission,
            expense_ads, expense_transport, expense_other, total_expenses,
            net_profit, status, notes, is_approved
          ) VALUES (
            COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6,
            $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, true
          )
          ON CONFLICT (id) DO UPDATE SET
            sale_date = EXCLUDED.sale_date,
            property = EXCLUDED.property,
            seller_name = EXCLUDED.seller_name,
            buyer_name = EXCLUDED.buyer_name,
            sale_value = EXCLUDED.sale_value,
            total_commission = EXCLUDED.total_commission,
            total_collected = EXCLUDED.total_collected,
            remaining_commission = EXCLUDED.remaining_commission,
            expense_ads = EXCLUDED.expense_ads,
            expense_transport = EXCLUDED.expense_transport,
            expense_other = EXCLUDED.expense_other,
            total_expenses = EXCLUDED.total_expenses,
            net_profit = EXCLUDED.net_profit,
            status = EXCLUDED.status,
            notes = EXCLUDED.notes,
            updated_at = now()
          RETURNING id`,
          [
            saleId,
            s.sale_date,
            s.property,
            s.seller_name || '',
            s.buyer_name || '',
            Number(s.sale_value) || 0,
            Number(s.total_commission) || 0,
            Number(s.total_collected) || 0,
            Number(s.remaining_commission) || 0,
            Number(s.expense_ads) || 0,
            Number(s.expense_transport) || 0,
            Number(s.expense_other) || 0,
            Number(s.total_expenses) || 0,
            Number(s.net_profit) || 0,
            s.status || 'pending',
            s.notes || ''
          ]
        );
        const dbSaleId = result.rows[0].id;
        await db.query('DELETE FROM public.sales_pwa_shares WHERE sale_id = $1', [dbSaleId]);
        for (const sh of s.shares || []) {
          await db.query(
            `INSERT INTO public.sales_pwa_shares (sale_id, partner_id, percentage, partner_share, collected_share, pending_share)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              dbSaleId,
              sh.partnerId,
              Number(sh.percentage) || 0,
              Number(sh.partnerShare) || 0,
              Number(sh.collectedShare) || 0,
              Number(sh.pendingShare) || 0
            ]
          );
        }
        return res.status(200).json({ ok: true, id: dbSaleId });
      }

      if (action === 'deleteSale' && isValidUUID(data?.id)) {
        await db.query('DELETE FROM public.sales_pwa_sales WHERE id = $1', [data.id]);
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsertSettlement' && data) {
        await db.query(
          `INSERT INTO public.sales_pwa_settlements (id, partner_id, settlement_date, amount, note)
           VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5)
           ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, note = EXCLUDED.note`,
          [isValidUUID(data.id) ? data.id : null, data.partner_id, data.settlement_date, Number(data.amount) || 0, data.note || '']
        );
        return res.status(200).json({ ok: true });
      }

      if (action === 'deleteSettlement' && isValidUUID(data?.id)) {
        await db.query('DELETE FROM public.sales_pwa_settlements WHERE id = $1', [data.id]);
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsertCompanyFund' && data) {
        await db.query(
          `INSERT INTO public.sales_pwa_company_funds (id, fund_date, amount, note)
           VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4)
           ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, note = EXCLUDED.note`,
          [isValidUUID(data.id) ? data.id : null, data.fund_date, Number(data.amount) || 0, data.note || '']
        );
        return res.status(200).json({ ok: true });
      }

      if (action === 'deleteCompanyFund' && isValidUUID(data?.id)) {
        await db.query('DELETE FROM public.sales_pwa_company_funds WHERE id = $1', [data.id]);
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsertDailyExpense' && data) {
        await db.query(
          `INSERT INTO public.sales_pwa_daily_expenses (id, expense_date, category, title, amount, note)
           VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, title = EXCLUDED.title, note = EXCLUDED.note`,
          [
            isValidUUID(data.id) ? data.id : null,
            data.expense_date,
            data.category || 'other',
            data.title || '',
            Number(data.amount) || 0,
            data.note || ''
          ]
        );
        return res.status(200).json({ ok: true });
      }

      if (action === 'deleteDailyExpense' && isValidUUID(data?.id)) {
        await db.query('DELETE FROM public.sales_pwa_daily_expenses WHERE id = $1', [data.id]);
        return res.status(200).json({ ok: true });
      }

      if (action === 'upsertPartnerLoan' && data) {
        await db.query(
          `INSERT INTO public.sales_pwa_partner_loans (id, loan_date, borrower_id, amount, lender_shares, note)
           VALUES (COALESCE($1::uuid, gen_random_uuid()), $2, $3, $4, $5::jsonb, $6)
           ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, lender_shares = EXCLUDED.lender_shares, note = EXCLUDED.note`,
          [
            isValidUUID(data.id) ? data.id : null,
            data.loan_date,
            data.borrower_id,
            Number(data.amount) || 0,
            JSON.stringify(data.lender_shares || []),
            data.note || ''
          ]
        );
        return res.status(200).json({ ok: true });
      }

      if (action === 'deletePartnerLoan' && isValidUUID(data?.id)) {
        await db.query('DELETE FROM public.sales_pwa_partner_loans WHERE id = $1', [data.id]);
        return res.status(200).json({ ok: true });
      }

      if (action === 'savePartners' && Array.isArray(data)) {
        for (const p of data) {
          await db.query(
            `INSERT INTO public.sales_pwa_partners (id, name, default_percentage, pin, color)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, default_percentage = EXCLUDED.default_percentage`,
            [p.id, p.name, Number(p.defaultPercentage) || 0, p.pin || '1111', p.color || '#C8553D']
          );
        }
        return res.status(200).json({ ok: true });
      }

      if (action === 'clearAllBusinessTables') {
        await db.query('TRUNCATE public.sales_pwa_shares, public.sales_pwa_sales, public.sales_pwa_settlements, public.sales_pwa_company_funds, public.sales_pwa_daily_expenses, public.sales_pwa_partner_loans CASCADE');
        return res.status(200).json({ ok: true });
      }

      return res.status(400).json({ ok: false, error: 'Unknown action' });
    }

    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (err) {
    console.error('API Sync Error:', err);
    return res.status(500).json({ ok: false, error: err.message });
  }
};
