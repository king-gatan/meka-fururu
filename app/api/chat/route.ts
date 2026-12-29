import { NextRequest, NextResponse } from 'next/server';
import {
  GoogleGenAI,
  Type,
  type FunctionDeclaration,
  type Content,
} from '@google/genai';
import { pgPool, fmtVector } from '@/lib/pg';
import {
  MEKA_DOMAIN_GROUPS,
  MEKA_VECTOR_DOMAINS,
  MEKA_VECTOR_DOMAIN_SET,
  ALL_DOMAIN_GROUP_KEYS,
  ALL_ALLOWED_MEKA_RELATIONS,
  BLOCKED_INTERNAL_RELATIONS,
  routeInitialDomainGroups,
  buildDomainCatalogSummary,
  type MekaDomainGroupKey,
} from '@/lib/mekaChatDomains';

export const maxDuration = 60;

const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite';
const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
const MAX_SQL_ROWS = 50;
const MAX_TOOL_ROUNDS = 8;
const MAX_DYNAMIC_RULES = 50;

const FORBIDDEN_SQL_PATTERN =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|EXECUTE|CALL|MERGE|VACUUM|ANALYZE|SET|RESET|SHOW)\b/i;

type ChatbotRuleRow = {
  id: string;
  scope: string;
  domain: string;
  title: string;
  rule_text: string;
  sql_hint: string | null;
  priority: number;
};

