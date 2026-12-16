export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Vercel Environment Variables' });
  }

  try {
    const { symptoms, specialties } = req.body || {};
    if (!symptoms || typeof symptoms !== 'string' || symptoms.trim().length < 3) {
      return res.status(400).json({ error: 'يرجى كتابة الأعراض بشكل واضح' });
    }

    const specsList = Array.isArray(specialties) && specialties.length
      ? specialties.map(s => `${s.id}: ${s.name}`).join('\n')
      : `sp_dental: طب وجراحة وتجميل الأسنان
sp_cardio: الباطنية والقلب والأوعية الدموية
sp_peds: طب الأطفال وحديثي الولادة
sp_obgyn: أمراض النساء والتوليد
sp_ortho: جراحة العظام والمفاصل والعمود الفقري
sp_derm: الأمراض الجلدية والتجميل والليزر
sp_eye: طب وجراحة العيون
sp_ent: الأنف والأذن والحنجرة
sp_lab: المختبر والتحاليل الطبية الشاملة
sp_radio: الأشعة التشخيصية والسونار
sp_physio: العلاج الطبيعي وإعادة التأهيل
sp_gp: الطب العام والطوارئ السريعة`;

    const prompt = `أنت مساعد طبي ذكي في "عيادة قود كود".
اقرأ شكوى المريض التالية بعناية وقدم له:
1. "diagnosis": تشخيصاً طبياً أولياً سريعاً ووصفاً واضحاً ومطمئناً لحالته والأسباب المحتملة (في جملتين إلى ثلاث جمل باللغة العربية الفصحى السهلة).
2. "advice": مصفوفة من 3 نصائح عملية وآمنة يمكن للمريض اتباعها مؤقتاً حتى موعد زيارته للطبيب (بدون وصف أدوية قوية أو جرعات دوائية).
3. "specialtyId": معرف التخصص الأنسب تماماً من القائمة المرفقة أدناه فقط.
4. "reason": جملة قصيرة توضح لماذا هذا التخصص هو الأنسب لحالته.

أرجع النتيجة بصيغة JSON صالحة فقط بدون أي نص إضافي أو علامات Markdown بهذا الشكل تماماً:
{
  "diagnosis": "...",
  "advice": ["نصيحة 1", "نصيحة 2", "نصيحة 3"],
  "specialtyId": "sp_...",
  "reason": "..."
}

قائمة التخصصات المتاحة في العيادة:
${specsList}

شكوى المريض: "${symptoms.trim()}"`;

    const requestBody = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.3
      }
    });

    // مفاتيح AQ. غالباً تكون مفاتيح Vertex AI Express Mode، بينما مفاتيح AIza تكون مفاتيح Gemini Developer API
    const isVertexExpressKey = apiKey.startsWith('AQ.');

    const endpoints = isVertexExpressKey
      ? [
          {
            name: 'vertex-express-2.5-flash',
            url: `https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
            headers: { 'Content-Type': 'application/json' }
          },
          {
            name: 'gemini-dev-query-key',
            url: `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
            headers: { 'Content-Type': 'application/json' }
          }
        ]
      : [
          {
            name: 'gemini-dev-header-key',
            url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey
            }
          }
        ];

    let lastStatus = 502;
    let lastErrorText = '';
    let data = null;

    for (const ep of endpoints) {
      const geminiRes = await fetch(ep.url, {
        method: 'POST',
        headers: ep.headers,
        body: requestBody
      });

      if (geminiRes.ok) {
        data = await geminiRes.json();
        break;
      } else {
        lastStatus = geminiRes.status;
        lastErrorText = await geminiRes.text();
        console.error(`Gemini API Error (${ep.name}):`, lastStatus, lastErrorText);
      }
    }

    if (!data) {
      return res.status(502).json({
        error: 'Gemini API request failed',
        status: lastStatus,
        details: lastErrorText.slice(0, 500)
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    return res.status(200).json(parsed);
  } catch (err) {
    console.error('Triage Handler Error:', err);
    return res.status(500).json({ error: 'Internal Server Error', details: err.message });
  }
}
