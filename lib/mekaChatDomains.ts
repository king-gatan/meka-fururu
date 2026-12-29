export const MEKA_VECTOR_DOMAINS = [
  // GATAN 6종
  'boardgame',
  'boardgame_campaigns',
  'restaurant',
  'music',
  'anime',
  'game',
  // MEKA 기존 준비 5종
  'meals',
  'fashion_items',
  'body_metrics',
  'symptom_logs',
  'recipe',
  // MEKA 확장 텍스트 9종
  'study_notes',
  'reviews',
  'books',
  'movies',
  'project_troubleshooting_logs',
  'life_bugs',
  'trips',
  'memos',
  'diaries',
] as const;

export type MekaVectorDomain = (typeof MEKA_VECTOR_DOMAINS)[number];

export const MEKA_VECTOR_DOMAIN_SET = new Set<string>(MEKA_VECTOR_DOMAINS);

export type MekaDomainGroupKey =
  | 'ledger'
  | 'planner_goals'
  | 'dev_workspace'
  | 'food_dining'
  | 'health_fitness'
  | 'culture_review'
  | 'music'
  | 'boardgame'
  | 'fashion'
  | 'travel'
  | 'diary';

export type MekaDomainGroupDef = {
  key: MekaDomainGroupKey;
  label: string;
  shortDesc: string;
  keywords: string[];
  vectorDomains: MekaVectorDomain[];
  relations: string[];
  schemaPrompt: string;
};

export const MEKA_DOMAIN_GROUPS: Record<
  MekaDomainGroupKey,
  MekaDomainGroupDef