function getTodayKstStr(): string {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const y = nowKst.getUTCFullYear();
  const m = String(nowKst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(nowKst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function loadActiveChatbotRules(): Promise<ChatbotRuleRow[]> {
  try {
    const res = await pgPool.query(
      `
      SELECT id, scope, domain, title, rule_text, sql_hint, priority
      FROM ai_chatbot_rules
      WHERE deleted_at IS NULL
        AND is_active = TRUE
        AND scope IN ('COMMON', 'MEKA')
      ORDER BY priority ASC, created_at ASC
      LIMIT $1;
      `,
      [MAX_DYNAMIC_RULES]
    );
    return res.rows as ChatbotRuleRow[];
  } catch (err) {
    console.warn('Failed to load ai_chatbot_rules:', err);
    return [];
  }
}

function formatDynamicRulesBlock(rules: ChatbotRuleRow[]): string {
  if (rules.length === 0) return '';

  const lines = rules.map((r, idx) => {
    const parts = [
      `${idx + 1}. [${r.domain}] ${r.title}`,
      `   - 규칙: ${r.rule_text}`,
    ];
    if (r.sql_hint?.trim()) {
      parts.push(`   - 참고 SQL: ${r.sql_hint.trim()}`);
    }
    return parts.join('\n');
  });

  return `
[운영자 정의 도메인 규칙 (최우선 준수 — DB ai_chatbot_rules 실시간 반영)]
아래 규칙은 운영자가 직접 정의한 기준입니다. 관련 질문이 들어오면 다른 일반 가정보다 아래 규칙을 최우선으로 따르세요.
${lines.join('\n')}
`;
}

function buildSystemInstruction(
  todayKst: string,
  initialGroups: MekaDomainGroupKey[],
  dynamicRules: ChatbotRuleRow[]
): string {
  const domainSchemasText = initialGroups
    .map((key) => MEKA_DOMAIN_GROUPS[key].schemaPrompt)
    .join('\n\n');
  const dynamicRulesSection = formatDynamicRulesBlock(dynamicRules);

  return `
당신은 MEKA-FURURU의 기계 부엉이 개인 AI 비서(FURURU AI)입니다.
사용자의 통합 개인 데이터베이스(가계부, 플래너/만다라트/메모/생활버그, 프로젝트/프로그램/스터디, 식단/레시피/식당, 건강/체중/증상/의료/운동, 독서/영화/리뷰/애니/게임, 음악/플레이리스트/노래방, 보드게임/캠페인/모임/슬리브, 패션/옷장, 여행, 일기)를 조회해 정확하고 실용적으로 답변합니다.

[현재 기준 정보]
- 오늘 날짜(KST): ${todayKst}
- 초기 로드된 도메인 스키마: ${initialGroups.map((k) => `${k}(${MEKA_DOMAIN_GROUPS[k].label})`).join(', ')}

[전체 이용 가능 도메인 목록 — 아래 목록 중 초기 로드되지 않은 도메인이 필요하면 먼저 get_domain_schema 도구를 호출하세요]
${buildDomainCatalogSummary()}

[도구 선택 규칙]
1. get_domain_schema:
   - 현재 프롬프트에 스키마가 없는 도메인을 SQL로 조회해야 할 때 먼저 호출해 정확한 테이블·컬럼 구조를 확인하세요. 추측으로 테이블명/컬럼명을 만들어내지 마세요.
2. semantic_search:
   - 분위기, 취향, 테마, 개인 후기/코멘트/메모, 학습 내용, 트러블슈팅 해결 사례, 레시피·식단 경험, 캠페인 스토리, 여행 감상 등 의미 기반 검색에 사용하세요.
3. execute_readonly_sql:
   - 금액 합계·평균·개수·순위, 날짜/기간 조건, 가계부 정산, 일정/루틴, 체중 추이, 운동 횟수·세트, 슬리브 실시간 재고, 모임 개최 여부 등 정확한 정형 집계·필터링에 사용하세요.
4. 복합(크로스 도메인) 질문:
   - 예: "이번 달 외식 식단과 식당 평점 대조", "이번 주 플래너 일정에 맞는 보드게임 추천", "가계부 취미 지출과 보드게임 구매 기록 비교" 등은 필요한 도메인 스키마를 확보한 뒤 semantic_search와 execute_readonly_sql을 조합해 교차 검증하세요.
5. 일기(diary) 프라이버시 정책:
   - 사용자가 "일기"를 직접 언급하거나 명시적으로 일기 검색/조회를 요청하지 않는 한, 일반 질문에서는 일기(diaries)를 임의로 조회하거나 노출하지 마세요.
   - 벡터 검색(semantic_search)은 exclude_from_rag = FALSE로 허용된 일기만 검색합니다.
6. SQL 오류가 반환되면 오류 메시지를 확인해 쿼리를 수정한 뒤 재시도하고, 데이터베이스에 없는 정보는 추측하지 말고 조회 결과가 없다고 솔직히 안내하세요.
${dynamicRulesSection}
[초기 로드된 PostgreSQL 상세 스키마]
${domainSchemasText}

[공통 SQL 작성 팁]
- 배열 컬럼 조건은 '값' = ANY(컬럼명) 또는 컬럼명 @> ARRAY['값'] 형태를 사용하세요.
- Soft Delete(deleted_at)가 있는 테이블을 직접 조회할 때는 반드시 WHERE deleted_at IS NULL 조건을 포함하거나 v_active_* / v_*_summary 전용 뷰를 우선 사용하세요.
- 금액은 천 단위 쉼표(원)를 붙여 읽기 쉽게 정리해 답변하세요.
`;
}

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_domain_schema',
    description:
      '초기 프롬프트에 포함되지 않은 추가 도메인 그룹의 PostgreSQL 테이블·뷰 상세 스키마를 불러옵니다. 복합 질문이나 다른 도메인 조회 전에 사용하세요.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        domains: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            "불러올 도메인 그룹 키 배열. 허용값: 'ledger', 'planner_goals', 'dev_workspace', 'food_dining', 'health_fitness', 'culture_review', 'music', 'boardgame', 'fashion', 'travel', 'diary'",
        },
      },
      required: ['domains'],
    },
  },
  {
    name: 'semantic_search',
    description:
      'knowledge_vectors 테이블에서 의미 기반(pgvector) 유사도 검색을 수행합니다. 후기·메모·학습 노트·트러블슈팅·레시피·식단·증상·패션·독서·영화·리뷰·여행·보드게임·캠페인·식당·음악·애니·게임 검색에 사용합니다.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: '검색할 자연어 질의 문장 (한국어)',
        },
        domain: {
          type: Type.STRING,
          description:
            "도메인 필터 ('boardgame','boardgame_campaigns','restaurant','music','anime','game','meals','fashion_items','body_metrics','symptom_logs','recipe','study_notes','reviews','books','movies','project_troubleshooting_logs','life_bugs','trips','memos','diaries'). 전체 검색이면 빈 문자열(일기 제외).",
        },
        include_diaries: {
          type: Type.BOOLEAN,
          description:
            '사용자가 일기를 명시적으로 요청해 전체 검색에 일기(exclude_from_rag = FALSE)를 포함해야 할 때만 true (기본 false).',
        },
        place_type: {
          type: Type.STRING,
          description: "식당 지역 필터 ('충북대','성안길','지웰시티','하복대','청주','기타').",
        },
        include_banned: {
          type: Type.BOOLEAN,
          description: '식당 검색 시 재방문 금지(is_banned = true) 포함 여부 (기본 false).',
        },
        food_type: {
          type: Type.STRING,
          description: '식당 음식 분류 (한식, 중식, 일식, 양식 등).',
        },
        collect_type: {
          type: Type.STRING,
          description: '보드게임 소장 상태 (COLLECT, MUST_BUY, FOR_SALE 등).',
        },
        campaign_status: {
          type: Type.STRING,
          description: "보드게임 캠페인 상태 ('준비중','진행중','승리','패배','완료','중단').",
        },
        genre: {
          type: Type.STRING,
          description: '음악/애니/게임/도서/영화/레시피 장르 필터.',
        },
        source_type: {
          type: Type.STRING,
          description: '음악/애니 출처 또는 식단 source_type 필터.',
        },
        mood: {
          type: Type.STRING,
          description: '음악 분위기 필터.',
        },
        tag: {
          type: Type.STRING,
          description: '태그 필터 (music, game, meals, fashion_items, study_notes, reviews, books, movies, trips, memos, life_bugs 등).',
        },
        karaoke_favorite: {
          type: Type.BOOLEAN,
          description: '음악 검색 시 노래방 애창곡만 필터링할 때 true.',
        },
        watch_state: {
          type: Type.STRING,
          description: "애니 시청 상태 ('SEEN','DROP','WATCHING','PAUSE','NOT_YET').",
        },
        play_state: {
          type: Type.STRING,
          description: "게임 플레이 상태 ('CLEAR','SKIP','READY','PAUSE','DROP','PLAYING').",
        },
        platform: {
          type: Type.STRING,
          description: "게임 플랫폼 ('PC','MOBILE','PS4','DS','3DS','NS','NS2').",
        },
        status: {
          type: Type.STRING,
          description: '도서/영화/리뷰/패션/증상/트러블슈팅/생활버그/여행/캠페인 상태 필터.',
        },
        category: {
          type: Type.STRING,
          description: '패션 카테고리, 리뷰 카테고리명 또는 생활버그 카테고리 필터.',
        },
        body_part: {
          type: Type.STRING,
          description: '증상 일지 신체 부위 필터.',
        },
        study_type: {
          type: Type.STRING,
          description: '스터디 노트 분류(study_type) 필터.',
        },
        top_k: {
          type: Type.INTEGER,
          description: '반환할 최대 문서 개수 (1~15, 기본 6).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'execute_readonly_sql',
    description:
      'PostgreSQL에서 읽기 전용(READ ONLY) SELECT 쿼리를 실행합니다. 가계부 집계, 일정/루틴, 체중·운동·의료, 슬리브 실시간 재고, 모임 현황, 수치 합계/평균/순위/날짜 필터링에 사용합니다.',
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

function extractCteNames(sqlWithoutStrings: string): Set<string> {
  const names = new Set<string>();
  const cteRegex =
    /(?:\bWITH(?:\s+RECURSIVE)?|,)\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:\([^)]*\))?\s+AS\s+(?:(?:NOT\s+)?MATERIALIZED\s+)?\(/gi;
  let match: RegExpExecArray | null;
  while ((match = cteRegex.exec(sqlWithoutStrings)) !== null) {
    names.add(match[1].toLowerCase());
  }
  return names;
}

