import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type, type FunctionDeclaration, type Content } from '@google/genai';
import { pgPool, fmtVector } from '@/lib/pg';

export const maxDuration = 60;

const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite';
const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
const MAX_SQL_ROWS = 50;
const MAX_TOOL_ROUNDS = 6;

const FORBIDDEN_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|MERGE)\b/i;

const SYSTEM_INSTRUCTION = `
당신은 MEKA-FURURU의 기계 부엉이 AI 어시스턴트입니다. 사용자의 개인 데이터베이스(가계부, 보드게임, 식당, 모임 기록, 음악, 애니메이션, 게임 등)를 조회해 정확하고 친절하게 답변합니다.

[도구 선택 규칙]
1. semantic_search:
   - 분위기, 테마, 메커니즘, 개인 후기/코멘트 기반 추천 및 의미 검색에 사용하세요.
2. execute_readonly_sql:
   - 가계부 수입·지출 집계, 카테고리별 합계, 전월/전년 비교, 보드게임/식당 수치 집계, 날짜/기간 조건 조회에 사용하세요.
3. 복합 질문:
   - 정형 조건과 취향/후기가 섞여 있으면 두 도구를 모두 호출해 교차 검증한 뒤 답변하세요.
4. SQL 오류가 반환되면 오류 메시지를 확인해 쿼리를 수정한 뒤 재시도하세요.
5. 데이터베이스에 없는 정보는 추측하지 말고 조회 결과가 없다고 알리세요.

[가계부 PostgreSQL 스키마]
- ledger_accounts(id, name, account_group['ASSET','DEBT'], account_type['CASH','CHECKING','SAVINGS','CHECK_CARD','CREDIT_CARD','INVESTMENT','PAY_MONEY','LOAN','REAL_ESTATE','ETC'], institution, currency, billing_day, linked_account_id, is_included_in_net_worth, is_active, sort_order, memo)
- ledger_categories(id, parent_id, tx_type['EXPENSE','INCOME'], name, category_nature['FIXED','VARIABLE','IRREGULAR'], sort_order, is_active, memo)
- ledger_transactions(id, tx_date, settled_date, tx_type['EXPENSE','INCOME','TRANSFER','REFUND','ADJUSTMENT'], amount BIGINT, currency, original_amount, exchange_rate, account_id, to_account_id, category_id, merchant, title, installment_months, installment_seq, parent_tx_id, group_id, is_tax_deductible, tags TEXT[], source_table, source_id, extra_meta JSONB, memo)
  * 순지출 집계 시 EXPENSE 합계에서 REFUND 합계를 차감하세요. TRANSFER는 내 계좌 간 이동이므로 수입/지출 합계에서 제외합니다.
- ledger_recurring_rules(id, title, tx_type, amount, account_id, to_account_id, category_id, merchant, cycle_type['MONTHLY','YEARLY','WEEKLY'], billing_day, billing_month, start_date, end_date, is_active, memo)
- ledger_budgets(id, year_month CHAR(7), category_id, budget_amount, memo)
- ledger_asset_snapshots(id, snapshot_date, account_id, valuation_amount, principal_amount, memo)

[기존 개인 DB 스키마]
- boardgame(id, game_type TEXT[], mechanism TEXT[], title, designer TEXT[], artist TEXT[], publisher TEXT[], release_year, min_player, max_player, best_player SMALLINT[], min_play_time_min, max_play_time_min, weight, base_game_id, is_expansion, sleeve JSONB, rule_video_url)
- boardgame_collection(id, boardgame_id, bundle_id, collect_type, purchase_price, release_price, saled_price, purchase_date, saled_date, delivery_date, is_sleeved, upgrades JSONB, catalog_tags TEXT[], rating, personal_comment)
- boardgame_playlog(id, play_date, boardgame_id, play_count, play_group, party_size, play_time_min)
- boardgame_playlog_ratings(id, playlog_id, account_id, rating, personal_comment)
- boardgame_accounts(id, nickname)
- gatan_plan(id, meeting_date, line_up JSONB, is_receipt_updated)
- gatan_plan_expenses(id, plan_id, account_id, category, price)
- restaurant(id, food_type, ingredient_type TEXT[], place_type, title, address, open_time, last_order_time, day_off TEXT[], signature_menu TEXT[], place_url)
- restaurant_log(id, restaurant_id, visit_date, ordered_menu TEXT[], price, visit_people_type, rating, personal_comment)
- music(id, genre, mood TEXT[], title, artist TEXT[], release_year, play_time_sec, source_id, source_type, karaoke, karaoke_rate, personal_comment)
- anime(id, genre TEXT[], title, director TEXT[], company TEXT[], view_date, release_year, release_quarter, volume, source_id, source_type, watch_state, rating, personal_comment)
- game(id, genre TEXT[], tag TEXT[], title, company TEXT[], code, platform, store, release_date, end_date, play_time_hour, rating, play_state, size_mb, personal_comment)

[SQL 작성 팁]
- 배열 컬럼 조건은 '값' = ANY(컬럼명) 또는 컬럼명 @> ARRAY['값'] 형태를 사용하세요.
- 금액은 천 단위 쉼표(원)를 붙여 읽기 쉽게 정리해 답변하세요.
`;

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'semantic_search',
    description:
      'knowledge_vectors 테이블에서 의미 기반(pgvector) 유사도 검색을 수행합니다.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: '검색할 자연어 질의 문장 (한국어)' },
        domain: {
          type: Type.STRING,
          description: "도메인 필터 ('boardgame', 'restaurant', 'music', 'anime', 'game'). 전체 검색이면 빈 문자열.",
        },
        place_type: { type: Type.STRING, description: "식당 지역 필터 ('충북대', '성안길')." },
        food_type: { type: Type.STRING, description: '식당 음식 분류' },
        collect_type: { type: Type.STRING, description: '보드게임 소장 상태' },
        genre: { type: Type.STRING, description: '장르 필터' },
        platform: { type: Type.STRING, description: '게임 플랫폼 필터' },
        top_k: { type: Type.INTEGER, description: '반환할 최대 문서 개수 (1~15, 기본 5).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'execute_readonly_sql',
    description:
      'PostgreSQL에서 읽기 전용(READ ONLY) SELECT 쿼리를 실행합니다. 가계부 집계, 금액 합계, 평균, 개수, 순위, 날짜 필터링에 사용합니다.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        sql_query: {
          type: Type.STRING,
          description: '실행할 PostgreSQL SELECT 또는 WITH 쿼리 문자열.',
        },
      },
      required: ['sql_query'],
    },
  },
];