> = {
  ledger: {
    key: 'ledger',
    label: '가계부·자산',
    shortDesc: '수입·지출·예산·계좌 잔액·자산 스냅샷·고정비 규칙',
    keywords: [
      '가계부',
      '지출',
      '수입',
      '소비',
      '돈',
      '예산',
      '계좌',
      '카드',
      '잔액',
      '순자산',
      '저축',
      '고정비',
      '변동비',
      '식비',
      '할부',
      '환불',
      '이체',
      '결제',
      '월급',
      '전월',
      '카테고리',
      '금액',
      '얼마',
      '비용',
      '쓴',
      '지갑',
      'ledger',
    ],
    vectorDomains: [],
    relations: [
      'ledger_accounts',
      'ledger_categories',
      'ledger_transactions',
      'ledger_budgets',
      'ledger_asset_snapshots',
      'ledger_recurring_rules',
      'v_ledger_account_balances',
      'v_ledger_monthly_summary',
    ],
    schemaPrompt: `[도메인: 가계부·자산 (ledger)]
- ledger_accounts(id, name, account_group['ASSET','DEBT'], account_type['CASH','CHECKING','SAVINGS','CHECK_CARD','CREDIT_CARD','INVESTMENT','PAY_MONEY','LOAN','REAL_ESTATE','ETC'], institution, currency, billing_day, linked_account_id, is_included_in_net_worth, is_active, sort_order, memo)
- ledger_categories(id, parent_id, tx_type['EXPENSE','INCOME'], name, category_nature['FIXED','VARIABLE','IRREGULAR'], sort_order, is_active, memo)
- ledger_transactions(id, tx_date, settled_date, tx_type['EXPENSE','INCOME','TRANSFER','REFUND','ADJUSTMENT'], amount BIGINT, currency, original_amount, exchange_rate, account_id, to_account_id, category_id, merchant, title, installment_months, installment_seq, parent_tx_id, group_id, is_tax_deductible, tags TEXT[], source_table, source_id, extra_meta JSONB, memo)
  * 순지출 집계: EXPENSE 합계 - REFUND 합계. TRANSFER는 계좌 간 이동이므로 수입/지출 합계에서 제외하세요.
- ledger_budgets(id, year_month CHAR(7), category_id, budget_amount BIGINT, memo)
- ledger_asset_snapshots(id, snapshot_date, account_id, valuation_amount BIGINT, principal_amount BIGINT, memo)
- ledger_recurring_rules(id, title, tx_type['EXPENSE','INCOME','TRANSFER'], amount, account_id, to_account_id, category_id, merchant, cycle_type['MONTHLY','YEARLY','WEEKLY'], billing_day, billing_month, start_date, end_date, is_active, memo)
- v_ledger_account_balances(id, name, account_group, account_type, institution, currency, is_active, is_included_in_net_worth, current_balance)
- v_ledger_monthly_summary(year_month, total_income, gross_expense, total_refund, net_expense, net_savings, savings_rate_pct)`,
  },

  planner_goals: {
    key: 'planner_goals',
    label: '플래너·만다라트·메모·생활버그',
    shortDesc: '일간/주간/월간 일정·루틴·만다라트 목표·메모·생활 불편(버그 리스트)',
    keywords: [
      '플래너',
      '일정',
      '할일',
      '할 일',
      '스케줄',
      '투두',
      '루틴',
      '오늘',
      '내일',
      '이번 주',
      '이번주',
      '주간',
      '월간',
      '만다라트',
      '목표',
      '달성률',
      '메모',
      '포스트잇',
      '버그 리스트',
      '생활 버그',
      '불편',
      '짜증',
      'planner',
      'mandalart',
      'memo',
      'life_bugs',
    ],
    vectorDomains: ['memos', 'life_bugs'],
    relations: [
      'planner',
      'planner_routines',
      'v_active_planner',
      'mandalart_boards',
      'mandalart_mains',
      'mandalart_subs',
      'v_mandalart_grid',
      'v_mandalart_main_progress',
      'memos',
      'v_active_memos',
      'life_bugs',
      'v_active_life_bugs',
    ],
    schemaPrompt: `[도메인: 플래너·만다라트·메모·생활버그 (planner_goals)]
- v_active_planner(id, parent_id, routine_id, content, memo, plan_scope['MONTH','WEEK','DAY'], plan_date, plan_time, priority_type['NOW','PLAN','QUICK','LATER','ROUTINE','PLAY','EVENT'], priority_rank, priority_label, priority_type_order, is_completed, completed_at, tags TEXT[], created_at, updated_at)
  * planner 직접 조회 시 WHERE deleted_at IS NULL 필수. WEEK는 월요일, MONTH는 매월 1일 기준 plan_date 저장.
- planner_routines(id, content, memo, plan_time, priority_rank, tags TEXT[], cycle_type['DAILY','WEEKLY','INTERVAL','MONTHLY'], days_of_week SMALLINT[], interval_days, day_of_month, start_date, end_date, is_active)
- mandalart_boards(id, target_year, theme, core_goal, description, review_comment, is_archived, deleted_at)
- mandalart_mains(id, board_id, slot_no, title, color, memo, review_comment, deleted_at)
- mandalart_subs(id, main_id, slot_no, title, start_date, end_date, action_memo, review_comment, status['미시작','진행중','완료','보류','중지'], progress_pct, completed_at, deleted_at)
- v_mandalart_grid(board_id, target_year, theme, core_goal, is_archived, main_id, main_slot, main_title, main_color, sub_id, sub_slot, sub_title, action_memo, review_comment, status, progress_pct, completed_at)
- v_mandalart_main_progress(board_id, target_year, theme, core_goal, main_id, main_slot, main_title, filled_sub_count, completed_sub_count, avg_progress_pct, full_grid_progress_pct)
- v_active_memos(id, content, tags TEXT[], color['YELLOW','ORANGE','LIGHT_GREEN','LIGHT_BLUE','PINK'], is_pinned, created_at, updated_at)
- v_active_life_bugs(id, logged_date, last_occurred_date, category, tags TEXT[], title, detail, annoyance_level, occurrence_count, impact_score, controllability['미분류','통제가능','부분가능','통제불가'], solution_idea, status['미해결','해결중','해결완료','수용·패스','자연해소'], is_open, resolution_note, resolved_at)`,
  },

  dev_workspace: {
    key: 'dev_workspace',
    label: '프로젝트·프로그램·스터디',
    shortDesc: '프로젝트 칸반/트러블슈팅/로그·프로그램 코드/실행로그·스터디 노트',
    keywords: [
      '프로젝트',
      '칸반',
      '태스크',
      '작업',
      '트러블슈팅',
      '에러',
      '오류',
      '유지보수',
      '프로그램',
      '코드',
      '소스',
      '스크립트',
      '실행 로그',
      '배포',
      '스터디',
      '공부',
      '학습',
      '복습',
      '노트',
      '개발',
      'project',
      'program',
      'study',
    ],
    vectorDomains: ['study_notes', 'project_troubleshooting_logs'],
    relations: [
      'projects',
      'project_tasks',
      'project_logs',
      'project_troubleshooting_logs',
      'v_project_summary',
      'programs',
      'program_codes',
      'program_run_logs',
      'v_program_summary',
      'study_notes',
      'v_active_study_notes',
      'v_study_type_suggestions',
    ],
    schemaPrompt: `[도메인: 프로젝트·프로그램·스터디 (dev_workspace)]
- v_project_summary(id, name, summary, project_type['개발','데이터·AI','자동화','콘텐츠','학습','기타'], status['미시작','진행중','완료','유지보수','보류','폐기'], is_pinned, start_date, target_end_date, end_date, manual_progress_pct, task_progress_pct, effective_progress_pct, total_task_count, todo_count, in_progress_count, in_review_count, done_count, total_issue_count, open_issue_count, total_log_count, last_maintenance_date, tech_stack TEXT[], links JSONB, tags TEXT[])
- projects(id, name, summary, project_type, status, start_date, target_end_date, end_date, progress_pct, overview, goals, expected_effects, retrospective, maintenance_guide, tech_stack TEXT[], links JSONB, is_pinned, tags TEXT[], deleted_at)
- project_tasks(id, project_id, planner_id, title, description, board_status['TO_DO','IN_PROGRESS','IN_REVIEW','DONE'], task_type['기획·설계','기능','버그','리팩토링','유지보수','문서','기타'], priority['낮음','보통','높음','긴급'], sort_order, due_date, started_at, completed_at, tags TEXT[], deleted_at)
- project_troubleshooting_logs(id, project_id, task_id, occurred_date, title, severity['낮음','보통','높음','치명적'], status['미해결','해결중','해결완료','우회적용'], symptom, root_cause, solution, prevention, reference_urls TEXT[], tags TEXT[], resolved_at, deleted_at)
- project_logs(id, project_id, log_date, log_type['회고','유지보수','릴리즈','의사결정','마일스톤','기타'], version, title, content, tags TEXT[], deleted_at)
- v_program_summary(id, project_id, linked_project_name, name, summary, program_type, status['개발예정','개발중','운영중','일시중지','보관','폐기'], primary_language, tech_stack TEXT[], execution_type, schedule_expr, host_environment, runtime_env, local_path, entry_point, repo_url, env_var_keys TEXT[], is_favorite, latest_file_count, total_line_count, total_run_count, success_run_count, last_run_at, last_run_status, tags TEXT[])
- programs(id, project_id, name, summary, program_type, status, primary_language, tech_stack TEXT[], execution_type, schedule_expr, host_environment, runtime_env, local_path, entry_point, repo_url, env_var_keys TEXT[], description, usage_guide, is_favorite, tags TEXT[], deleted_at)
- program_codes(id, program_id, file_name, language, version, is_entry_file, is_latest, source_code, code_hash, line_count, changelog, deleted_at)
  * file_name은 상대 경로(예: core/main_window.py) 저장. 조회 시 WHERE deleted_at IS NULL AND is_latest = TRUE 활용.
- program_run_logs(id, program_id, code_version, run_status['성공','부분성공','실패','중단'], trigger_source['수동','스케줄러','웹훅','기타'], started_at, finished_at, duration_sec, processed_count, summary, deleted_at)
- v_active_study_notes(id, parent_note_id, parent_title, study_date, study_type, title, summary, content, key_takeaways TEXT[], mastery_status['학습예정','학습중','복습필요','이해완료','정리완료'], understanding_level, review_count, last_reviewed_at, next_review_date, is_review_due, source_type, source_title, reference_urls TEXT[], tags TEXT[], is_pinned)
- v_study_type_suggestions(study_type, usage_count, last_used_date)`,
  },

  food_dining: {
    key: 'food_dining',
    label: '식단·레시피·식당',
    shortDesc: '일별 식단 기록·요리 레시피/조리 이력·청주 식당/방문 기록',
    keywords: [
      '식단',
      '밥',
      '아침',
      '점심',
      '저녁',
      '야식',
      '간식',
      '먹었',
      '먹을',
      '메뉴',
      '집밥',
      '외식',
      '배달',
      '레시피',
      '요리',
      '재료',
      '조리',
      '식당',
      '맛집',
      '가게',
      '카페',
      '충북대',
      '성안길',
      '지웰시티',
      '하복대',
      '청주',
      'meal',
      'recipe',
      'restaurant',
    ],
    vectorDomains: ['meals', 'recipe', 'restaurant'],
    relations: [
      'meals',
      'v_active_meals',
      'v_daily_meals',
      'v_meal_menu_suggestions',
      'recipe',
      'cooking_history',
      'v_recipe_summary',
      'v_recipe_rag_documents',
      'restaurant',
      'restaurant_log',
    ],
    schemaPrompt: `[도메인: 식단·레시피·식당 (food_dining)]
- v_active_meals(id, meal_date, meal_time, meal_type['아침','아점','점심','점저','저녁','간식','야식','기타'], source_type['집밥','외식','배달·포장','편의점·완제품','구내식당','카페','기타'], menu_items TEXT[], menu_summary, restaurant_id, restaurant_name, recipe_id, recipe_name, rating, memo, tags TEXT[])
- v_daily_meals(meal_date, meal_count, breakfast, brunch, lunch, lunch_dinner, dinner, snack_etc)
- v_meal_menu_suggestions(menu_item, eat_count, last_eaten_date)
- recipe(id, name, genre['한식','중식','일식','양식','아시안','퓨전','분식','디저트','음료','칵테일','기타'], dish_type['고기','해산물','국물','밥','면','빵','반찬','샐러드','간식','소스','기타'], cook_time_min, servings, difficulty, rating, comment, ingredients JSONB, ingredient_names TEXT[], steps JSONB, memos TEXT[], tags TEXT[], source_url, is_favorite, deleted_at)
- cooking_history(id, recipe_id, cooked_date, rating, comment, modifications, actual_servings, actual_cook_time_min, deleted_at)
- v_recipe_summary(id, name, genre, dish_type, cook_time_min, servings, difficulty, recipe_rating, ingredient_names TEXT[], tags TEXT[], is_favorite, cook_count, avg_my_rating, last_cooked_date)
- restaurant(id, food_type['한식','중식','일식','양식','주점','동남아','분식','카페','기타'], ingredient_type TEXT[], place_type['충북대','성안길','지웰시티','하복대','청주','기타'], title, address, open_time, last_order_time, day_off TEXT[], signature_menu TEXT[], place_url, is_banned BOOLEAN)
  * 식당 추천/일반 조회 시 사용자가 차단 식당을 명시하지 않는 한 반드시 WHERE is_banned = FALSE 적용.
- restaurant_log(id, restaurant_id, visit_date, ordered_menu TEXT[], price, visit_people_type['가족','친구','솔로'], rating, personal_comment)`,
  },

  health_fitness: {
    key: 'health_fitness',
    label: '건강·체중·의료·운동',
    shortDesc: '체중/인바디 추이·증상 일지·병원 의료기록·헬스/운동 세션 및 종목',
    keywords: [
      '건강',
      '체중',
      '몸무게',
      '인바디',
      '근육량',
      '체지방',
      '다이어트',
      '증상',
      '아파',
      '통증',
      '두통',
      '감기',
      '병원',
      '진료',
      '의원',
      '처방',
      '약',
      '실손',
      '보험',
      '검진',
      '의료',
      '운동',
      '헬스',
      '웨이트',
      '유산소',
      '덤벨',
      '세트',
      '중량',
      '러닝',
      '조깅',
      'workout',
      'medical',
      'symptom',
      'weight',
    ],
    vectorDomains: ['body_metrics', 'symptom_logs'],
    relations: [
      'body_metrics',
      'v_weight_trend',
      'symptom_logs',
      'v_active_symptom_logs',
      'v_symptom_frequency_monthly',
      'v_symptom_name_suggestions',
      'v_health_tracking_daily',
      'medical_records',
      'v_active_medical_records',
      'exercises',
      'workout_sessions',
      'workout_logs',
      'v_workout_log_details',
    ],
    schemaPrompt: `[도메인: 건강·체중·의료·운동 (health_fitness)]
- body_metrics(id, measured_date, measured_time, measure_type['체중계','인바디','건강검진','기타'], measure_condition['기상직후','공복','식후','운동전','운동후','취침전','기타'], weight_kg, skeletal_muscle_kg, body_fat_kg, body_fat_pct, inbody_score, memo, deleted_at)
- v_weight_trend(measured_date, avg_weight_kg, morning_weight_kg, fasted_weight_kg, measure_count, diff_from_prev_kg, ma_7d_kg, ma_30d_kg, diff_from_ma_30d_kg)
- v_active_symptom_logs(id, symptom_date, symptom_time, body_part['머리·신경','눈','귀·코·목','가슴·호흡기','복부·소화기','허리·등','근골격·관절','피부','비뇨·생식기','전신','수면·컨디션','기타'], symptom_name, severity, status['진행중','호전','종료'], ended_date, duration_days, duration_min, triggers TEXT[], description, action_taken, medical_record_id, linked_visit_date, linked_hospital_name, linked_diagnosis, tags TEXT[])
- v_symptom_frequency_monthly(month_start, body_part, symptom_name, occurrence_count, avg_severity, max_severity, first_date_in_month, last_date_in_month)
- v_health_tracking_daily(record_date, avg_weight_kg, morning_weight_kg, fasted_weight_kg, ma_7d_kg, ma_30d_kg, diff_from_ma_30d_kg, symptom_count, max_severity, symptom_summary)
- v_active_medical_records(id, parent_record_id, visit_date, discharge_date, stay_days, department, visit_type, hospital_name, doctor_name, visit_reason, diagnosis, treatment_notes, prescriptions JSONB, next_visit_at, insurance_claim_status['해당없음','미청구','청구완료','지급완료'], attachments TEXT[], tags TEXT[], linked_total_cost)
- exercises(id, name, exercise_type['웨이트','유산소','스트레칭·코어','스포츠','레포츠','기타'], body_part_major['등','가슴','어깨','하체','팔','코어','전신','심폐','기타'], body_part_minor TEXT[], equipment, tracking_type['중량·횟수','맨몸·횟수','세트·시간','시간','거리·시간'], memo, reference_url, tags TEXT[], is_active, deleted_at)
- workout_sessions(id, workout_date, started_at, ended_at, total_duration_min, location_type['헬스장','집','체육센터','야외','수영장','기타'], location_name, condition_rating, memo, tags TEXT[], deleted_at)
- v_workout_log_details(session_id, workout_date, location_type, location_name, condition_rating, log_id, sort_order, exercise_id, exercise_name, exercise_type, body_part_major, body_part_minor TEXT[], equipment, tracking_type, set_count, duration_per_set_min, total_duration_min, distance_km, set_details JSONB, total_reps, max_weight_kg, rpe, log_memo)
  * 참고: 운동 기록 답변 시 총 볼륨(total_volume_kg)은 언급하지 말고 세트 수, 횟수, 최고 중량, 이동 거리, 시간 위주로 정리하세요.`,
  },

  culture_review: {
    key: 'culture_review',
    label: '독서·영화·애니·게임·리뷰',
    shortDesc: '도서/독서·영화·애니메이션·PC/콘솔 게임·장문 리뷰',
    keywords: [
      '책',
      '독서',
      '도서',
      '소설',
      '만화',
      '완독',
      '작가',
      '영화',
      '극장',
      '관람',
      '감독',
      '배우',
      '리뷰',
      '후기',
      '감상',
      '장단점',
      '애니',
      '애니메이션',
      '분기',
      '게임',
      '스팀',
      '플스',
      '스위치',
      '클리어',
      'book',
      'movie',
      'review',
      'anime',
      'game',
    ],
    vectorDomains: ['books', 'movies', 'reviews', 'anime', 'game'],
    relations: [
      'books',
      'v_active_books',
      'movies',
      'v_active_movies',
      'reviews',
      'review_categories',
      'v_active_reviews',
      'anime',
      'v_anime_rag_documents',
      'game',
    ],
    schemaPrompt: `[도메인: 독서·영화·애니·게임·리뷰 (culture_review)]
- v_active_books(id, title, subtitle, authors TEXT[], translator, publisher, isbn, genre, kdc_code, published_date, is_series, total_volumes, current_volume, series_progress_pct, is_series_completed, total_pages, status['NOT_YET','READING','CLEAR','SKIP','DROP'], started_date, finished_date, reading_days, read_count, rating, is_favorite, comment, highlights TEXT[], is_owned, format, acquisition_source, tags TEXT[])
- v_active_movies(id, title, original_title, series_name, genres TEXT[], countries TEXT[], directors TEXT[], cast_members TEXT[], release_date, release_year, runtime_min, runtime_display, age_rating, status['NOT_YET','SEEN','SKIP','DROP'], watched_date, watched_year, watch_count, viewing_channel, rating, is_favorite, comment, quotes TEXT[], is_owned, tags TEXT[])
- v_active_reviews(id, category_id, category_name, title, subject_name, written_date, status['작성예정','작성중','작성완료'], rating, summary, pros TEXT[], cons TEXT[], toc TEXT[], sections JSONB, section_count, body_char_count, has_spoiler, tags TEXT[], source_table, source_id)
- review_categories(id, name, default_toc TEXT[], sort_order, is_active, deleted_at)
- anime(id, genre TEXT[], title, director TEXT[], company TEXT[], view_date, release_year, release_quarter, volume, source_id, source_type['COMICS','L_NOVEL','W_NOVEL','GAME','NOVEL','MOVIE','DRAMA','ORIGINAL'], watch_state['SEEN','DROP','WATCHING','PAUSE','NOT_YET'], rating, url, personal_comment, deleted_at)
  * anime 조회 시 반드시 WHERE deleted_at IS NULL 적용.
- game(id, genre TEXT[], tag TEXT[], title, company TEXT[], code, platform['PC','MOBILE','PS4','DS','3DS','NS','NS2'], store['STEAM','REPACK','PC_XBOX','PS_STORE','N_ESHOP','GOOGLE_PLAY','PHYSICAL'], release_date, end_date, play_time_hour, rating, play_state['CLEAR','SKIP','READY','PAUSE','DROP','PLAYING'], url, size_mb, personal_comment)`,
  },

  music: {
    key: 'music',
    label: '음악·플레이리스트·노래방',
    shortDesc: '음원 라이브러리·재생 횟수·플레이리스트·TJ/금영 노래방 애창곡',
    keywords: [
      '음악',
      '노래',
      '곡',
      '가수',
      '아티스트',
      '앨범',
      '플레이리스트',
      '플리',
      '노래방',
      '애창곡',
      '코노',
      'tj',
      '금영',
      '재생',
      '제이팝',
      'jpop',
      'kpop',
      'ost',
      'music',
      'karaoke',
      'playlist',
    ],
    vectorDomains: ['music'],
    relations: [
      'music',
      'v_active_music',
      'v_karaoke_favorites',
      'v_music_rag_documents',
      'music_playlist',
      'music_playlist_item',
      'karaoke_match_queue',
      'tj_seen_song',
    ],
    schemaPrompt: `[도메인: 음악·플레이리스트·노래방 (music)]
- music(id, genre['JPOP','KPOP','POP','BGM','COVER','ETC'], mood TEXT[], tags TEXT[], title, artist TEXT[], album, release_year, play_time_sec, audio_format, url, source_id, source_type['ANIME','MOVIE','GAME','ORIGINAL'], rating, karaoke_favorite BOOLEAN, karaoke, karaoke_ky, karaoke_rate, personal_comment, play_count INTEGER, last_played_at TIMESTAMPTZ, deleted_at)
  * 직접 조회 시 WHERE deleted_at IS NULL 필수. 재생 횟수(play_count)·최근 재생 시각(last_played_at)은 music 직접 조회.
- v_active_music(id, genre, mood TEXT[], tags TEXT[], title, artist TEXT[], album, release_year, play_time_sec, play_time_display, audio_format, url, source_type, source_id, rating, karaoke_favorite, karaoke, karaoke_ky, karaoke_rate, personal_comment)
- v_karaoke_favorites(id, title, artist TEXT[], genre, mood TEXT[], release_year, tj_number, ky_number, karaoke_rate, play_time_display, source_type, source_id, personal_comment)
- music_playlist(id, name, description, sort_order, deleted_at)
- music_playlist_item(id, playlist_id, music_id, position, added_at)
- karaoke_match_queue(id, music_id, tj_no, tj_title, tj_singer, tj_release_date, match_source, fuzzy_score, semantic_score, llm_confidence, llm_reason, status['PENDING','APPLIED','REJECTED'])`,
  },

  boardgame: {
    key: 'boardgame',
    label: '보드게임·캠페인·모임·슬리브',
    shortDesc: '보드게임 소장/플레이로그·캠페인 기록·모임 일정/정산·실시간 슬리브 재고',
    keywords: [
      '보드게임',
      '보겜',
      '책장',
      '소장',
      '확장',
      '웨이트',
      '메커니즘',
      '플레이로그',
      '플레이',
      '캠페인',
      '시나리오',
      '막간',
      '카르코사',
      '아컴',
      '슬리브',
      '악세서리',
      '재고',
      '모임',
      '정산',
      '라인업',
      '위시리스트',
      '참석',
      'boardgame',
      'sleeve',
      'gatan',
      'campaign',
    ],
    vectorDomains: ['boardgame', 'boardgame_campaigns'],
    relations: [
      'boardgame',
      'boardgame_collection',
      'boardgame_campaigns',
      'boardgame_campaign_logs',
      'v_boardgame_campaign_summary',
      'v_boardgame_campaign_timeline',
      'v_boardgame_campaign_state_totals',
      'v_boardgame_purchase_list',
      'v_boardgame_sale_list',
      'v_boardgame_with_playcount',
      'boardgame_playlog',
      'boardgame_playlog_ratings',
      'boardgame_accounts',
      'boardgame_accessories',
      'view_sleeve_shopping_cart',
      'sleeve_shopping_cart',
      'gatan_plan',
      'v_gatan_plan_summary',
      'gatan_plan_wishlist',
      'gatan_plan_expenses',
      'gatan_plan_rsvp',
    ],
    schemaPrompt: `[도메인: 보드게임·캠페인·모임·슬리브 (boardgame)]
- boardgame(id, game_type TEXT[], mechanism TEXT[], title, designer TEXT[], artist TEXT[], publisher TEXT[], release_year, min_player, max_player, best_player SMALLINT[], min_play_time_min, max_play_time_min, weight NUMERIC(3,2), base_game_id, is_expansion BOOLEAN, sleeve JSONB, rule_video_url)
- boardgame_collection(id, boardgame_id, bundle_id, collect_type['COLLECT','SALED','MUST_BUY','FOR_SALE','BUY_THINK','DONT_BUY','PRE-ORDER','PLAY_FIRST','SALE_THINK'], purchase_price, release_price, saled_price, purchase_date, saled_date, delivery_date, is_sleeved, sleeved_sizes JSONB, upgrades JSONB, catalog_tags TEXT[], rating, personal_comment)
- v_boardgame_purchase_list(title, best_player SMALLINT[], weight, collect_type, release_price)
- v_boardgame_sale_list(purchase_date, collect_type, title, purchase_price, release_price)
- v_boardgame_with_playcount(title, total_play_count)
- v_boardgame_campaign_summary(id, boardgame_id, game_title, campaign_name, run_number, status['준비중','진행중','승리','패배','완료','중단'], difficulty, players TEXT[], party_roster JSONB, initial_state JSONB, campaign_state JSONB, campaign_notes TEXT[], total_entries, scenario_count, interlude_count, retry_count, linked_playlog_count, total_play_time_min, first_play_date, last_play_date, last_scenario_code, last_scenario_name, last_attempt_no, last_resolution, summary, tags TEXT[])
- v_boardgame_campaign_timeline(campaign_id, boardgame_id, game_title, campaign_name, run_number, campaign_status, log_id, playlog_id, play_date, play_group, party_size, play_time_min, step_order, attempt_no, total_attempts_for_step, is_final_attempt, include_in_state_sum, entry_type, scenario_code, scenario_name, resolution, outcome, retry_reason, content, recorded_facts TEXT[], state_changes JSONB, memo)
- boardgame_playlog(id, play_date, boardgame_id, play_count, play_group['FRIEND','FAMILY','COUSIN','SOLO','BGA','STEAM'], party_size, play_time_min)
- boardgame_playlog_ratings(id, playlog_id, account_id, rating, personal_comment)
- boardgame_accounts(id, nickname)
- boardgame_accessories(id, acce_type['SLEEVE','DECK_BOX','COIN_CAPSULE'], size_mm, thick_mm, brand, series, current_stock, personal_comment)
- view_sleeve_shopping_cart(accessory_id, size_mm, total_req_count, current_stock, purchase_needed_qty, brand, series, thick_mm, target_games)
  * 슬리브 재고·구매 필요량은 반드시 view_sleeve_shopping_cart를 FROM 기준으로 조회하고, sleeve_shopping_cart는 is_excluded·memo만 LEFT JOIN하세요.
- sleeve_shopping_cart(id, sync_key, accessory_id, size_mm, memo, is_excluded)
- v_gatan_plan_summary(id, meeting_date, line_up JSONB, line_up_count, has_lineup BOOLEAN, is_held BOOLEAN, meeting_status['개최완료','개최예정','미확정'], line_up_titles TEXT[], attendee_count, attendees TEXT[], total_expense, is_receipt_updated)
  * 실제 열린 모임 조회 시 is_held = TRUE (meeting_status = '개최완료') 기준 사용.
- gatan_plan(id, meeting_date, line_up JSONB, is_receipt_updated)
- gatan_plan_wishlist(id, added_date, boardgame_id, account_id, wish_status['ACTIVE','PLAYED','CANCELED'])
- gatan_plan_expenses(id, plan_id, account_id, category['점심','카페','음료','저녁','술집','코노','감액'], price)
- gatan_plan_rsvp(id, plan_id, account_id, attend_status['O','X','PENDING'])`,
  },

  fashion: {
    key: 'fashion',
    label: '패션·옷장',
    shortDesc: '보유 의류/신발/액세서리·사이즈 실측·위시리스트·처분 관리',
    keywords: [
      '패션',
      '옷',
      '옷장',
      '의류',
      '아우터',
      '코트',
      '자켓',
      '상의',
      '티셔츠',
      '셔츠',
      '니트',
      '맨투맨',
      '후드',
      '하의',
      '바지',
      '청바지',
      '슬랙스',
      '신발',
      '운동화',
      '모자',
      '가방',
      '시계',
      '안경',
      '코디',
      '실측',
      '사이즈',
      '핏',
      '브랜드',
      'fashion',
      'wardrobe',
    ],
    vectorDomains: ['fashion_items'],
    relations: [
      'fashion_items',
      'v_wardrobe_items',
      'v_fashion_wishlist',
      'v_fashion_category_summary',
    ],
    schemaPrompt: `[도메인: 패션·옷장 (fashion)]
- fashion_items(id, status['관심','구입예정','보유중','처분고려','처분'], category['아우터','상의','하의','셋업','운동복','신발','모자','가방','시계','안경/선글라스','액세서리','양말','속옷','잠옷','기타'], sub_category, seasons TEXT[], name, brand, colors TEXT[], size_label, fit, measurements JSONB, materials TEXT[], price_krw, purchase_date, purchase_place, product_url, disposed_date, priority, rating, is_favorite, memo, tags TEXT[], deleted_at)
- v_wardrobe_items(id, status, category, sub_category, name, brand, colors TEXT[], size_label, fit, measurements JSONB, seasons TEXT[], materials TEXT[], price_krw, purchase_date, purchase_place, rating, is_favorite, memo, tags TEXT[])
- v_fashion_wishlist(id, status, priority, category, sub_category, name, brand, colors TEXT[], size_label, fit, measurements JSONB, seasons TEXT[], estimated_price_krw, purchase_place, product_url, is_favorite, memo, tags TEXT[])
- v_fashion_category_summary(category, owned_count, owned_total_krw, consider_disposal_count, consider_disposal_total_krw, planned_count, planned_budget_krw, interested_count, interested_total_krw, disposed_count)`,
  },

  travel: {
    key: 'travel',
    label: '여행 기록',
    shortDesc: '여행 일정·방문 장소/숙소/식당 스팟·여행 경비',
    keywords: [
      '여행',
      '해외',
      '국내',
      '숙소',
      '호텔',
      '항공',
      '경비',
      '관광',
      '스팟',
      '출국',
      '공항',
      '라오스',
      '일본',
      '제주',
      'trip',
      'travel',
    ],
    vectorDomains: ['trips'],
    relations: [
      'trips',
      'trip_spots',
      'trip_expenses',
      'v_trip_summary',
      'v_trip_daily_expenses',
    ],
    schemaPrompt: `[도메인: 여행 기록 (travel)]
- v_trip_summary(id, title, status['계획중','진행중','완료','취소'], start_date, end_date, nights, days, countries TEXT[], regions TEXT[], headcount, travel_group, companions TEXT[], purpose, transportation TEXT[], rating, place_count, dining_count, lodging_count, total_expense_krw, daily_avg_expense_krw, expense_count, comment, album_url, tags TEXT[])
- trip_spots(id, trip_id, spot_type['장소','식당','카페','숙소','쇼핑','기타'], visit_date, end_date, visit_order, name, region, rating, memo, map_url, tags TEXT[], deleted_at)
- trip_expenses(id, trip_id, spot_id, expense_date, category['항공·교통','숙박','식비','관광·체험','쇼핑','보험·통신','기타'], title, amount_krw BIGINT, currency, original_amount, payment_method, memo, deleted_at)
- v_trip_daily_expenses(trip_id, title, expense_date, is_pre_trip, item_count, daily_total_krw)`,
  },

  diary: {
    key: 'diary',
    label: '일기 (명시 요청 시)',
    shortDesc: '일기장·기분 점수·감정·날씨·하이라이트 (프라이버시 보호)',
    keywords: [
      '일기',
      '일기장',
      '다이어리',
      '감정 기록',
      '기분 점수',
      '기분 추이',
      'diary',
      'diaries',
    ],
    vectorDomains: ['diaries'],
    relations: ['diaries', 'v_active_diaries', 'v_diary_monthly_stats'],
    schemaPrompt: `[도메인: 일기 (diary — 사용자가 일기를 명시적으로 요청한 경우에만 조회)]
- v_active_diaries(id, diary_date, diary_year, diary_month, day_of_week, content_preview, content, mood_score, emotions TEXT[], weather, highlights TEXT[], tomorrow_note, tags TEXT[], exclude_from_rag, char_count)
- v_diary_monthly_stats(year_month, entry_count, avg_mood_score, total_char_count, avg_char_count)
- diaries(id, diary_date, content, mood_score, emotions TEXT[], weather, highlights TEXT[], tomorrow_note, tags TEXT[], exclude_from_rag BOOLEAN, char_count, deleted_at)
  * 프라이버시 정책: 벡터 검색(semantic_search)은 exclude_from_rag = FALSE인 일기만 반환됩니다. 사용자가 직접 일기 조회를 요청한 경우에만 SQL로 diaries/v_active_diaries를 조회하세요.`,
  },
};