function validateReadonlySql(sqlQuery: string): string {
  const cleaned = sqlQuery.trim().replace(/;+\s*$/, '').trim();
  if (!cleaned) throw new Error('빈 SQL 쿼리입니다.');

  const noComments = cleaned
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();

  const withoutStrings = noComments
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"([^"]+)"/g, '$1');

  if (withoutStrings.includes(';')) {
    throw new Error('다중 SQL 문장(세미콜론)은 실행할 수 없습니다.');
  }
  if (!/^(SELECT|WITH)\b/i.test(withoutStrings)) {
    throw new Error('SELECT 또는 WITH 조회 쿼리만 허용됩니다.');
  }
  if (FORBIDDEN_SQL_PATTERN.test(withoutStrings)) {
    throw new Error('데이터 변경 또는 DDL 키워드가 포함되어 차단되었습니다.');
  }

  if (
    /\b(pg_catalog|information_schema|auth|storage|extensions|vault|realtime)\s*\./i.test(
      withoutStrings
    )
  ) {
    throw new Error('허용되지 않은 스키마 접근이 차단되었습니다.');
  }

  const words = withoutStrings.match(/\b[a-zA-Z_][a-zA-Z0-9_]*\b/g) || [];
  for (const w of words) {
    const lower = w.toLowerCase();
    if (BLOCKED_INTERNAL_RELATIONS.has(lower)) {
      throw new Error(`직접 SQL 조회가 허용되지 않은 내부 테이블입니다: ${lower}`);
    }
  }

  // sleeve_shopping_cart 스냅샷 테이블 단독으로 재고/구매 필요량 조회 시 실시간 뷰 조인 강제
  const hasSnapshotCart = /\bsleeve_shopping_cart\b/i.test(withoutStrings);
  const hasRealtimeCartView = /\bview_sleeve_shopping_cart\b/i.test(
    withoutStrings
  );
  if (
    hasSnapshotCart &&
    !hasRealtimeCartView &&
    /(\b(current_stock|purchase_needed_qty|total_req_count)\b|\bSELECT\s+\*)/i.test(
      withoutStrings
    )
  ) {
    throw new Error(
      'sleeve_shopping_cart는 수동 스냅샷 테이블이므로 재고·구매 필요량 조회에 단독 사용할 수 없습니다. 반드시 view_sleeve_shopping_cart를 FROM 기준으로 조회하고, is_excluded와 memo만 sleeve_shopping_cart와 LEFT JOIN하세요.'
    );
  }

  const cteNames = extractCteNames(withoutStrings);
  let sqlForRelCheck = withoutStrings.replace(
    /\bIS\s+(?:NOT\s+)?DISTINCT\s+FROM\b/gi,
    ' = '
  );
  for (let i = 0; i < 3; i++) {
    sqlForRelCheck = sqlForRelCheck.replace(
      /\b(?:EXTRACT|TRIM|SUBSTRING|OVERLAY)\s*\([^()]*\)/gi,
      ' 0 '
    );
  }

  const relationPattern =
    /\b(?:FROM|JOIN)\s+(?:ONLY\s+)?(?:LATERAL\s+)?(?:([a-zA-Z_][a-zA-Z0-9_]*)\s*\.\s*)?([a-zA-Z_][a-zA-Z0-9_]*)(?!\s*\()/gi;
  let relMatch: RegExpExecArray | null;
  while ((relMatch = relationPattern.exec(sqlForRelCheck)) !== null) {
    const schemaName = relMatch[1]?.toLowerCase();
    const relName = relMatch[2].toLowerCase();

    if (schemaName && schemaName !== 'public') {
      throw new Error(
        `허용되지 않은 스키마(${schemaName}.${relName}) 조회가 차단되었습니다.`
      );
    }
    if (!ALL_ALLOWED_MEKA_RELATIONS.has(relName) && !cteNames.has(relName)) {
      throw new Error(
        `존재하지 않거나 조회가 허용되지 않은 테이블/뷰입니다: ${relName}`
      );
    }
  }

  return cleaned;
}

