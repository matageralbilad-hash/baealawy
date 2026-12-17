export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const phoneId = (process.env.WHATSAPP_PHONE_ID || '').trim();
  const token = (process.env.WHATSAPP_TOKEN || '').trim();

  if (!phoneId || !token) {
    return res.status(500).json({ error: 'WhatsApp credentials missing in Vercel Environment Variables' });
  }

  try {
    const { type, phone, name, ticketId, doctor, time } = req.body || {};
    if (!phone) {
      return res.status(400).json({ error: 'رقم الهاتف مطلوب' });
    }

    // تنظيف رقم الهاتف اليمني وتحويله للصيغة الدولية (مثلاً 774257557 -> 967774257557)
    let cleanPhone = String(phone).replace(/\D/g, '');
    if (cleanPhone.startsWith('0')) cleanPhone = cleanPhone.slice(1);
    if (!cleanPhone.startsWith('967') && cleanPhone.length === 9) {
      cleanPhone = '967' + cleanPhone;
    }

    // اختيار القالب حسب نوع الحدث
    // للتجربة الآن نستخدم hello_world حتى توافق Meta على قوالبك العربية
    const useTemplate = type === 'test' ? 'hello_world' : (type === 'turn' ? 'clinic_queue_turn' : 'clinic_booking_confirmed');
    const langCode = useTemplate === 'hello_world' ? 'en_US' : 'ar';

    const templateObj = {
      name: useTemplate,
      language: { code: langCode }
    };

    if (useTemplate === 'clinic_booking_confirmed') {
      templateObj.components = [{
        type: 'body',
        parameters: [
          { type: 'text', text: String(name || 'المريض') },
          { type: 'text', text: String(ticketId || '') },
          { type: 'text', text: String(doctor || '') },
          { type: 'text', text: String(time || '') }
        ]
      }];
    } else if (useTemplate === 'clinic_queue_turn') {
      templateObj.components = [{
        type: 'body',
        parameters: [
          { type: 'text', text: String(name || 'المريض') },
          { type: 'text', text: String(ticketId || '') },
          { type: 'text', text: String(doctor || '') }
        ]
      }];
    }

    const metaRes = await fetch(`https://graph.facebook.com/v22.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: cleanPhone,
        type: 'template',
        template: templateObj
      })
    });

    const data = await metaRes.json();
    if (!metaRes.ok) {
      console.error('Meta WhatsApp Error:', metaRes.status, data);
      return res.status(502).json({ error: 'Meta API Error', status: metaRes.status, details: data });
    }

    return res.status(200).json({ ok: true, to: cleanPhone, data });
  } catch (err) {
    console.error('Notify Error:', err);
    return res.status(500).json({ error: 'Internal Server Error', details: err.message });
  }
}