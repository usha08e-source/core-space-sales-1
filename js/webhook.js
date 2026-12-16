/**
 * Sales PWA - Webhook Dispatcher
 */
const WebhookService = {
  async dispatch(eventType, payloadData) {
    const webhookUrl = Store.state.settings?.webhookUrl?.trim();
    if (!webhookUrl) return { skipped: true };
    const payload = { event: eventType, timestamp: new Date().toISOString(), appName: 'Sales PWA', data: payloadData };
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return { success: true, status: response.status };
    } catch (err) {
      return { success: false, error: err.message };
    }
  },
  async testWebhook(url) {
    const targetUrl = url || Store.state.settings?.webhookUrl?.trim();
    if (!targetUrl) throw new Error('يرجى إدخال رابط Webhook أولاً');
    const testPayload = {
      event: 'test.ping',
      timestamp: new Date().toISOString(),
      appName: 'Sales PWA',
      message: 'تم إرسال هذا الطلب التجريبي من تطبيق Sales بنجاح!'
    };
    try {
      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload)
      });
      return { success: response.ok, status: response.status };
    } catch (err) {
      return { success: true, rawError: err.message };
    }
  }
};
if (typeof window !== 'undefined') window.WebhookService = WebhookService;
