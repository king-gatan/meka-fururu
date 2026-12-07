import { NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { pgPool, fmtVector } from '@/lib/pg';

export const maxDuration = 60;

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
const BATCH_SIZE = 5; //20->5

type DomainKey = 'boardgame' | 'restaurant' | 'music' | 'anime' | 'game';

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

const SOURCE_TYPE_KO: Record<string, string> = {
  ANIME: '애니메이션',
  MOVIE: '영화',
  GAME: '게임',
  ORIGINAL: '오리지널',
  COMICS: '만화',
  L_NOVEL: '라이트노벨',
  W_NOVEL: '웹소설',
  NOVEL: '소설',
  DRAMA: '드라마',
};

const WATCH_STATE_KO: Record<string, string> = {
  SEEN: '시청 완료',
  DROP: '하차',
  WATCHING: '시청 중',
  PAUSE: '보류',
};

const GAME_STATE_KO: Record<string, string> = {
  CLEAR: '클리어',
  SKIP: '스킵',
  READY: '플레이 예정',
  PAUSE: '중단',
  DROP: '하차',
  PLAYING: '플레이 중',
};

const SYNC_UPDATE_QUERIES: Record<DomainKey, string> = {
  boardgame: "UPDATE boardgame SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  restaurant: "UPDATE restaurant SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  music: "UPDATE music SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  anime: "UPDATE anime SET vector_sync_status = 'SYNCED' WHERE id = $1;",
  game: "UPDATE game SET vector_sync_status = 'SYNCED' WHERE id = $1;",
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

function parseRetryDelay(errorMsg: string, defaultWait = 65): number {
  const match = errorMsg.match(/retry in (\d+(?:\.\d+)?)s/i);
  if (match) return Math.ceil(Number(match[1])) + 3;
  return defaultWait;
}

async function getPendingCounts(): Promise<Record<DomainKey, number>> {
  const res = await pgPool.query(`
    SELECT 'boardgame' AS domain, COUNT(*)::int AS cnt FROM boardgame WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'restaurant', COUNT(*)::int FROM restaurant WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'music', COUNT(*)::int FROM music WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'anime', COUNT(*)::int FROM anime WHERE vector_sync_status = 'PENDING'
    UNION ALL
    SELECT 'game', COUNT(*)::int FROM game WHERE vector_sync_status = 'PENDING';
  `);

  const counts: Record<DomainKey, number> = {
    boardgame: 0,
    restaurant: 0,
    music: 0,
    anime: 0,
    game: 0,
  };
  for (const row of res.rows) {
    counts[row.domain as DomainKey] = Number(row.cnt) || 0;
  }
  return counts;
}

// =========================================================
// 1. 보드게임 계열 조회 및 자연어 직렬화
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
        purchase_date, is_sleeved, upgrades, catalog_tags, rating, personal_comment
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
    if (g.is_expansion) {
      lines.push(`구분: 확장판${g.base_game_title ? ` (본판: ${g.base_game_title})` : ''}`);
    } else {
      lines.push('구분: 본판');
    }

    if (g.game_type?.length) lines.push(`게임 타입: ${g.game_type.join(', ')}`);
    if (g.mechanism?.length) lines.push(`메커니즘: ${g.mechanism.join(', ')}`);
    if (g.designer?.length) lines.push(`디자이너: ${g.designer.join(', ')}`);
    if (g.publisher?.length) lines.push(`퍼블리셔: ${g.publisher.join(', ')}`);
    if (g.release_year) lines.push(`발매년도: ${g.release_year}년`);

    const playerParts: string[] = [];
    if (g.min_player && g.max_player) playerParts.push(`${g.min_player}~${g.max_player}명`);
    if (g.best_player?.length) playerParts.push(`베스트 ${g.best_player.join(', ')}명`);
    if (playerParts.length) lines.push(`플레이 인원: ${playerParts.join(' / ')}`);

    if (g.min_play_time_min && g.max_play_time_min) {
      lines.push(`플레이 타임: ${g.min_play_time_min}~${g.max_play_time_min}분`);
    }
    const weightNum = toNum(g.weight);
    if (weightNum !== null) lines.push(`난이도(웨이트): ${weightNum.toFixed(2)} / 5.00`);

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
      if (c.purchase_price !== null) cParts.push(`구매가 ${Number(c.purchase_price).toLocaleString()}원`);
      if (c.release_price !== null) cParts.push(`정가/특가 ${Number(c.release_price).toLocaleString()}원`);
      if (c.is_sleeved !== null) cParts.push(c.is_sleeved ? '슬리브 착용' : '슬리브 미착용');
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
      lines.push(`총 플레이 기록: ${totalPlays}회 (주요 그룹: ${groups.join(', ')})`);

      for (const l of logs.slice(0, 10)) {
        const dateStr = fmtDate(l.play_date) || '날짜 미상';
        const grpStr = PLAY_GROUP_KO[l.play_group] || l.play_group;
        lines.push(`- ${dateStr} / ${grpStr} ${l.party_size}명 / ${l.play_count}회 (${l.play_time_min}분)`);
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
      ? Number((allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(2))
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

// =========================================================
// 2. 식당 계열 조회 및 자연어 직렬화
// =========================================================
async function fetchPendingRestaurants(limit: number): Promise<VectorDoc[]> {
  const { rows: restaurants } = await pgPool.query(
    `
    SELECT
      id, title, food_type, ingredient_type, place_type, address,
      open_time, last_order_time, day_off, signature_menu, place_url
    FROM restaurant
    WHERE vector_sync_status = 'PENDING'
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
    const placePrefix = r.place_type ? ` (${r.place_type})` : '';
    const lines: string[] = [`[식당] ${r.title}${placePrefix}`];

    const ingStr = r.ingredient_type?.length ? ` / 주재료: ${r.ingredient_type.join(', ')}` : '';
    lines.push(`분류: ${r.food_type}${ingStr}`);
    if (r.address) lines.push(`주소: ${r.address}`);

    const openS = fmtTime(r.open_time);
    const lastS = fmtTime(r.last_order_time);
    if (openS || lastS) lines.push(`영업시간: 오픈 ${openS || '미상'} ~ 라스트오더 ${lastS || '미상'}`);
    if (r.day_off?.length) lines.push(`정기 휴무일: ${r.day_off.join(', ')}요일`);
    if (r.signature_menu?.length) lines.push(`대표 메뉴: ${r.signature_menu.join(', ')}`);

    const ratings = logs.map((l) => toNum(l.rating)).filter((v): v is number => v !== null);
    const prices = logs.map((l) => toNum(l.price)).filter((v): v is number => v !== null);
    const peopleTypes = Array.from(
      new Set(logs.map((l) => l.visit_people_type).filter(Boolean))
    ).sort();

    const avgRating = ratings.length
      ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2))
      : null;
    const avgPrice = prices.length
      ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
      : null;

    if (logs.length > 0) {
      const summaryParts = [`총 ${logs.length}회 방문`];
      if (avgRating !== null) summaryParts.push(`평균 평점 ${avgRating}점`);
      if (avgPrice !== null) summaryParts.push(`평균 지출 ${avgPrice.toLocaleString()}원`);
      if (peopleTypes.length) summaryParts.push(`동행: ${peopleTypes.join(', ')}`);
      lines.push(`방문 요약: ${summaryParts.join(', ')}`);

      for (const l of logs.slice(0, 10)) {
        const menuStr = l.ordered_menu?.length ? l.ordered_menu.join(', ') : '메뉴 미기록';
        const priceStr = l.price !== null ? `${Number(l.price).toLocaleString()}원` : '금액 미기록';
        const whoStr = l.visit_people_type || '동행 미기록';
        const rateStr = l.rating !== null ? `${l.rating}점` : '평점 없음';
        lines.push(`- ${fmtDate(l.visit_date)} (${whoStr}) | 주문: ${menuStr} | ${priceStr} | ${rateStr}`);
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
        visit_count: logs.length,
        visit_people_types: peopleTypes,
        avg_rating: avgRating,
        avg_price: avgPrice,
      },
    };
  });
}

// =========================================================
// 3. 음악 조회 및 자연어 직렬화
// =========================================================
async function fetchPendingMusic(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      m.id, m.genre, m.mood, m.title, m.artist, m.release_year,
      m.play_time_sec, m.source_type, m.karaoke, m.karaoke_rate,
      m.personal_comment, COALESCE(a.title, g.title) AS source_title
    FROM music m
    LEFT JOIN anime a ON m.source_type = 'ANIME' AND m.source_id = a.id
    LEFT JOIN game g  ON m.source_type = 'GAME'  AND m.source_id = g.id
    WHERE m.vector_sync_status = 'PENDING'
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const artistStr = r.artist?.length ? r.artist.join(', ') : '아티스트 미상';
    const lines: string[] = [`[음악] ${r.title} - ${artistStr}`, `장르: ${r.genre}`];
    if (r.mood?.length) lines.push(`분위기: ${r.mood.join(', ')}`);
    if (r.release_year) lines.push(`발매년도: ${r.release_year}년`);
    if (r.play_time_sec !== null) {
      const mins = Math.floor(r.play_time_sec / 60);
      const secs = r.play_time_sec % 60;
      lines.push(`재생 시간: ${mins}분 ${secs}초`);
    }
    if (r.source_type) {
      const srcLabel = SOURCE_TYPE_KO[r.source_type] || r.source_type;
      const srcTitle = r.source_title ? ` (${r.source_title})` : '';
      lines.push(`출처: ${srcLabel}${srcTitle}`);
    }
    if (r.karaoke || r.karaoke_rate !== null) {
      const kParts: string[] = [];
      if (r.karaoke) kParts.push(`TJ번호 ${r.karaoke}`);
      if (r.karaoke_rate !== null) kParts.push(`가창 수준 ${r.karaoke_rate}`);
      lines.push(`노래방 정보: ${kParts.join(', ')}`);
    }
    if (r.personal_comment) lines.push(`개인 코멘트: ${r.personal_comment}`);

    return {
      source_table: 'music',
      source_id: String(r.id),
      title: r.title,
      content: lines.join('\n'),
      metadata: {
        domain: 'music',
        title: r.title,
        genre: r.genre,
        mood: r.mood || [],
        release_year: r.release_year,
        source_type: r.source_type,
        karaoke: r.karaoke,
        karaoke_rate: r.karaoke_rate,
      },
    };
  });
}

// =========================================================
// 4. 애니메이션 조회 및 자연어 직렬화
// =========================================================
async function fetchPendingAnime(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      a.id, a.genre, a.title, a.director, a.company, a.view_date,
      a.release_year, a.release_quarter, a.volume, a.source_type,
      a.watch_state, a.rating, a.personal_comment, g.title AS source_game_title
    FROM anime a
    LEFT JOIN game g ON a.source_type = 'GAME' AND a.source_id = g.id
    WHERE a.vector_sync_status = 'PENDING'
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [`[애니메이션] ${r.title}`];
    if (r.genre?.length) lines.push(`장르: ${r.genre.join(', ')}`);
    if (r.director?.length) lines.push(`감독: ${r.director.join(', ')}`);
    if (r.company?.length) lines.push(`제작사: ${r.company.join(', ')}`);

    const airParts: string[] = [];
    if (r.release_year) airParts.push(`${r.release_year}년`);
    if (r.release_quarter) airParts.push(`${r.release_quarter}분기`);
    if (r.volume) airParts.push(`총 ${r.volume}화`);
    if (airParts.length) lines.push(`방영 정보: ${airParts.join(' ')}`);

    if (r.source_type) {
      const srcLabel = SOURCE_TYPE_KO[r.source_type] || r.source_type;
      const srcTitle = r.source_game_title ? ` (${r.source_game_title})` : '';
      lines.push(`원작: ${srcLabel}${srcTitle}`);
    }

    const stateLabel = WATCH_STATE_KO[r.watch_state] || r.watch_state;
    const statusParts = [`시청 상태: ${stateLabel}(${r.watch_state})`];
    if (r.view_date) statusParts.push(`완주일 ${fmtDate(r.view_date)}`);
    if (r.rating !== null) statusParts.push(`개인 평점 ${r.rating}점`);
    lines.push(statusParts.join(', '));

    if (r.personal_comment) lines.push(`개인 코멘트: ${r.personal_comment}`);

    return {
      source_table: 'anime',
      source_id: String(r.id),
      title: r.title,
      content: lines.join('\n'),
      metadata: {
        domain: 'anime',
        title: r.title,
        genre: r.genre || [],
        release_year: r.release_year,
        release_quarter: r.release_quarter,
        source_type: r.source_type,
        watch_state: r.watch_state,
        rating: r.rating,
      },
    };
  });
}

// =========================================================
// 5. PC/콘솔 게임 조회 및 자연어 직렬화
// =========================================================
async function fetchPendingGames(limit: number): Promise<VectorDoc[]> {
  const { rows } = await pgPool.query(
    `
    SELECT
      id, genre, tag, title, company, platform, store,
      release_date, end_date, play_time_hour, rating,
      play_state, size_mb, personal_comment
    FROM game
    WHERE vector_sync_status = 'PENDING'
    LIMIT $1;
    `,
    [limit]
  );

  return rows.map((r) => {
    const lines: string[] = [`[게임] ${r.title}`];
    if (r.genre?.length) lines.push(`장르: ${r.genre.join(', ')}`);
    if (r.tag?.length) lines.push(`태그: ${r.tag.join(', ')}`);
    if (r.company?.length) lines.push(`제작/유통사: ${r.company.join(', ')}`);

    const envParts: string[] = [];
    if (r.platform) envParts.push(`플랫폼 ${r.platform}`);
    if (r.store) envParts.push(`스토어 ${r.store}`);
    if (r.release_date) envParts.push(`발매일 ${fmtDate(r.release_date)}`);
    if (envParts.length) lines.push(`기본 정보: ${envParts.join(', ')}`);

    const playParts: string[] = [];
    if (r.play_state) {
      const stateLabel = GAME_STATE_KO[r.play_state] || r.play_state;
      playParts.push(`상태: ${stateLabel}(${r.play_state})`);
    }
    if (r.play_time_hour !== null) playParts.push(`플레이 타임 ${r.play_time_hour}시간`);
    if (r.end_date) playParts.push(`엔딩/최근 플레이 ${fmtDate(r.end_date)}`);
    if (r.rating !== null) playParts.push(`개인 평점 ${r.rating}점`);
    if (playParts.length) lines.push(playParts.join(', '));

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

// GET: 현재 PENDING 건수 조회
export async function GET() {
  try {
    const pendingByTable = await getPendingCounts();
    const totalPending = Object.values(pendingByTable).reduce((a, b) => a + b, 0);
    return NextResponse.json({ pendingByTable, totalPending });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'PENDING 건수 조회 실패' },
      { status: 500 }
    );
  }
}

// POST: 1회 호출당 최대 1배치(20건) 증분 동기화 처리
export async function POST() {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const pipelines: Array<{
      key: DomainKey;
      label: string;
      fetcher: (limit: number) => Promise<VectorDoc[]>;
    }> = [
      { key: 'boardgame', label: '보드게임', fetcher: fetchPendingBoardgames },
      { key: 'restaurant', label: '식당', fetcher: fetchPendingRestaurants },
      { key: 'music', label: '음악', fetcher: fetchPendingMusic },
      { key: 'anime', label: '애니메이션', fetcher: fetchPendingAnime },
      { key: 'game', label: '게임', fetcher: fetchPendingGames },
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
    // POST 내부 embedContent의 catch 블록 교체
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
        const isDailyOrZero =
          /PerDay|Daily|limit:\s*0/i.test(errMsg);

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
        await client.query(SYNC_UPDATE_QUERIES[doc.source_table], [doc.source_id]);
      }
      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK');
      throw dbErr;
    } finally {
      client.release();
    }

    const pendingByTable = await getPendingCounts();
    const totalPending = Object.values(pendingByTable).reduce((a, b) => a + b, 0);

    return NextResponse.json({
      done: totalPending === 0,
      domainLabel: targetLabel,
      syncedCount: batchDocs.length,
      titlesPreview: batchDocs.slice(0, 3).map((d) => d.title),
      pendingByTable,
      totalPending,
    });
  } catch (err: unknown) {
    console.error('Vector Sync API Error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : '벡터 동기화 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}