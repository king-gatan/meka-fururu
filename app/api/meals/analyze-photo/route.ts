import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { pgPool } from '@/lib/pg';

export const maxDuration = 60;

const VISION_MODEL =
  process.env.GEMINI_MEAL_VISION_MODEL ||
  process.env.GEMINI_CHAT_MODEL ||
  'gemini-3.5-flash-lite';

const MAX_IMAGES = 6;
const MAX_SINGLE_BASE64_LEN = 2_000_000; // 약 1.5MB (압축 후 보통 150~300KB)
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

type IncomingImage = {
  data: string;
  mimeType: string;
};

async function fetchFrequentMenusFromDb(): Promise<string[]> {
  try {
    const res = await pgPool.query(
      `
      SELECT menu_item
      FROM v_meal_menu_suggestions
      ORDER BY eat_count DESC, last_eaten_date DESC
      LIMIT 80;
      `
    );
    return res.rows
      .map((r) => String(r.menu_item || '').trim())
      .filter(Boolean);
  } catch (err) {
    console.warn('v_meal_menu_suggestions lookup skipped:', err);
    return [];
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const rawImages: unknown[] = Array.isArray(body?.images) ? body.images : [];
    const userHint = typeof body?.hint === 'string' ? body.hint.trim() : '';
    const clientKnownMenus: string[] = Array.isArray(body?.knownMenus)
      ? body.knownMenus
          .map((m: unknown) => String(m || '').trim())
          .filter(Boolean)
      : [];

    if (rawImages.length === 0) {
      return NextResponse.json(
        { error: '분석할 식탁 사진이 비어 있습니다.' },
        { status: 400 }
      );
    }

    if (rawImages.length > MAX_IMAGES) {
      return NextResponse.json(
        { error: `한 번에 최대 ${MAX_IMAGES}장까지만 분석할 수 있습니다.` },
        { status: 400 }
      );
    }

    const validImages: IncomingImage[] = [];
    for (const item of rawImages) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const data = String(rec.data || '').trim();
      const mimeType = String(rec.mimeType || 'image/jpeg')
        .trim()
        .toLowerCase();

      if (!data || !ALLOWED_MIME_TYPES.has(mimeType)) {
        return NextResponse.json(
          { error: '지원하지 않는 이미지 형식입니다. (JPG, PNG, WebP만 가능)' },
          { status: 400 }
        );
      }
      if (data.length > MAX_SINGLE_BASE64_LEN) {
        return NextResponse.json(
          { error: '압축된 이미지 크기가 너무 큽니다. 사진 수를 줄여 다시 시도해 주세요.' },
          { status: 413 }
        );
      }
      validImages.push({
        data,
        mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
      });
    }

    const dbKnownMenus = await fetchFrequentMenusFromDb();
    const mergedKnownMenus = Array.from(
      new Set([...dbKnownMenus, ...clientKnownMenus])
    ).slice(0, 100);

    const systemInstruction = `
당신은 한국 식단 기록 앱의 음식 사진 분석 도우미입니다.
사용자가 업로드한 1장 또는 여러 장의 사진은 모두 "한 끼 식사"에서 촬영한 사진들입니다.

[메뉴 추출 규칙]
1. 모든 사진에 등장하는 실제 음식·반찬·국/찌개·음료·디저트를 한국어 메뉴명으로 간결하게 리스트업하세요.
2. 여러 장의 사진에 같은 음식이 다른 각도나 클로즈업으로 중복 등장하면 반드시 중복을 제거해 1번만 포함하세요.
3. 표기 스타일:
   - 수식어나 그릇 묘사 없이 깔끔한 메뉴명만 적으세요. (예: "흰 공기에 담긴 잡곡밥" X -> "잡곡밥" O)
   - 아래 [사용자 기존 메뉴 표기 참고 목록]에 동일한 음식이 있으면 가능한 한 해당 표기를 그대로 사용하세요.
4. 제외 항목: 물컵(맹물), 수저/젓가락, 냅킨, 빈 그릇, 소스/양념 종지 단독(단, 메인 요리나 의미 있는 반찬은 포함).
5. 불확실한 항목 처리:
   - 국/찌개 종류(예: 된장찌개 vs 청국장)나 어두운 조림/나물 반찬처럼 사진만으로 확신이 떨어지는 메뉴는 가장 그럴듯한 명칭을 menu_items에 넣되, 사용자가 수정하기 쉽도록 uncertain_notes에 짧은 확인 메모를 남기세요.
   - 모든 메뉴가 명확하면 uncertain_notes는 빈 배열([])로 반환하세요.
`;

    const promptLines: string[] = [
      `첨부된 ${validImages.length}장의 식탁 사진은 모두 한 끼 식사 사진입니다. 먹은 메뉴 목록을 JSON으로 추출해 주세요.`,
    ];
    if (mergedKnownMenus.length > 0) {
      promptLines.push(
        `[사용자 기존 메뉴 표기 참고 목록]: ${mergedKnownMenus.join(', ')}`
      );
    }
    if (userHint) {
      promptLines.push(`[사용자 추가 힌트]: ${userHint}`);
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await ai.models.generateContent({
      model: VISION_MODEL,
      contents: [
        {
          role: 'user',
          parts: [
            ...validImages.map((img) => ({
              inlineData: {
                mimeType: img.mimeType,
                data: img.data,
              },
            })),
            { text: promptLines.join('\n') },
          ],
        },
      ],
      config: {
        systemInstruction,
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            menu_items: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '모든 사진에서 식별된 한 끼 식사의 고유 한국어 메뉴명 배열 (중복 제거)',
            },
            uncertain_notes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                '식별이 애매해 사용자 확인이 필요한 메뉴에 대한 짧은 메모 배열 (없으면 빈 배열)',
            },
          },
          required: ['menu_items', 'uncertain_notes'],
        },
      },
    });

    const rawText = (response.text || '').trim();
    let parsed: { menu_items?: unknown; uncertain_notes?: unknown } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('AI 응답을 JSON으로 해석하지 못했습니다.');
      }
    }

    const menuItems = Array.from(
      new Set(
        (Array.isArray(parsed.menu_items) ? parsed.menu_items : [])
          .map((m) => String(m || '').trim().replace(/\s+/g, ' '))
          .filter(Boolean)
      )
    );

    const uncertainNotes = (
      Array.isArray(parsed.uncertain_notes) ? parsed.uncertain_notes : []
    )
      .map((n) => String(n || '').trim())
      .filter(Boolean);

    return NextResponse.json({
      menu_items: menuItems,
      uncertain_notes: uncertainNotes,
      model: VISION_MODEL,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('Meal Photo Analyze API Error:', err);

    if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
      return NextResponse.json(
        {
          error:
            'Gemini 무료 티어 호출 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.',
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: errMsg || '식탁 사진 분석 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}