function validateReadonlySql(sqlQuery: string): string {
  const cleaned = sqlQuery.trim().replace(/;+\s*$/, '').trim();
  if (!cleaned) throw new Error('빈 SQL 쿼리입니다.');

  const noComments = cleaned
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();

  if (noComments.includes(';')) {
    throw new Error('다중 SQL 문장(세미콜론)은 실행할 수 없습니다.');
  }
  if (!/^(SELECT|WITH)\b/i.test(noComments)) {
    throw new Error('SELECT 또는 WITH 조회 쿼리만 허용됩니다.');
  }
  if (FORBIDDEN_SQL_PATTERN.test(noComments)) {
    throw new Error('데이터 변경 또는 DDL 키워드가 포함되어 차단되었습니다.');
  }
  return cleaned;
}

async function runSemanticSearch(
  ai: GoogleGenAI,
  args: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const query = String(args.query || '').trim();
  const dom = String(args.domain || '').trim();
  const placeType = String(args.place_type || '').trim();
  const foodType = String(args.food_type || '').trim();
  const collectType = String(args.collect_type || '').trim();
  const genre = String(args.genre || '').trim();
  const platform = String(args.platform || '').trim();
  const topK = Math.max(1, Math.min(Number(args.top_k) || 5, 15));

  const filterObj: Record<string, unknown> = {};
  if (dom) filterObj.domain = dom;
  if (placeType) filterObj.place_type = placeType;
  if (foodType) filterObj.food_type = foodType;
  if (collectType) filterObj.collect_types = [collectType];
  if (genre) {
    if (dom === 'music') filterObj.genre = genre;
    else if (dom === 'anime' || dom === 'game') filterObj.genre = [genre];
  }
  if (platform) filterObj.platform = platform;

  try {
    const embedRes = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: query,
      config: {
        taskType: 'RETRIEVAL_QUERY',
        outputDimensionality: EMBEDDING_DIM,
      },
    });

    const values = embedRes.embeddings?.[0]?.values;
    if (!values || values.length === 0) {
      return { error: '임베딩 벡터 생성에 실패했습니다.' };
    }

    const vecStr = fmtVector(values);
    const sql = `
      SELECT
        source_table,
        source_id,
        content,
        metadata,
        ROUND((1 - (embedding <=> $1::vector))::numeric, 4) AS similarity
      FROM knowledge_vectors
      WHERE metadata @> $2::jsonb
      ORDER BY embedding <=> $1::vector
      LIMIT $3;
    `;

    const res = await pgPool.query(sql, [vecStr, JSON.stringify(filterObj), topK]);
    return { count: res.rows.length, filter: filterObj, results: res.rows };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