export const ALL_DOMAIN_GROUP_KEYS = Object.keys(
  MEKA_DOMAIN_GROUPS
) as MekaDomainGroupKey[];

/** MEKA-FURURU SQL 조회 허용 전체 테이블·뷰 화이트리스트 */
export const ALL_ALLOWED_MEKA_RELATIONS = new Set<string>(
  ALL_DOMAIN_GROUP_KEYS.flatMap((k) => MEKA_DOMAIN_GROUPS[k].relations)
);

/** 내부 테이블은 직접 SQL 조회 차단 */
export const BLOCKED_INTERNAL_RELATIONS = new Set<string>([
  'knowledge_vectors',
  'ai_chatbot_rules',
]);

/** 최근 사용자 발화를 분석해 초기 주입할 1~4개 도메인 그룹을 동적으로 선별 */
export function routeInitialDomainGroups(
  userTexts: string[]
): { groups: MekaDomainGroupKey[]; explicitDiaryRequested: boolean } {
  const latest = (userTexts[userTexts.length - 1] || '').toLowerCase();
  const recentContext = userTexts.slice(-3, -1).join(' ').toLowerCase();

  const scores = new Map<MekaDomainGroupKey, number>();

  for (const key of ALL_DOMAIN_GROUP_KEYS) {
    const def = MEKA_DOMAIN_GROUPS[key];
    let score = 0;
    for (const kw of def.keywords) {
      const kwLower = kw.toLowerCase();
      if (latest.includes(kwLower)) score += 3;
      else if (recentContext.includes(kwLower)) score += 1;
    }
    if (score > 0) scores.set(key, score);
  }

  const explicitDiaryRequested = (scores.get('diary') || 0) > 0;

  const ranked = Array.from(scores.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 4);

  if (ranked.length === 0) {
    // 광범위한 일반 질의 시 핵심 일상 4개 그룹을 기본 제공 (나머지는 get_domain_schema로 즉시 로드 가능)
    return {
      groups: ['planner_goals', 'ledger', 'food_dining', 'health_fitness'],
      explicitDiaryRequested: false,
    };
  }

  return { groups: ranked, explicitDiaryRequested };
}

/** 시스템 프롬프트에 넣을 전체 도메인 인덱스(카탈로그) 생성 */
export function buildDomainCatalogSummary(): string {
  return ALL_DOMAIN_GROUP_KEYS.map((key) => {
    const g = MEKA_DOMAIN_GROUPS[key];
    return `- ${key} (${g.label}): ${g.shortDesc}`;
  }).join('\n');
}