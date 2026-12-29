import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { pgPool, fmtVector } from '@/lib/pg';
import { type MekaVectorDomain } from '@/lib/mekaChatDomains';

export const maxDuration = 60;

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
const BATCH_SIZE = 5;

type DomainKey = MekaVectorDomain;

type VectorDoc = {
  source_table: DomainKey;
  source_id: string;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
};

const COLLECT_TYPE_KO: Record<string, string> = {
  COLLECT: '소장 중',
  SALED: '판매 완료',
  MUST_BUY: '필수 구매 예정',
  FOR_SALE: '중고 판매 중',
  BUY_THINK: '구매 고민 중',
  DONT_BUY: '구매 안 함',
  'PRE-ORDER': '선주문/펀딩 중',
  PLAY_FIRST: '플레이 후 구매 결정',
  SALE_THINK: '판매 고민 중',
};

const PLAY_GROUP_KO: Record<string, string> = {
  FRIEND: '친구 모임',
  FAMILY: '가족',
  COUSIN: '사촌',
  SOLO: '솔로(1인플)',
  BGA: 'BGA(온라인)',
  STEAM: '스팀(PC)',
};

const GAME_STATE_KO: Record<string, string> = {
  CLEAR: '클리어',
  SKIP: '스킵',
  READY: '플레이 예정',
  PAUSE: '중단',
  DROP: '하차',
  PLAYING: '플레이 중',
};

const BOOK_STATUS_KO: Record<string, string> = {
  NOT_YET: '읽기 전',
  READING: '읽는 중',
  CLEAR: '완독',
  SKIP: '스킵',
  DROP: '하차',
};

const MOVIE_STATUS_KO: Record<string, string> = {
  NOT_YET: '관람 전',
  SEEN: '관람 완료',
  SKIP: '스킵',
  DROP: '하차',
};

const SLEEVE_SIZE_STATUS_KO: Record<string, string> = {
  DONE: '착용완료',
  NEED: '미착용',
  SKIP: '착용안함',
};

/** recipe는 v_recipe_rag_documents.content_hash 비교 방식이므로 별도 status UPDATE 불필요 */
const SYNC_UPDATE_QUERIES: Record<DomainKey, string | null> = {
  boardgame:
    "UPDATE boardgame SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  boardgame_campaigns:
    "UPDATE boardgame_campaigns SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  restaurant:
    "UPDATE restaurant SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  music: "UPDATE music SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  anime: "UPDATE anime SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  game: "UPDATE game SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  meals: "UPDATE meals SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  fashion_items:
    "UPDATE fashion_items SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  body_metrics:
    "UPDATE body_metrics SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  symptom_logs:
    "UPDATE symptom_logs SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  recipe: null,
  study_notes:
    "UPDATE study_notes SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  reviews: "UPDATE reviews SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  books: "UPDATE books SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  movies: "UPDATE movies SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  project_troubleshooting_logs:
    "UPDATE project_troubleshooting_logs SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  life_bugs:
    "UPDATE life_bugs SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  trips: "UPDATE trips SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  memos: "UPDATE memos SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  diaries: "UPDATE diaries SET vector_sync_status = 'SYNCED' WHERE id = $1;",
};

function fmtDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function fmtTime(val: unknown): string | null {
  if (!val) return null;
  return String(val).slice(0, 5);
}