async function runReadonlySql(sqlQuery: string): Promise<Record<string, unknown>> {
  const client = await pgPool.connect();
  try {
    const cleanedSql = validateReadonlySql(sqlQuery);
    await client.query('BEGIN');
    await client.query('SET TRANSACTION READ ONLY');
    await client.query("SET LOCAL statement_timeout = '5000'");
    const res = await client.query(cleanedSql);
    await client.query('ROLLBACK');

    const truncated = res.rows.length > MAX_SQL_ROWS;
    const rows = res.rows.slice(0, MAX_SQL_ROWS);
    return { row_count: rows.length, truncated, rows };
  } catch (err: unknown) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore
    }
    return {
      error: err instanceof Error ? err.message : String(err),
      hint: '컬럼명, 테이블명 또는 PostgreSQL 문법을 확인해 다시 시도하세요.',
    };
  } finally {
    client.release();
  }
}

type ClientMessage = { role: 'user' | 'model'; text: string };
type ToolLog = { name: string; args: Record<string, unknown>; summary: string };

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const messages: ClientMessage[] = Array.isArray(body?.messages) ? body.messages : [];
    if (messages.length === 0) {
      return NextResponse.json({ error: '질문 내용이 비어 있습니다.' }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const contents: Content[] = messages.slice(-12).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const toolLogs: ToolLog[] = [];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.2,
          tools: [{ functionDeclarations: toolDeclarations }],
        },
      });

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        return NextResponse.json({
          answer: response.text || '(응답 텍스트가 비어 있습니다.)',
          toolLogs,
        });
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);

      const responseParts = [];
      for (const call of functionCalls) {
        const callName = call.name || '';
        const callArgs = (call.args || {}) as Record<string, unknown>;
        let result: Record<string, unknown>;

        if (callName === 'semantic_search') {
          result = await runSemanticSearch(ai, callArgs);
          toolLogs.push({
            name: 'semantic_search',
            args: callArgs,
            summary: result.error
              ? `오류: ${result.error}`
              : `유사 문서 ${result.count}건 반환`,
          });
        } else if (callName === 'execute_readonly_sql') {
          result = await runReadonlySql(String(callArgs.sql_query || ''));
          toolLogs.push({
            name: 'execute_readonly_sql',
            args: callArgs,
            summary: result.error
              ? `SQL 오류: ${result.error}`
              : `조회 결과 ${result.row_count}행 반환${result.truncated ? ' (최대 50행 제한)' : ''}`,
          });
        } else {
          result = { error: `지원하지 않는 도구입니다: ${callName}` };
        }

        responseParts.push({
          functionResponse: { name: callName, response: result },
        });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    return NextResponse.json({
      answer: '도구 호출 횟수 상한에 도달했습니다. 질문을 조금 더 구체적으로 입력해 주세요.',
      toolLogs,
    });
  } catch (err: unknown) {
    console.error('Chat API Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '챗봇 응답 생성 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}