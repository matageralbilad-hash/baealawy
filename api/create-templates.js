export default async function handler(req, res) {
  const token = (process.env.WHATSAPP_TOKEN || '').trim();
  const wabaId = '3051630731853959';

  if (!token) {
    return res.status(500).json({ error: 'WHATSAPP_TOKEN missing in Vercel env' });
  }

  const templates = [
    {
      name: 'clinic_booking_confirmed',
      language: 'ar',
      category: 'UTILITY',
      components: [
        {
          type: 'BODY',
          text: 'مرحباً {{1}}، تم تأكيد حجزك في عيادة قود كود بنجاح.\nرقم التذكرة: #{{2}}\nالطبيب: {{3}}\nالموعد: {{4}}\nنتمنى لك دوام الصحة والعافية.',
          example: {
            body_text: [['عبدالله', 'GC-109', 'د. أحمد السقاف', '2026-12-17 الساعة 16:00']]
          }
        }
      ]
    },
    {
      name: 'clinic_queue_turn',
      language: 'ar',
      category: 'UTILITY',
      components: [
        {
          type: 'BODY',
          text: 'تنبيه من عيادة قود كود:\nمرحباً {{1}}، تذكرتك رقم #{{2}} لدى {{3}} هي التالية الآن في الدور.\nيرجى التوجه إلى العيادة للاستعداد للدخول.',
          example: {
            body_text: [['عبدالله', 'GC-109', 'د. أحمد السقاف']]
          }
        }
      ]
    }
  ];

  const results = [];

  for (const tpl of templates) {
    const metaRes = await fetch(`https://graph.facebook.com/v22.0/${wabaId}/message_templates`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(tpl)
    });
    const data = await metaRes.json();
    results.push({ name: tpl.name, status: metaRes.status, data });
  }

  return res.status(200).json({ ok: true, results });
}