function toNum(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

function fmtSignedNum(val: unknown): string {
  const n = toNum(val);
  if (n === null) return String(val);
  return n > 0 ? `+${n}` : String(n);
}

function truncateText(text: string | null | undefined, maxLen = 4000): string {
  if (!text) return '';
  const trimmed = text.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen)}\n...(이하 생략)`;
}

function fmtRosterEntry(entry: unknown): string {
  if (entry === null || entry === undefined) return '';
  if (typeof entry !== 'object' || Array.isArray(entry)) {
    return String(entry);
  }
  return Object.entries(entry as Record<string, unknown>)
    .map(([k, v]) => {
      if (v === null || v === undefined) return `${k}: 없음`;
      if (typeof v === 'object') return `${k}: ${JSON.stringify(v)}`;
      return `${k}: ${String(v)}`;
    })
    .join(', ');
}

function parseRetryDelay(errorMsg: string, defaultWait = 65): number {
  const match = errorMsg.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) return Math.ceil(Number(match[1])) + 3;
  return defaultWait;
}

async function getPendingCounts(): Promise<Record<DomainKey, number>> {
  const res = await pgPool.query(`
    SELECT 'boardgame' AS domain, COUNT(*)::int AS cnt FROM boardgame WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'boardgame_campaigns', COUNT(*)::int FROM boardgame_campaigns WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'restaurant', COUNT(*)::int FROM restaurant WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'music', COUNT(*)::int FROM v_music_rag_documents WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'anime', COUNT(*)::int FROM v_anime_rag_documents WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'game', COUNT(*)::int FROM game WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'meals', COUNT(*)::int FROM meals WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'fashion_items', COUNT(*)::int FROM fashion_items WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'body_metrics', COUNT(*)::int FROM body_metrics WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'symptom_logs', COUNT(*)::int FROM symptom_logs WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'recipe', COUNT(*)::int
    FROM v_recipe_rag_documents r
    LEFT JOIN knowledge_vectors kv
      ON kv.source_table = 'recipe' AND kv.source_id = r.recipe_id
    WHERE kv.id IS NULL OR kv.metadata->>'content_hash' IS DISTINCT FROM r.content_hash
    UNION ALL
    SELECT 'study_notes', COUNT(*)::int FROM study_notes WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'reviews', COUNT(*)::int FROM reviews WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'books', COUNT(*)::int FROM books WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'movies', COUNT(*)::int FROM movies WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'project_troubleshooting_logs', COUNT(*)::int
    FROM project_troubleshooting_logs pt
    JOIN projects p ON p.id = pt.project_id AND p.deleted_at IS NULL
    WHERE pt.deleted_at IS NULL AND pt.vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'life_bugs', COUNT(*)::int FROM life_bugs WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'trips', COUNT(*)::int FROM trips WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'memos', COUNT(*)::int FROM memos WHERE deleted_at IS NULL AND btrim(content) <> '' AND vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'diaries', COUNT(*)::int FROM diaries WHERE deleted_at IS NULL AND exclude_from_rag = FALSE AND vector_sync_status = 'PENDING';
  `);

  const counts: Record<DomainKey, number> = {
    boardgame: 0,
    boardgame_campaigns: 0,
    restaurant: 0,
    music: 0,
    anime: 0,
    game: 0,
    meals: 0,
    fashion_items: 0,
    body_metrics: 0,
    symptom_logs: 0,
    recipe: 0,
    study_notes: 0,
    reviews: 0,
    books: 0,
    movies: 0,
    project_troubleshooting_logs: 0,
    life_bugs: 0,
    trips: 0,
    memos: 0,
    diaries: 0,
  };
  for (const row of res.rows) {
    counts[row.domain as DomainKey] = Number(row.cnt) || 0;
  }
  return counts;
}

/** 삭제 · SKIP · 일기 exclude_from_rag=TRUE 전환된 20개 도메인 고아 벡터 일괄 정리 */
async function cleanupStaleVectors(): Promise<{ cleanedTotal: number }> {
  const queries = [
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'boardgame' AND NOT EXISTS (SELECT 1 FROM boardgame b WHERE b.id::text = kv.source_id::text AND COALESCE(b.vector_sync_status, 'PENDING') <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'boardgame_campaigns' AND NOT EXISTS (SELECT 1 FROM boardgame_campaigns c WHERE c.id::text = kv.source_id::text AND c.deleted_at IS NULL AND c.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'restaurant' AND NOT EXISTS (SELECT 1 FROM restaurant r WHERE r.id::text = kv.source_id::text AND COALESCE(r.vector_sync_status, 'PENDING') <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'music' AND NOT EXISTS (SELECT 1 FROM music m WHERE m.id::text = kv.source_id::text AND m.deleted_at IS NULL AND m.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'anime' AND NOT EXISTS (SELECT 1 FROM anime a WHERE a.id::text = kv.source_id::text AND a.deleted_at IS NULL AND COALESCE(a.vector_sync_status, 'PENDING') <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'game' AND NOT EXISTS (SELECT 1 FROM game g WHERE g.id::text = kv.source_id::text AND COALESCE(g.vector_sync_status, 'PENDING') <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'meals' AND NOT EXISTS (SELECT 1 FROM meals m WHERE m.id::text = kv.source_id::text AND m.deleted_at IS NULL AND m.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'fashion_items' AND NOT EXISTS (SELECT 1 FROM fashion_items f WHERE f.id::text = kv.source_id::text AND f.deleted_at IS NULL AND f.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'body_metrics' AND NOT EXISTS (SELECT 1 FROM body_metrics b WHERE b.id::text = kv.source_id::text AND b.deleted_at IS NULL AND b.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'symptom_logs' AND NOT EXISTS (SELECT 1 FROM symptom_logs s WHERE s.id::text = kv.source_id::text AND s.deleted_at IS NULL AND s.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'recipe' AND NOT EXISTS (SELECT 1 FROM recipe r WHERE r.id::text = kv.source_id::text AND r.deleted_at IS NULL);`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'study_notes' AND NOT EXISTS (SELECT 1 FROM study_notes s WHERE s.id::text = kv.source_id::text AND s.deleted_at IS NULL AND s.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'reviews' AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.id::text = kv.source_id::text AND r.deleted_at IS NULL AND r.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'books' AND NOT EXISTS (SELECT 1 FROM books b WHERE b.id::text = kv.source_id::text AND b.deleted_at IS NULL AND b.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'movies' AND NOT EXISTS (SELECT 1 FROM movies m WHERE m.id::text = kv.source_id::text AND m.deleted_at IS NULL AND m.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'project_troubleshooting_logs' AND NOT EXISTS (SELECT 1 FROM project_troubleshooting_logs pt JOIN projects p ON p.id = pt.project_id AND p.deleted_at IS NULL WHERE pt.id::text = kv.source_id::text AND pt.deleted_at IS NULL AND pt.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'life_bugs' AND NOT EXISTS (SELECT 1 FROM life_bugs l WHERE l.id::text = kv.source_id::text AND l.deleted_at IS NULL AND l.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'trips' AND NOT EXISTS (SELECT 1 FROM trips t WHERE t.id::text = kv.source_id::text AND t.deleted_at IS NULL AND t.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'memos' AND NOT EXISTS (SELECT 1 FROM memos m WHERE m.id::text = kv.source_id::text AND m.deleted_at IS NULL AND btrim(m.content) <> '' AND m.vector_sync_status <> 'SKIP');`,
    `DELETE FROM knowledge_vectors kv WHERE kv.source_table = 'diaries' AND NOT EXISTS (SELECT 1 FROM diaries d WHERE d.id::text = kv.source_id::text AND d.deleted_at IS NULL AND d.exclude_from_rag = FALSE AND d.vector_sync_status <> 'SKIP');`,
  ];

  const results = await Promise.all(queries.map((q) => pgPool.query(q)));
  const cleanedTotal = results.reduce((sum, r) => sum + (r.rowCount || 0), 0);
  return { cleanedTotal };
}

// =========================================================
// [GATAN 1~6] 보드게임 · 캠페인 · 식당 · 음악 · 애니 · 게임
// =========================================================
async function fetchPendingBoardgames(limit: number): Promise<VectorDoc[]> {
  const { rows: games } = await pgPool.query(
    `
    SELECT
      b.id, b.title, b.game_type, b.mechanism, b.designer, b.artist,
      b.publisher, b.release_year, b.min_player, b.max_player, b.best_player,
      b.min_play_time_min, b.max_play_time_min, b.weight, b.is_expansion,
      b.sleeve, b.rule_video_url, base.title AS base_game_title
    FROM boardgame b
    LEFT JOIN boardgame base ON b.base_game_id = base.id
    WHERE b.vector_sync_status = 'PENDING'
    ORDER BY b.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );
  if (games.length === 0) return [];
  const gameIds = games.map((g) => String(g.id));

  const [{ rows: colRows }, { rows: playRows }] = await Promise.all([
    pgPool.query(
      `
      SELECT
        boardgame_id, collect_type, purchase_price, release_price, saled_price,
        purchase_date, is_sleeved, sleeved_sizes, upgrades, catalog_tags, rating, personal_comment
      FROM boardgame_collection
      WHERE boardgame_id = ANY($1::uuid[]);
      `,
      [gameIds]
    ),
    pgPool.query(
      `
      SELECT
        p.id AS playlog_id, p.boardgame_id, p.play_date, p.play_count,
        p.play_group, p.party_size, p.play_time_min,
        r.rating AS user_rating, r.personal_comment AS user_comment, a.nickname
      FROM boardgame_playlog p
      LEFT JOIN boardgame_playlog_ratings r ON r.playlog_id = p.id
      LEFT JOIN boardgame_accounts a ON a.id = r.account_id
      WHERE p.boardgame_id = ANY($1::uuid[])
      ORDER BY p.play_date DESC NULLS LAST;
      `,
      [gameIds]
    ),
  ]);

  const collectionsByGame: Record<string, any[]> = {};
  for (const row of colRows) {
    const gid = String(row.boardgame_id);
    if (!collectionsByGame[gid]) collectionsByGame[gid] = [];
    collectionsByGame[gid].push(row);
  }

  const playlogsByGame: Record<string, Record<string, any>> = {};
  for (const row of playRows) {
    const gid = String(row.boardgame_id);
    const pid = String(row.playlog_id);
    if (!playlogsByGame[gid]) playlogsByGame[gid] = {};
    if (!playlogsByGame[gid][pid]) {
      playlogsByGame[gid][pid] = {
        play_date: row.play_date,
        play_count: Number(row.play_count) || 0,
        play_group: row.play_group,
        party_size: row.party_size,
        play_time_min: row.play_time_min,
        ratings: [],
      };
    }
    if (row.user_rating !== null || row.user_comment) {
      playlogsByGame[gid][pid].ratings.push({
        nickname: row.nickname || '미지정',
        rating: toNum(row.user_rating),
        comment: row.user_comment,
      });
    }
  }

  return games.map((g) => {
    const gid = String(g.id);
    const cols = collectionsByGame[gid] || [];
    const logs = Object.values(playlogsByGame[gid] || {});

    const lines: string[] = [`[보드게임] ${g.title}`];
    lines.push(
      g.is_expansion
        ? `구분: 확장판${g.base_game_title ? ` (본판: ${g.base_game_title})` : ''}`
        : '구분: 본판'
    );
    if (g.game_type?.length) lines.push(`게임 타입: ${g.game_type.join(', ')}`);
    if (g.mechanism?.length) lines.push(`메커니즘: ${g.mechanism.join(', ')}`);
    if (g.designer?.length) lines.push(`디자이너: ${g.designer.join(', ')}`);
    if (g.publisher?.length) lines.push(`퍼블리셔: ${g.publisher.join(', ')}`);
    if (g.release_year) lines.push(`발매년도: ${g.release_year}년`);

    const playerParts: string[] = [];
    if (g.min_player && g.max_player) {
      playerParts.push(`${g.min_player}~${g.max_player}명`);
    }
    if (g.best_player?.length) {
      playerParts.push(`베스트 ${g.best_player.join(', ')}명`);
    }
    if (playerParts.length) lines.push(`플레이 인원: ${playerParts.join(' / ')}`);

    if (g.min_play_time_min && g.max_play_time_min) {
      lines.push(`플레이 타임: ${g.min_play_time_min}~${g.max_play_time_min}분`);
    }
    const weightNum = toNum(g.weight);
    if (weightNum !== null) {
      lines.push(`난이도(웨이트): ${weightNum.toFixed(2)} / 5.00`);
    }
    if (g.sleeve && typeof g.sleeve === 'object') {
      const sleeveStr = Object.entries(g.sleeve)
        .map(([k, v]) => `${k}(${v}장)`)
        .join(', ');
      if (sleeveStr) lines.push(`필요 슬리브: ${sleeveStr}`);
    }
    if (g.rule_video_url) lines.push(`룰 영상 보유: ${g.rule_video_url}`);

    const collectTypes: string[] = [];
    const allTags: string[] = [];
    const colRatings: number[] = [];

    for (const c of cols) {
      const ct = c.collect_type;
      collectTypes.push(ct);
      const cParts = [`상태: ${COLLECT_TYPE_KO[ct] || ct}(${ct})`];
      if (c.purchase_price !== null) {
        cParts.push(`구매가 ${Number(c.purchase_price).toLocaleString()}원`);
      }
      if (c.release_price !== null) {
        cParts.push(`정가/특가 ${Number(c.release_price).toLocaleString()}원`);
      }
      if (c.is_sleeved !== null) {
        cParts.push(c.is_sleeved ? '슬리브 착용' : '슬리브 미착용');
      }
      if (c.sleeved_sizes && typeof c.sleeved_sizes === 'object') {
        const sizeEntries = Object.entries(c.sleeved_sizes)
          .map(
            ([sz, st]) => `${sz}(${SLEEVE_SIZE_STATUS_KO[String(st)] || st})`
          )
          .join(', ');
        if (sizeEntries) cParts.push(`규격별 슬리브: ${sizeEntries}`);
      }
      if (c.rating !== null) {
        cParts.push(`개인 평점 ${c.rating}점`);
        colRatings.push(Number(c.rating));
      }
      if (c.catalog_tags?.length) {
        cParts.push(`태그: ${c.catalog_tags.join(', ')}`);
        allTags.push(...c.catalog_tags);
      }
      if (c.upgrades && typeof c.upgrades === 'object') {
        const upgKeys = Object.keys(c.upgrades);
        if (upgKeys.length) cParts.push(`업그레이드: ${upgKeys.join(', ')}`);
      }
      lines.push(`소장 정보: ${cParts.join(', ')}`);
      if (c.personal_comment) lines.push(`소장 메모: ${c.personal_comment}`);
    }

    const totalPlays = logs.reduce((acc, l) => acc + l.play_count, 0);
    const playRatings: number[] = [];
    if (logs.length > 0) {
      const groups = Array.from(
        new Set(logs.map((l) => PLAY_GROUP_KO[l.play_group] || l.play_group))
      ).sort();
      lines.push(
        `총 플레이 기록: ${totalPlays}회 (주요 그룹: ${groups.join(', ')})`
      );
      for (const l of logs.slice(0, 10)) {
        const dateStr = fmtDate(l.play_date) || '날짜 미상';
        const grpStr = PLAY_GROUP_KO[l.play_group] || l.play_group;
        lines.push(
          `- ${dateStr} / ${grpStr} ${l.party_size}명 / ${l.play_count}회 (${l.play_time_min}분)`
        );
        for (const r of l.ratings) {
          if (r.rating !== null) playRatings.push(r.rating);
          const rScore = r.rating !== null ? `${r.rating}점` : '평점 없음';
          const rText = r.comment ? `: ${r.comment}` : '';
          lines.push(`  · ${r.nickname}(${rScore})${rText}`);
        }
      }
    }

    const allRatings = [...colRatings, ...playRatings];
    const avgRating = allRatings.length
      ? Number(
          (allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(2)
        )
      : null;

    return {
      source_table: 'boardgame',
      source_id: gid,
      title: g.title,
      content: lines.join('\n'),
      metadata: {
        domain: 'boardgame',
        title: g.title,
        game_type: g.game_type || [],
        is_expansion: Boolean(g.is_expansion),
        min_player: g.min_player,
        max_player: g.max_player,
        best_player: g.best_player || [],
        weight: weightNum,
        collect_types: Array.from(new Set(collectTypes)).sort(),
        catalog_tags: Array.from(new Set(allTags)).sort(),
        total_plays: totalPlays,
        avg_rating: avgRating,
      },
    };
  });
}

async function fetchPendingCampaigns(limit: number): Promise<VectorDoc[]> {
  const { rows: campaigns } = await pgPool.query(
    `
    SELECT
      s.id, s.boardgame_id, s.game_title, s.campaign_name, s.run_number,
      s.status, s.difficulty, s.players, s.party_roster, s.initial_state,
      s.campaign_state, s.campaign_notes, s.total_entries, s.scenario_count,
      s.interlude_count, s.retry_count, s.linked_playlog_count,
      s.total_play_time_min, s.first_play_date, s.last_play_date,
      s.summary, s.tags
    FROM v_boardgame_campaign_summary s
    JOIN boardgame_campaigns c ON c.id = s.id
    WHERE c.deleted_at IS NULL AND c.vector_sync_status = 'PENDING'
    ORDER BY c.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );
  if (campaigns.length === 0) return [];
  const campaignIds = campaigns.map((c) => String(c.id));

  const { rows: timelineRows } = await pgPool.query(
    `
    SELECT
      campaign_id, step_order, attempt_no, total_attempts_for_step,
      is_final_attempt, include_in_state_sum, entry_type, scenario_code,
      scenario_name, resolution, outcome, retry_reason, content,
      recorded_facts, state_changes, memo, play_date, play_group,
      party_size, play_time_min
    FROM v_boardgame_campaign_timeline
    WHERE campaign_id = ANY($1::uuid[])
    ORDER BY step_order ASC, attempt_no ASC;
    `,
    [campaignIds]
  );

  const logsByCampaign: Record<string, any[]> = {};
  for (const row of timelineRows) {
    const cid = String(row.campaign_id);
    if (!logsByCampaign[cid]) logsByCampaign[cid] = [];
    logsByCampaign[cid].push(row);
  }

  return campaigns.map((c) => {
    const cid = String(c.id);
    const logs = logsByCampaign[cid] || [];
    const displayTitle = `${c.game_title} - ${c.campaign_name} (${c.run_number}회차)`;

    const lines: string[] = [`[보드게임 캠페인] ${displayTitle}`];
    lines.push(
      `진행 상태: ${c.status}${c.difficulty ? ` | 난이도: ${c.difficulty}` : ''}`
    );
    if (c.players?.length) lines.push(`참여 플레이어: ${c.players.join(', ')}`);

    if (
      c.campaign_state &&
      typeof c.campaign_state === 'object' &&
      !Array.isArray(c.campaign_state)
    ) {
      const stateStr = Object.entries(c.campaign_state)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ');
      if (stateStr) lines.push(`누적 캠페인 지표: ${stateStr}`);
    }
    if (Array.isArray(c.party_roster) && c.party_roster.length > 0) {
      lines.push('파티 · 캐릭터 로스터:');
      for (const m of c.party_roster) {
        const f = fmtRosterEntry(m);
        if (f) lines.push(`- ${f}`);
      }
    }
    if (Array.isArray(c.campaign_notes) && c.campaign_notes.length > 0) {
      lines.push(`캠페인 기록지 누적 플래그: ${c.campaign_notes.join(' / ')}`);
    }
    if (c.summary) lines.push(`캠페인 총평: ${c.summary}`);
    if (Array.isArray(c.tags) && c.tags.length > 0) {
      lines.push(`태그: ${c.tags.join(', ')}`);
    }

    if (logs.length > 0) {
      lines.push('시나리오 · 막간 타임라인:');
      for (const l of logs) {
        const head = `#${l.step_order} [${l.entry_type}] ${l.scenario_code ? `${l.scenario_code} ` : ''}${l.scenario_name} (${l.attempt_no}트)`;
        const meta: string[] = [];
        const pDate = fmtDate(l.play_date);
        if (pDate) meta.push(pDate);
        if (l.outcome) meta.push(`결과: ${l.outcome}`);
        if (l.resolution) meta.push(`결말: ${l.resolution}`);
        lines.push(`- ${head}${meta.length ? ` | ${meta.join(', ')}` : ''}`);
        if (l.retry_reason) lines.push(`  · 재도전 사유: ${l.retry_reason}`);
        if (l.content) lines.push(`  · 기록: ${truncateText(l.content, 600)}`);
        if (Array.isArray(l.recorded_facts) && l.recorded_facts.length > 0) {
          lines.push(`  · 사건: ${l.recorded_facts.join(' / ')}`);
        }
        if (
          l.state_changes &&
          typeof l.state_changes === 'object' &&
          !Array.isArray(l.state_changes)
        ) {
          const deltaStr = Object.entries(l.state_changes)
            .map(([k, v]) => `${k} ${fmtSignedNum(v)}`)
            .join(', ');
          if (deltaStr) lines.push(`  · 증감: ${deltaStr}`);
        }
        if (l.memo) lines.push(`  · 메모: ${l.memo}`);
      }
    }

    return {
      source_table: 'boardgame_campaigns',
      source_id: cid,
      title: displayTitle,
      content: truncateText(lines.join('\n'), 5000),
      metadata: {
        domain: 'boardgame_campaigns',
        boardgame_id: String(c.boardgame_id),
        game_title: String(c.game_title),
        campaign_name: String(c.campaign_name),
        title: displayTitle,
        run_number: Number(c.run_number) || 1,
        status: c.status,
        difficulty: c.difficulty,
        players: c.players || [],
        tags: c.tags || [],
      },
    };
  });
}

async function fetchPendingRestaurants(limit: number): Promise<VectorDoc[]> {
  const { rows: restaurants } = await pgPool.query(
    `
    SELECT
      id, title, food_type, ingredient_type, place_type, address,
      open_time, last_order_time, day_off, signature_menu, place_url, is_banned
    FROM restaurant
    WHERE vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );
  if (restaurants.length === 0) return [];
  const restIds = restaurants.map((r) => String(r.id));

  const { rows: logRows } = await pgPool.query(
    `
    SELECT
      restaurant_id, visit_date, ordered_menu, price,
      visit_people_type, rating, personal_comment
    FROM restaurant_log
    WHERE restaurant_id = ANY($1::uuid[])
    ORDER BY visit_date DESC;
    `,
    [restIds]
  );

  const logsByRest: Record<string, any[]> = {};
  for (const row of logRows) {
    const rid = String(row.restaurant_id);
    if (!logsByRest[rid]) logsByRest[rid] = [];
    logsByRest[rid].push(row);
  }

  return restaurants.map((r) => {
    const rid = String(r.id);
    const logs = logsByRest[rid] || [];
    const lines: string[] = [
      `[식당] ${r.title}${r.place_type ? ` (${r.place_type})` : ''}`,
    ];
    if (r.is_banned) lines.push('상태: 재방문 금지(차단된 식당)');
    lines.push(
      `분류: ${r.food_type}${r.ingredient_type?.length ? ` / 주재료: ${r.ingredient_type.join(', ')}` : ''}`
    );
    if (r.address) lines.push(`주소: ${r.address}`);
    const openS = fmtTime(r.open_time);
    const lastS = fmtTime(r.last_order_time);
    if (openS || lastS) {
      lines.push(`영업시간: ${openS || '미상'} ~ 라스트오더 ${lastS || '미상'}`);
    }
    if (r.day_off?.length) lines.push(`정기 휴무일: ${r.day_off.join(', ')}요일`);
    if (r.signature_menu?.length) {
      lines.push(`대표 메뉴: ${r.signature_menu.join(', ')}`);
    }

    const ratings = logs
      .map((l) => toNum(l.rating))
      .filter((v): v is number => v !== null);
    const prices = logs
      .map((l) => toNum(l.price))
      .filter((v): v is number => v !== null);
    const peopleTypes = Array.from(
      new Set(logs.map((l) => l.visit_people_type).filter(Boolean))
    ).sort();
    const avgRating = ratings.length
      ? Number(
          (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2)
        )
      : null;
    const avgPrice = prices.length
      ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
      : null;

    if (logs.length > 0) {
      const parts = [`총 ${logs.length}회 방문`];
      if (avgRating !== null) parts.push(`평균 평점 ${avgRating}점`);
      if (avgPrice !== null) parts.push(`평균 지출 ${avgPrice.toLocaleString()}원`);
      if (peopleTypes.length) parts.push(`동행: ${peopleTypes.join(', ')}`);
      lines.push(`방문 요약: ${parts.join(', ')}`);
      for (const l of logs.slice(0, 10)) {
        lines.push(
          `- ${fmtDate(l.visit_date)} (${l.visit_people_type || '미기록'}) | 주문: ${l.ordered_menu?.join(', ') || '미기록'} | ${l.price !== null ? `${Number(l.price).toLocaleString()}원` : '금액 미기록'} | ${l.rating !== null ? `${l.rating}점` : '평점 없음'}`
        );
        if (l.personal_comment) lines.push(`  · 후기: ${l.personal_comment}`);
      }
    }

    return {
      source_table: 'restaurant',
      source_id: rid,
      title: r.title,
      content: lines.join('\n'),
      metadata: {
        domain: 'restaurant',
        title: r.title,
        food_type: r.food_type,
        ingredient_type: r.ingredient_type || [],
        place_type: r.place_type,
        day_off: r.day_off || [],
        is_banned: Boolean(r.is_banned),
        visit_count: logs.length,
        avg_rating: avgRating,
        avg_price: avgPrice,
      },
    };
  });
}

async function fetchPendingMusic(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT source_id, title, document_text, content_hash, metadata
    FROM v_music_rag_documents
    WHERE vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const viewMeta =
      r.metadata && typeof r.metadata === 'object'
        ? (r.metadata as Record<string, unknown>)
        : {};
    return {
      source_table: 'music',
      source_id: String(r.source_id),
      title: String(r.title),
      content: String(r.document_text),
      metadata: {
        ...viewMeta,
        domain: 'music',
        title: String(r.title),
        content_hash: String(r.content_hash),
      },
    };
  });
}

async function fetchPendingAnime(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      r.source_id, r.title, r.document_text, r.content_hash, r.metadata,
      g.title AS source_game_title
    FROM v_anime_rag_documents r
    LEFT JOIN game g
      ON r.metadata->>'source_type' = 'GAME'
     AND r.metadata->>'source_id' IS NOT NULL
     AND g.id::text = r.metadata->>'source_id'
    WHERE r.vector_sync_status = 'PENDING'
    ORDER BY r.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const viewMeta =
      r.metadata && typeof r.metadata === 'object'
        ? (r.metadata as Record<string, unknown>)
        : {};
    const baseText = String(r.document_text);
    const content = r.source_game_title
      ? `${baseText}\n원작 게임 제목: ${r.source_game_title}`
      : baseText;
    return {
      source_table: 'anime',
      source_id: String(r.source_id),
      title: String(r.title),
      content,
      metadata: {
        ...viewMeta,
        domain: 'anime',
        title: String(r.title),
        content_hash: String(r.content_hash),
        ...(r.source_game_title
          ? { source_game_title: String(r.source_game_title) }
          : {}),
      },
    };
  });
}

async function fetchPendingGames(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, genre, tag, title, company, platform, store,
      release_date, end_date, play_time_hour, rating,
      play_state, size_mb, personal_comment
    FROM game
    WHERE vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [`[게임] ${r.title}`];
    if (r.genre?.length) lines.push(`장르: ${r.genre.join(', ')}`);
    if (r.tag?.length) lines.push(`태그: ${r.tag.join(', ')}`);
    if (r.company?.length) lines.push(`제작/유통사: ${r.company.join(', ')}`);
    const env: string[] = [];
    if (r.platform) env.push(`플랫폼 ${r.platform}`);
    if (r.store) env.push(`스토어 ${r.store}`);
    if (r.release_date) env.push(`발매일 ${fmtDate(r.release_date)}`);
    if (env.length) lines.push(`기본 정보: ${env.join(', ')}`);

    const play: string[] = [];
    if (r.play_state) {
      play.push(`상태: ${GAME_STATE_KO[r.play_state] || r.play_state}(${r.play_state})`);
    }
    if (r.play_time_hour !== null) play.push(`플레이 타임 ${r.play_time_hour}시간`);
    if (r.end_date) play.push(`엔딩/최근 플레이 ${fmtDate(r.end_date)}`);
    if (r.rating !== null) play.push(`개인 평점 ${r.rating}점`);
    if (play.length) lines.push(play.join(', '));
    if (r.personal_comment) lines.push(`개인 코멘트: ${r.personal_comment}`);

    return {
      source_table: 'game',
      source_id: String(r.id),
      title: r.title,
      content: lines.join('\n'),
      metadata: {
        domain: 'game',
        title: r.title,
        genre: r.genre || [],
        tag: r.tag || [],
        platform: r.platform,
        store: r.store,
        play_state: r.play_state,
        rating: r.rating,
        play_time_hour: r.play_time_hour,
      },
    };
  });
}

// =========================================================
// [MEKA 7~11] 식단 · 패션 · 신체측정 · 증상 · 레시피
// =========================================================
async function fetchPendingMeals(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, meal_date, meal_time, meal_type, source_type, menu_items,
      menu_summary, restaurant_name, recipe_name, rating, memo, tags
    FROM v_active_meals
    WHERE vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const dateStr = fmtDate(r.meal_date) || '';
    const timeStr = fmtTime(r.meal_time);
    const title = `${dateStr} ${r.meal_type}: ${r.menu_summary}`;
    const lines: string[] = [
      `[식단 기록] ${dateStr}${timeStr ? ` ${timeStr}` : ''} ${r.meal_type} (${r.source_type})`,
      `메뉴: ${(r.menu_items || []).join(', ')}`,
    ];
    if (r.restaurant_name) lines.push(`식당: ${r.restaurant_name}`);
    if (r.recipe_name) lines.push(`연동 레시피: ${r.recipe_name}`);
    if (r.rating !== null) lines.push(`만족도 평점: ${r.rating}/5`);
    if (r.memo) lines.push(`메모: ${r.memo}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'meals',
      source_id: String(r.id),
      title,
      content: lines.join('\n'),
      metadata: {
        domain: 'meals',
        title,
        meal_date: dateStr,
        meal_type: r.meal_type,
        source_type: r.source_type,
        rating: r.rating,
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingFashion(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, status, category, sub_category, seasons, name, brand, colors,
      size_label, fit, measurements, materials, price_krw, purchase_date,
      purchase_place, disposed_date, priority, rating, is_favorite, memo, tags
    FROM fashion_items
    WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const title = r.brand ? `${r.brand} ${r.name}` : r.name;
    const lines: string[] = [
      `[패션·옷장] ${title}`,
      `상태: ${r.status} | 분류: ${r.category}${r.sub_category ? ` / ${r.sub_category}` : ''}`,
    ];
    if (r.seasons?.length) lines.push(`계절: ${r.seasons.join(', ')}`);
    if (r.colors?.length) lines.push(`색상: ${r.colors.join(', ')}`);
    const spec: string[] = [];
    if (r.size_label) spec.push(`사이즈 ${r.size_label}`);
    if (r.fit) spec.push(`핏 ${r.fit}`);
    if (r.materials?.length) spec.push(`소재 ${r.materials.join(', ')}`);
    if (spec.length) lines.push(`스펙: ${spec.join(' | ')}`);
    if (
      r.measurements &&
      typeof r.measurements === 'object' &&
      Object.keys(r.measurements).length > 0
    ) {
      const mStr = Object.entries(r.measurements)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ');
      lines.push(`실측: ${mStr}`);
    }
    const buy: string[] = [];
    if (r.price_krw !== null) buy.push(`가격 ${Number(r.price_krw).toLocaleString()}원`);
    if (r.purchase_date) buy.push(`구매일 ${fmtDate(r.purchase_date)}`);
    if (r.purchase_place) buy.push(`구매처 ${r.purchase_place}`);
    if (r.rating !== null) buy.push(`평점 ${r.rating}/5`);
    if (buy.length) lines.push(`구매·평가: ${buy.join(' | ')}`);
    if (r.memo) lines.push(`메모: ${r.memo}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'fashion_items',
      source_id: String(r.id),
      title,
      content: lines.join('\n'),
      metadata: {
        domain: 'fashion_items',
        title,
        status: r.status,
        category: r.category,
        seasons: r.seasons || [],
        brand: r.brand,
        rating: r.rating,
        is_favorite: Boolean(r.is_favorite),
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingBodyMetrics(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, measured_date, measured_time, measure_type, measure_condition,
      weight_kg, skeletal_muscle_kg, body_fat_kg, body_fat_pct, inbody_score, memo
    FROM body_metrics
    WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const dateStr = fmtDate(r.measured_date) || '';
    const title = `${dateStr} ${r.measure_type}${r.weight_kg ? ` (${r.weight_kg}kg)` : ''}`;
    const lines: string[] = [
      `[신체 측정] ${dateStr}${r.measured_time ? ` ${fmtTime(r.measured_time)}` : ''} (${r.measure_type}${r.measure_condition ? ` / ${r.measure_condition}` : ''})`,
    ];
    const metrics: string[] = [];
    if (r.weight_kg !== null) metrics.push(`체중 ${r.weight_kg}kg`);
    if (r.skeletal_muscle_kg !== null) metrics.push(`골격근량 ${r.skeletal_muscle_kg}kg`);
    if (r.body_fat_kg !== null) metrics.push(`체지방량 ${r.body_fat_kg}kg`);
    if (r.body_fat_pct !== null) metrics.push(`체지방률 ${r.body_fat_pct}%`);
    if (r.inbody_score !== null) metrics.push(`인바디 점수 ${r.inbody_score}점`);
    if (metrics.length) lines.push(`수치: ${metrics.join(', ')}`);
    if (r.memo) lines.push(`메모: ${r.memo}`);

    return {
      source_table: 'body_metrics',
      source_id: String(r.id),
      title,
      content: lines.join('\n'),
      metadata: {
        domain: 'body_metrics',
        title,
        measured_date: dateStr,
        measure_type: r.measure_type,
        measure_condition: r.measure_condition,
        weight_kg: toNum(r.weight_kg),
      },
    };
  });
}

async function fetchPendingSymptomLogs(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, symptom_date, symptom_time, body_part, symptom_name, severity,
      status, ended_date, duration_days, duration_min, triggers,
      description, action_taken, linked_hospital_name, linked_diagnosis, tags
    FROM v_active_symptom_logs
    WHERE vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const dateStr = fmtDate(r.symptom_date) || '';
    const title = `${dateStr} [${r.body_part}] ${r.symptom_name}`;
    const lines: string[] = [
      `[증상 일지] ${title}`,
      `상태: ${r.status}${r.severity !== null ? ` | 강도: ${r.severity}/5` : ''}${r.ended_date ? ` | 종료일: ${fmtDate(r.ended_date)}` : ''}`,
    ];
    if (r.triggers?.length) lines.push(`유발 요인: ${r.triggers.join(', ')}`);
    if (r.description) lines.push(`상세 증상: ${r.description}`);
    if (r.action_taken) lines.push(`대처·복약: ${r.action_taken}`);
    if (r.linked_hospital_name || r.linked_diagnosis) {
      lines.push(
        `연동 진료: ${r.linked_hospital_name || ''}${r.linked_diagnosis ? ` (${r.linked_diagnosis})` : ''}`
      );
    }
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'symptom_logs',
      source_id: String(r.id),
      title,
      content: lines.join('\n'),
      metadata: {
        domain: 'symptom_logs',
        title,
        symptom_date: dateStr,
        body_part: r.body_part,
        status: r.status,
        severity: r.severity,
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingRecipes(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      r.recipe_id, r.name, r.genre, r.dish_type, r.cook_time_min,
      r.difficulty, r.recipe_rating, r.ingredient_names, r.tags,
      r.embedding_text, r.content_hash
    FROM v_recipe_rag_documents r
    LEFT JOIN knowledge_vectors kv
      ON kv.source_table = 'recipe' AND kv.source_id = r.recipe_id
    WHERE kv.id IS NULL
       OR kv.metadata->>'content_hash' IS DISTINCT FROM r.content_hash
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => ({
    source_table: 'recipe',
    source_id: String(r.recipe_id),
    title: String(r.name),
    content: truncateText(String(r.embedding_text), 4500),
    metadata: {
      domain: 'recipe',
      title: String(r.name),
      genre: r.genre,
      dish_type: r.dish_type,
      cook_time_min: r.cook_time_min,
      difficulty: r.difficulty,
      rating: r.recipe_rating,
      ingredient_names: r.ingredient_names || [],
      tags: r.tags || [],
      content_hash: String(r.content_hash),
    },
  }));
}

// =========================================================
// [MEKA 12~20] 스터디 · 리뷰 · 독서 · 영화 · 트러블슈팅 · 생활버그 · 여행 · 메모 · 일기
// =========================================================
async function fetchPendingStudyNotes(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      s.id, s.study_date, s.study_type, s.title, s.summary, s.content,
      s.key_takeaways, s.mastery_status, s.understanding_level,
      s.source_type, s.source_title, s.tags, p.title AS parent_title
    FROM study_notes s
    LEFT JOIN study_notes p ON p.id = s.parent_note_id AND p.deleted_at IS NULL
    WHERE s.deleted_at IS NULL AND s.vector_sync_status = 'PENDING'
    ORDER BY s.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [
      `[스터디 노트] ${r.title}`,
      `분류: ${r.study_type} | 학습일: ${fmtDate(r.study_date)} | 상태: ${r.mastery_status}${r.understanding_level !== null ? ` (이해도 ${r.understanding_level}/5)` : ''}`,
    ];
    if (r.parent_title) lines.push(`상위 노트: ${r.parent_title}`);
    if (r.source_type || r.source_title) {
      lines.push(
        `출처: ${r.source_type || ''}${r.source_title ? ` - ${r.source_title}` : ''}`
      );
    }
    if (r.summary) lines.push(`요약: ${r.summary}`);
    if (r.key_takeaways?.length) {
      lines.push(`핵심 정리: ${r.key_takeaways.join(' / ')}`);
    }
    lines.push(`본문:\n${truncateText(r.content, 3500)}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'study_notes',
      source_id: String(r.id),
      title: String(r.title),
      content: lines.join('\n'),
      metadata: {
        domain: 'study_notes',
        title: String(r.title),
        study_type: r.study_type,
        study_date: fmtDate(r.study_date),
        status: r.mastery_status,
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingReviews(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      r.id, c.name AS category_name, r.title, r.subject_name, r.written_date,
      r.status, r.rating, r.summary, r.pros, r.cons, r.sections,
      r.has_spoiler, r.tags
    FROM reviews r
    JOIN review_categories c ON c.id = r.category_id AND c.deleted_at IS NULL
    WHERE r.deleted_at IS NULL AND r.vector_sync_status = 'PENDING'
    ORDER BY r.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [
      `[리뷰] ${r.title}${r.subject_name ? ` (대상: ${r.subject_name})` : ''}`,
      `카테고리: ${r.category_name} | 작성일: ${fmtDate(r.written_date)} | 상태: ${r.status}${r.rating !== null ? ` | 평점: ${r.rating}/5` : ''}${r.has_spoiler ? ' | 스포일러 포함' : ''}`,
    ];
    if (r.summary) lines.push(`요약: ${r.summary}`);
    if (r.pros?.length) lines.push(`장점: ${r.pros.join(' / ')}`);
    if (r.cons?.length) lines.push(`단점: ${r.cons.join(' / ')}`);
    if (Array.isArray(r.sections) && r.sections.length > 0) {
      const secText = r.sections
        .map((s: any) => {
          const h = s?.heading ? `## ${s.heading}\n` : '';
          const b = s?.body ? String(s.body).trim() : '';
          return `${h}${b}`.trim();
        })
        .filter(Boolean)
        .join('\n\n');
      if (secText) lines.push(`본문:\n${truncateText(secText, 3500)}`);
    }
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'reviews',
      source_id: String(r.id),
      title: String(r.title),
      content: lines.join('\n'),
      metadata: {
        domain: 'reviews',
        title: String(r.title),
        category_name: r.category_name,
        status: r.status,
        rating: r.rating,
        has_spoiler: Boolean(r.has_spoiler),
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingBooks(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, title, subtitle, authors, translator, publisher, genre,
      is_series, total_volumes, current_volume, status, started_date,
      finished_date, read_count, rating, is_favorite, comment,
      highlights, format, acquisition_source, tags
    FROM books
    WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [
      `[독서] ${r.title}${r.subtitle ? ` - ${r.subtitle}` : ''}`,
      `저자: ${(r.authors || []).join(', ')}${r.translator ? ` (역: ${r.translator})` : ''}${r.publisher ? ` | 출판사: ${r.publisher}` : ''}`,
      `장르: ${r.genre} | 상태: ${BOOK_STATUS_KO[r.status] || r.status}(${r.status})${r.rating !== null ? ` | 평점: ${r.rating}/5` : ''} | 형태: ${r.format}`,
    ];
    if (r.is_series) {
      lines.push(`시리즈: ${r.current_volume}/${r.total_volumes}권`);
    }
    if (r.finished_date || r.started_date) {
      lines.push(
        `독서 기간: ${fmtDate(r.started_date) || '미상'} ~ ${fmtDate(r.finished_date) || '진행중'} (${r.read_count}회)`
      );
    }
    if (r.comment) lines.push(`감상 코멘트: ${truncateText(r.comment, 2000)}`);
    if (r.highlights?.length) {
      lines.push(`인상 깊은 구절:\n- ${r.highlights.join('\n- ')}`);
    }
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'books',
      source_id: String(r.id),
      title: String(r.title),
      content: truncateText(lines.join('\n'), 4500),
      metadata: {
        domain: 'books',
        title: String(r.title),
        genre: r.genre,
        status: r.status,
        rating: r.rating,
        is_favorite: Boolean(r.is_favorite),
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingMovies(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, title, original_title, series_name, genres, countries, directors,
      cast_members, release_date, runtime_min, status, watched_date,
      watch_count, viewing_channel, rating, is_favorite, comment, quotes, tags
    FROM movies
    WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [
      `[영화] ${r.title}${r.original_title ? ` (${r.original_title})` : ''}`,
      `장르: ${(r.genres || []).join(', ')} | 상태: ${MOVIE_STATUS_KO[r.status] || r.status}(${r.status})${r.rating !== null ? ` | 평점: ${r.rating}/5` : ''}`,
    ];
    if (r.series_name) lines.push(`시리즈: ${r.series_name}`);
    if (r.directors?.length) lines.push(`감독: ${r.directors.join(', ')}`);
    if (r.cast_members?.length) {
      lines.push(`출연: ${r.cast_members.slice(0, 8).join(', ')}`);
    }
    if (r.watched_date || r.viewing_channel) {
      lines.push(
        `관람 정보: ${fmtDate(r.watched_date) || '날짜 미상'}${r.viewing_channel ? ` (${r.viewing_channel})` : ''}, ${r.watch_count}회`
      );
    }
    if (r.comment) lines.push(`감상 코멘트: ${truncateText(r.comment, 2000)}`);
    if (r.quotes?.length) lines.push(`명대사:\n- ${r.quotes.join('\n- ')}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'movies',
      source_id: String(r.id),
      title: String(r.title),
      content: truncateText(lines.join('\n'), 4500),
      metadata: {
        domain: 'movies',
        title: String(r.title),
        genres: r.genres || [],
        status: r.status,
        rating: r.rating,
        is_favorite: Boolean(r.is_favorite),
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingProjectTroubleshooting(
  limit: number
): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      pt.id, pt.occurred_date, pt.title, pt.severity, pt.status,
      pt.symptom, pt.root_cause, pt.solution, pt.prevention, pt.tags,
      p.name AS project_name, t.title AS task_title
    FROM project_troubleshooting_logs pt
    JOIN projects p ON p.id = pt.project_id AND p.deleted_at IS NULL
    LEFT JOIN project_tasks t ON t.id = pt.task_id AND t.deleted_at IS NULL
    WHERE pt.deleted_at IS NULL AND pt.vector_sync_status = 'PENDING'
    ORDER BY pt.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const title = `[${r.project_name}] ${r.title}`;
    const lines: string[] = [
      `[프로젝트 트러블슈팅] ${title}`,
      `발생일: ${fmtDate(r.occurred_date)} | 심각도: ${r.severity} | 상태: ${r.status}${r.task_title ? ` | 태스크: ${r.task_title}` : ''}`,
      `증상/에러 로그:\n${truncateText(r.symptom, 1200)}`,
    ];
    if (r.root_cause) lines.push(`원인 분석: ${truncateText(r.root_cause, 1000)}`);
    if (r.solution) lines.push(`해결 방법: ${truncateText(r.solution, 1200)}`);
    if (r.prevention) lines.push(`재발 방지: ${truncateText(r.prevention, 800)}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'project_troubleshooting_logs',
      source_id: String(r.id),
      title,
      content: truncateText(lines.join('\n'), 4500),
      metadata: {
        domain: 'project_troubleshooting_logs',
        title,
        project_name: r.project_name,
        severity: r.severity,
        status: r.status,
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingLifeBugs(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, logged_date, last_occurred_date, category, tags, title, detail,
      annoyance_level, occurrence_count, controllability, solution_idea,
      status, resolution_note
    FROM life_bugs
    WHERE deleted_at IS NULL AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [
      `[생활 버그] ${r.title}`,
      `카테고리: ${r.category || '미분류'} | 상태: ${r.status} | 통제성: ${r.controllability} | 불편도: ${r.annoyance_level ?? '-'}/5 | 발생 ${r.occurrence_count}회 (최근 ${fmtDate(r.last_occurred_date)})`,
    ];
    if (r.detail) lines.push(`상세 내용: ${r.detail}`);
    if (r.solution_idea) lines.push(`개선 아이디어: ${r.solution_idea}`);
    if (r.resolution_note) lines.push(`해결 기록: ${r.resolution_note}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'life_bugs',
      source_id: String(r.id),
      title: String(r.title),
      content: lines.join('\n'),
      metadata: {
        domain: 'life_bugs',
        title: String(r.title),
        category: r.category,
        status: r.status,
        controllability: r.controllability,
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingTrips(limit: number): Promise<VectorDoc[]> {
  const { rows: trips } = await pgPool.query(
    `
    SELECT
      s.id, s.title, s.status, s.start_date, s.end_date, s.nights, s.days,
      s.countries, s.regions, s.headcount, s.travel_group, s.companions,
      s.purpose, s.transportation, s.rating, s.total_expense_krw,
      s.comment, s.tags
    FROM v_trip_summary s
    JOIN trips t ON t.id = s.id
    WHERE t.deleted_at IS NULL AND t.vector_sync_status = 'PENDING'
    ORDER BY t.updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );
  if (trips.length === 0) return [];
  const tripIds = trips.map((t) => String(t.id));

  const { rows: spotRows } = await pgPool.query(
    `
    SELECT trip_id, spot_type, visit_date, name, region, rating, memo
    FROM trip_spots
    WHERE trip_id = ANY($1::uuid[]) AND deleted_at IS NULL
    ORDER BY visit_date ASC, visit_order ASC;
    `,
    [tripIds]
  );

  const spotsByTrip: Record<string, any[]> = {};
  for (const s of spotRows) {
    const tid = String(s.trip_id);
    if (!spotsByTrip[tid]) spotsByTrip[tid] = [];
    spotsByTrip[tid].push(s);
  }

  return trips.map((t) => {
    const tid = String(t.id);
    const spots = spotsByTrip[tid] || [];
    const lines: string[] = [
      `[여행 기록] ${t.title}`,
      `기간: ${fmtDate(t.start_date)} ~ ${fmtDate(t.end_date)} (${t.nights}박 ${t.days}일) | 상태: ${t.status}${t.rating !== null ? ` | 평점: ${t.rating}/5` : ''}`,
      `지역: ${(t.countries || []).join(', ')}${t.regions?.length ? ` (${t.regions.join(', ')})` : ''} | 동행: ${t.travel_group} ${t.headcount}명${t.companions?.length ? ` (${t.companions.join(', ')})` : ''}`,
    ];
    if (t.purpose) lines.push(`목적: ${t.purpose}`);
    if (Number(t.total_expense_krw) > 0) {
      lines.push(`총 경비: ${Number(t.total_expense_krw).toLocaleString()}원`);
    }
    if (t.comment) lines.push(`총평: ${truncateText(t.comment, 1500)}`);
    if (spots.length > 0) {
      lines.push('방문 스팟:');
      for (const s of spots.slice(0, 30)) {
        lines.push(
          `- ${fmtDate(s.visit_date)} [${s.spot_type}] ${s.name}${s.region ? ` (${s.region})` : ''}${s.rating !== null ? ` ${s.rating}점` : ''}${s.memo ? ` — ${s.memo}` : ''}`
        );
      }
    }
    if (t.tags?.length) lines.push(`태그: ${t.tags.join(', ')}`);

    return {
      source_table: 'trips',
      source_id: tid,
      title: String(t.title),
      content: truncateText(lines.join('\n'), 4800),
      metadata: {
        domain: 'trips',
        title: String(t.title),
        status: t.status,
        countries: t.countries || [],
        regions: t.regions || [],
        rating: t.rating,
        tags: t.tags || [],
      },
    };
  });
}

async function fetchPendingMemos(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT id, content, tags, is_pinned, updated_at
    FROM memos
    WHERE deleted_at IS NULL
      AND btrim(content) <> ''
      AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const firstLine = String(r.content).trim().split('\n')[0].slice(0, 40);
    const lines: string[] = [
      `[메모] ${firstLine}`,
      truncateText(r.content, 3000),
    ];
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'memos',
      source_id: String(r.id),
      title: firstLine || '(메모)',
      content: lines.join('\n'),
      metadata: {
        domain: 'memos',
        title: firstLine,
        is_pinned: Boolean(r.is_pinned),
        tags: r.tags || [],
      },
    };
  });
}

async function fetchPendingDiaries(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, diary_date, content, mood_score, emotions, weather,
      highlights, tomorrow_note, tags
    FROM diaries
    WHERE deleted_at IS NULL
      AND exclude_from_rag = FALSE
      AND vector_sync_status = 'PENDING'
    ORDER BY updated_at ASC
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const dateStr = fmtDate(r.diary_date) || '';
    const title = `${dateStr} 일기`;
    const lines: string[] = [
      `[일기] ${dateStr}${r.weather ? ` | 날씨: ${r.weather}` : ''}${r.mood_score !== null ? ` | 기분: ${r.mood_score}/5` : ''}`,
    ];
    if (r.emotions?.length) lines.push(`감정: ${r.emotions.join(', ')}`);
    if (r.highlights?.length) lines.push(`하이라이트: ${r.highlights.join(' / ')}`);
    lines.push(`본문:\n${truncateText(r.content, 3500)}`);
    if (r.tomorrow_note) lines.push(`내일 메모: ${r.tomorrow_note}`);
    if (r.tags?.length) lines.push(`태그: ${r.tags.join(', ')}`);

    return {
      source_table: 'diaries',
      source_id: String(r.id),
      title,
      content: lines.join('\n'),
      metadata: {
        domain: 'diaries',
        title,
        diary_date: dateStr,
        mood_score: r.mood_score,
        emotions: r.emotions || [],
        tags: r.tags || [],
      },
    };
  });
}

// GET: 현재 전체 20개 도메인 PENDING 건수 조회
export async function GET() {
  try {
    const pendingByTable = await getPendingCounts();
    const totalPending = Object.values(pendingByTable).reduce(
      (a, b) => a + b,
      0
    );
    return NextResponse.json({ pendingByTable, totalPending });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'PENDING 건수 조회 실패' },
      { status: 500 }
    );
  }
}

// POST: 1회 호출당 최대 1배치(5건) 증분 동기화 + 고아 벡터 정리
export async function POST() {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const { cleanedTotal } = await cleanupStaleVectors();

    const pipelines: Array<{
      key: DomainKey;
      label: string;
      fetcher: (limit: number) => Promise<VectorDoc[]>;
    }> = [
      // GATAN 6종
      { key: 'boardgame', label: '보드게임', fetcher: fetchPendingBoardgames },
      {
        key: 'boardgame_campaigns',
        label: '캠페인',
        fetcher: fetchPendingCampaigns,
      },
      { key: 'restaurant', label: '식당', fetcher: fetchPendingRestaurants },
      { key: 'music', label: '음악', fetcher: fetchPendingMusic },
      { key: 'anime', label: '애니', fetcher: fetchPendingAnime },
      { key: 'game', label: '게임', fetcher: fetchPendingGames },
      // MEKA 14종
      { key: 'meals', label: '식단', fetcher: fetchPendingMeals },
      { key: 'recipe', label: '레시피', fetcher: fetchPendingRecipes },
      { key: 'fashion_items', label: '패션', fetcher: fetchPendingFashion },
      { key: 'body_metrics', label: '신체측정', fetcher: fetchPendingBodyMetrics },
      { key: 'symptom_logs', label: '증상일지', fetcher: fetchPendingSymptomLogs },
      { key: 'study_notes', label: '스터디', fetcher: fetchPendingStudyNotes },
      { key: 'reviews', label: '리뷰', fetcher: fetchPendingReviews },
      { key: 'books', label: '독서', fetcher: fetchPendingBooks },
      { key: 'movies', label: '영화', fetcher: fetchPendingMovies },
      {
        key: 'project_troubleshooting_logs',
        label: '트러블슈팅',
        fetcher: fetchPendingProjectTroubleshooting,
      },
      { key: 'life_bugs', label: '생활버그', fetcher: fetchPendingLifeBugs },
      { key: 'trips', label: '여행', fetcher: fetchPendingTrips },
      { key: 'memos', label: '메모', fetcher: fetchPendingMemos },
      { key: 'diaries', label: '일기', fetcher: fetchPendingDiaries },
    ];

    let targetLabel = '';
    let batchDocs: VectorDoc[] = [];

    for (const p of pipelines) {
      const docs = await p.fetcher(BATCH_SIZE);
      if (docs.length > 0) {
        targetLabel = p.label;
        batchDocs = docs;
        break;
      }
    }

    if (batchDocs.length === 0) {
      const pendingByTable = await getPendingCounts();
      return NextResponse.json({
        done: true,
        syncedCount: 0,
        cleanedTotal,
        pendingByTable,
        totalPending: 0,
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    let embeddings: number[][];
    try {
      const embedRes = await ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: batchDocs.map((d) => d.content),
        config: {
          taskType: 'RETRIEVAL_DOCUMENT',
          outputDimensionality: EMBEDDING_DIM,
        },
      });
      embeddings = (embedRes.embeddings || []).map((e) => e.values || []);
      if (
        embeddings.length !== batchDocs.length ||
        embeddings.some((v) => v.length === 0)
      ) {
        throw new Error(
          `임베딩 결과 개수 불일치 (요청 ${batchDocs.length}건, 응답 ${embeddings.length}건)`
        );
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
        const isDailyOrZero = /PerDay|Daily|limit:\s*0/i.test(errMsg);

        return NextResponse.json(
          {
            rateLimited: true,
            dailyExhausted: isDailyOrZero,
            retryAfterSec: parseRetryDelay(errMsg),
            error: isDailyOrZero
              ? '일일 할당량(RPD) 초과 또는 한도 0 제한입니다.'
              : 'Gemini 임베딩 분당 한도에 도달했습니다.',
            detail: errMsg,
          },
          { status: 429 }
        );
      }
      throw err;
    }

    const upsertSql = `
      INSERT INTO knowledge_vectors (
        source_table, source_id, content, metadata, embedding, updated_at
      )
      VALUES ($1, $2, $3, $4::jsonb, $5::vector, CURRENT_TIMESTAMP)
      ON CONFLICT (source_table, source_id)
      DO UPDATE SET
        content = EXCLUDED.content,
        metadata = EXCLUDED.metadata,
        embedding = EXCLUDED.embedding,
        updated_at = CURRENT_TIMESTAMP;
    `;

    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < batchDocs.length; i++) {
        const doc = batchDocs[i];
        const vec = embeddings[i];
        await client.query(upsertSql, [
          doc.source_table,
          doc.source_id,
          doc.content,
          JSON.stringify(doc.metadata),
          fmtVector(vec),
        ]);
        const updateSql = SYNC_UPDATE_QUERIES[doc.source_table];
        if (updateSql) {
          await client.query(updateSql, [doc.source_id]);
        }
      }
      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK');
      throw dbErr;
    } finally {
      client.release();
    }

    const pendingByTable = await getPendingCounts();
    const totalPending = Object.values(pendingByTable).reduce(
      (a, b) => a + b,
      0
    );

    return NextResponse.json({
      done: totalPending === 0,
      domainLabel: targetLabel,
      syncedCount: batchDocs.length,
      cleanedTotal,
      titlesPreview: batchDocs.slice(0, 3).map((d) => d.title),
      pendingByTable,
      totalPending,
    });
  } catch (err: unknown) {
    console.error('Vector Sync API Error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : '벡터 동기화 중 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}