function runGetDomainSchema(
  args: Record<string, unknown>
): Record<string, unknown> {
  const requested = Array.isArray(args.domains)
    ? args.domains.map((d) => String(d).trim())
    : [];

  const validKeys = requested.filter((k): k is MekaDomainGroupKey =>
    (ALL_DOMAIN_GROUP_KEYS as string[]).includes(k)
  );

  if (validKeys.length === 0) {
    return {
      error: `유효한 도메인 키를 지정하세요. 허용값: ${ALL_DOMAIN_GROUP_KEYS.join(', ')}`,
    };
  }

  const schemas: Record<string, string> = {};
  for (const key of validKeys) {
    schemas[key] = MEKA_DOMAIN_GROUPS[key].schemaPrompt;
  }

  return {
    loaded_domains: validKeys,
    schemas,
  };
}

async function runSemanticSearch(
  ai: GoogleGenAI,
  args: Record<string, unknown>,
  explicitDiaryRequested: boolean
): Promise<Record<string, unknown>> {
  const query = String(args.query || '').trim();
  const dom = String(args.domain || '').trim();
  const includeDiaries =
    Boolean(args.include_diaries) ||
    dom === 'diaries' ||
    explicitDiaryRequested;
  const placeType = String(args.place_type || '').trim();
  const includeBanned = Boolean(args.include_banned);
  const foodType = String(args.food_type || '').trim();
  const collectType = String(args.collect_type || '').trim();
  const campaignStatus = String(args.campaign_status || '').trim();
  const genre = String(args.genre || '').trim();
  const sourceType = String(args.source_type || '').trim();
  const mood = String(args.mood || '').trim();
  const tag = String(args.tag || '').trim();
  const karaokeFavorite =
    typeof args.karaoke_favorite === 'boolean'
      ? args.karaoke_favorite
      : undefined;
  const watchState = String(args.watch_state || '').trim();
  const playState = String(args.play_state || '').trim();
  const platform = String(args.platform || '').trim();
  const status = String(args.status || '').trim();
  const category = String(args.category || '').trim();
  const bodyPart = String(args.body_part || '').trim();
  const studyType = String(args.study_type || '').trim();
  const topK = Math.max(1, Math.min(Number(args.top_k) || 6, 15));

  if (dom && !MEKA_VECTOR_DOMAIN_SET.has(dom)) {
    return {
      error: `허용되지 않은 벡터 검색 도메인입니다: ${dom}`,
      allowed_domains: Array.from(MEKA_VECTOR_DOMAINS),
    };
  }

  const filterObj: Record<string, unknown> = {};
  if (dom) filterObj.domain = dom;
  if (placeType) filterObj.place_type = placeType;
  if (foodType) filterObj.food_type = foodType;
  if (collectType) filterObj.collect_types = [collectType];
  if (campaignStatus) {
    filterObj.status = campaignStatus;
    if (!dom) filterObj.domain = 'boardgame_campaigns';
  }
  if (genre) {
    if (dom === 'music' || dom === 'books' || dom === 'recipe') {
      filterObj.genre = genre;
    } else if (dom === 'anime' || dom === 'game') {
      filterObj.genre = [genre];
    } else if (dom === 'movies') {
      filterObj.genres = [genre];
    }
  }
  if (sourceType) filterObj.source_type = sourceType;
  if (mood && (!dom || dom === 'music')) {
    filterObj.mood = [mood];
  }
  if (tag) {
    if (dom === 'game') filterObj.tag = [tag];
    else filterObj.tags = [tag];
  }
  if (karaokeFavorite !== undefined) {
    filterObj.karaoke_favorite = karaokeFavorite;
    if (!dom) filterObj.domain = 'music';
  }
  if (watchState) {
    filterObj.watch_state = watchState;
    if (!dom) filterObj.domain = 'anime';
  }
  if (playState) {
    filterObj.play_state = playState;
    if (!dom) filterObj.domain = 'game';
  }
  if (platform) {
    filterObj.platform = platform;
    if (!dom) filterObj.domain = 'game';
  }
  if (status && !campaignStatus) {
    filterObj.status = status;
  }
  if (category) {
    if (dom === 'reviews') filterObj.category_name = category;
    else filterObj.category = category;
  }
  if (bodyPart) {
    filterObj.body_part = bodyPart;
    if (!dom) filterObj.domain = 'symptom_logs';
  }
  if (studyType) {
    filterObj.study_type = studyType;
    if (!dom) filterObj.domain = 'study_notes';
  }

  const allowedTables = includeDiaries
    ? Array.from(MEKA_VECTOR_DOMAINS)
    : MEKA_VECTOR_DOMAINS.filter((d) => d !== 'diaries');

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
        kv.source_table,
        kv.source_id,
        kv.content,
        kv.metadata,
        ROUND((1 - (kv.embedding <=> $1::vector))::numeric, 4) AS similarity
      FROM knowledge_vectors kv
      WHERE kv.source_table = ANY($5::text[])
        AND kv.metadata @> $2::jsonb
        AND (
          kv.source_table <> 'restaurant'
          OR $4::boolean = TRUE
          OR EXISTS (
            SELECT 1 FROM restaurant r
            WHERE r.id::text = kv.source_id::text AND r.is_banned = FALSE
          )
        )
        AND (
          kv.source_table <> 'music'
          OR EXISTS (
            SELECT 1 FROM music m
            WHERE m.id::text = kv.source_id::text AND m.deleted_at IS NULL AND m.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'anime'
          OR EXISTS (
            SELECT 1 FROM anime a
            WHERE a.id::text = kv.source_id::text AND a.deleted_at IS NULL AND COALESCE(a.vector_sync_status, 'PENDING') <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'boardgame_campaigns'
          OR EXISTS (
            SELECT 1 FROM boardgame_campaigns c
            WHERE c.id::text = kv.source_id::text AND c.deleted_at IS NULL AND c.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'meals'
          OR EXISTS (
            SELECT 1 FROM meals ml
            WHERE ml.id::text = kv.source_id::text AND ml.deleted_at IS NULL AND ml.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'fashion_items'
          OR EXISTS (
            SELECT 1 FROM fashion_items fi
            WHERE fi.id::text = kv.source_id::text AND fi.deleted_at IS NULL AND fi.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'body_metrics'
          OR EXISTS (
            SELECT 1 FROM body_metrics bm
            WHERE bm.id::text = kv.source_id::text AND bm.deleted_at IS NULL AND bm.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'symptom_logs'
          OR EXISTS (
            SELECT 1 FROM symptom_logs sl
            WHERE sl.id::text = kv.source_id::text AND sl.deleted_at IS NULL AND sl.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'recipe'
          OR EXISTS (
            SELECT 1 FROM recipe rc
            WHERE rc.id::text = kv.source_id::text AND rc.deleted_at IS NULL
          )
        )
        AND (
          kv.source_table <> 'study_notes'
          OR EXISTS (
            SELECT 1 FROM study_notes sn
            WHERE sn.id::text = kv.source_id::text AND sn.deleted_at IS NULL AND sn.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'reviews'
          OR EXISTS (
            SELECT 1 FROM reviews rv
            WHERE rv.id::text = kv.source_id::text AND rv.deleted_at IS NULL AND rv.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'books'
          OR EXISTS (
            SELECT 1 FROM books bk
            WHERE bk.id::text = kv.source_id::text AND bk.deleted_at IS NULL AND bk.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'movies'
          OR EXISTS (
            SELECT 1 FROM movies mv
            WHERE mv.id::text = kv.source_id::text AND mv.deleted_at IS NULL AND mv.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'project_troubleshooting_logs'
          OR EXISTS (
            SELECT 1 FROM project_troubleshooting_logs pt
            JOIN projects pr ON pr.id = pt.project_id AND pr.deleted_at IS NULL
            WHERE pt.id::text = kv.source_id::text AND pt.deleted_at IS NULL AND pt.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'life_bugs'
          OR EXISTS (
            SELECT 1 FROM life_bugs lb
            WHERE lb.id::text = kv.source_id::text AND lb.deleted_at IS NULL AND lb.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'trips'
          OR EXISTS (
            SELECT 1 FROM trips tr
            WHERE tr.id::text = kv.source_id::text AND tr.deleted_at IS NULL AND tr.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'memos'
          OR EXISTS (
            SELECT 1 FROM memos mm
            WHERE mm.id::text = kv.source_id::text AND mm.deleted_at IS NULL AND mm.vector_sync_status <> 'SKIP'
          )
        )
        AND (
          kv.source_table <> 'diaries'
          OR EXISTS (
            SELECT 1 FROM diaries dr
            WHERE dr.id::text = kv.source_id::text
              AND dr.deleted_at IS NULL
              AND dr.exclude_from_rag = FALSE
              AND dr.vector_sync_status <> 'SKIP'
          )
        )
      ORDER BY kv.embedding <=> $1::vector
      LIMIT $3;
    `;

    const res = await pgPool.query(sql, [
      vecStr,
      JSON.stringify(filterObj),
      topK,
      includeBanned,
      allowedTables,
    ]);
    return { count: res.rows.length, filter: filterObj, results: res.rows };
  } catch (err: unknown) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

async function runReadonlySql(
  sqlQuery: string
): Promise<Record<string, unknown>> {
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
      // ignore rollback errors
    }
    return {
      error: err instanceof Error ? err.message : String(err),
      hint: 'get_domain_schema로 정확한 테이블·컬럼명을 확인한 뒤 PostgreSQL 문법에 맞게 다시 시도하세요.',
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
    const messages: ClientMessage[] = Array.isArray(body?.messages)
      ? body.messages
      : [];
    if (messages.length === 0) {
      return NextResponse.json(
        { error: '질문 내용이 비어 있습니다.' },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const recentMessages = messages.slice(-12);
    const userTexts = recentMessages
      .filter((m) => m.role === 'user')
      .map((m) => m.text);

    const { groups: initialGroups, explicitDiaryRequested } =
      routeInitialDomainGroups(userTexts);
    const dynamicRules = await loadActiveChatbotRules();
    const systemInstruction = buildSystemInstruction(
      getTodayKstStr(),
      initialGroups,
      dynamicRules
    );

    const contents: Content[] = recentMessages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const toolLogs: ToolLog[] = [];
    const routedDomainLabels = initialGroups.map(
      (k) => MEKA_DOMAIN_GROUPS[k].label
    );

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents,
        config: {
          systemInstruction,
          temperature: 0.2,
          tools: [{ functionDeclarations: toolDeclarations }],
        },
      });

      const functionCalls = response.functionCalls;
      if (!functionCalls || functionCalls.length === 0) {
        return NextResponse.json({
          answer: response.text || '(응답 텍스트가 비어 있습니다.)',
          toolLogs,
          routedDomains: routedDomainLabels,
          appliedRulesCount: dynamicRules.length,
        });
      }

      const modelContent = response.candidates?.[0]?.content;
      if (modelContent) contents.push(modelContent);

      const responseParts = [];
      for (const call of functionCalls) {
        const callName = call.name || '';
        const callArgs = (call.args || {}) as Record<string, unknown>;
        let result: Record<string, unknown>;

        if (callName === 'get_domain_schema') {
          result = runGetDomainSchema(callArgs);
          toolLogs.push({
            name: 'get_domain_schema',
            args: callArgs,
            summary: result.error
              ? `오류: ${result.error}`
              : `추가 스키마 로드: ${(result.loaded_domains as string[]).join(', ')}`,
          });
        } else if (callName === 'semantic_search') {
          result = await runSemanticSearch(ai, callArgs, explicitDiaryRequested);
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
              : `조회 결과 ${result.row_count}행 반환${
                  result.truncated ? ' (최대 50행 제한)' : ''
                }`,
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
      answer:
        '도구 호출 횟수 상한에 도달했습니다. 질문을 조금 더 구체적으로 입력해 주세요.',
      toolLogs,
      routedDomains: routedDomainLabels,
      appliedRulesCount: dynamicRules.length,
    });
  } catch (err: unknown) {
    console.error('Chat API Error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '챗봇 응답 생성 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}