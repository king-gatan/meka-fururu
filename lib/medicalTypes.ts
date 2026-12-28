export const MEDICAL_DEPARTMENTS = [
  '내과',
  '이비인후과',
  '치과',
  '피부과',
  '정형외과',
  '안과',
  '가정의학과',
  '외과',
  '신경과',
  '정신건강의학과',
  '비뇨의학과',
  '재활의학과',
  '한의원',
  '검진센터',
  '응급실',
  '기타',
] as const;

export const MEDICAL_VISIT_TYPES = [
  '외래진료',
  '정기검진',
  '건강검진',
  '예방접종',
  '시술·수술',
  '응급',
  '입원',
  '기타',
] as const;

export const DISCHARGE_ALLOWED_TYPES: ReadonlyArray<MedicalVisitType> = [
  '입원',
  '시술·수술',
  '응급',
];

export const INSURANCE_CLAIM_STATUSES = [
  '해당없음',
  '미청구',
  '청구완료',
  '지급완료',
] as const;

export type MedicalDepartment = (typeof MEDICAL_DEPARTMENTS)[number];
export type MedicalVisitType = (typeof MEDICAL_VISIT_TYPES)[number];
export type InsuranceClaimStatus = (typeof INSURANCE_CLAIM_STATUSES)[number];

export type MedicalPrescription = {
  name: string;
  days?: number | string;
  dosage?: string;
  note?: string;
};

export type MedicalRecordItem = {
  id: string;
  parent_record_id: string | null;
  visit_date: string; // YYYY-MM-DD
  discharge_date: string | null;
  stay_days: number | null;
  department: MedicalDepartment;
  visit_type: MedicalVisitType;
  hospital_name: string;
  doctor_name: string | null;
  visit_reason: string;
  diagnosis: string | null;
  treatment_notes: string | null;
  prescriptions: MedicalPrescription[];
  next_visit_at: string | null; // TIMESTAMPTZ ISO
  insurance_claim_status: InsuranceClaimStatus;
  attachments: string[];
  tags: string[];
  linked_total_cost: number;
  created_at: string;
  updated_at: string;
};

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 4자리 연도 입력 보정 (YYYY-MM-DD) */
export function sanitizeFourDigitDate(raw: string): string {
  if (!raw) return '';
  const parts = raw.split('-');
  if (parts[0] && parts[0].length > 4) {
    parts[0] = parts[0].slice(0, 4);
  }
  return parts.join('-');
}

/** 4자리 연도 입력 보정 (datetime-local: YYYY-MM-DDTHH:mm) */
export function sanitizeFourDigitDateTime(raw: string): string {
  if (!raw) return '';
  const [datePart, timePart] = raw.split('T');
  const cleanDate = sanitizeFourDigitDate(datePart || '');
  return timePart !== undefined ? `${cleanDate}T${timePart}` : cleanDate;
}

/** 4자리 연도(YYYY-MM-DD, 1900~9999) 유효성 검증 */
export function isValidFourDigitDate(value: string): boolean {
  if (!value) return false;
  const parts = value.split('-');
  if (parts.length !== 3) return false;
  const [y, m, d] = parts;
  if (y.length !== 4 || m.length !== 2 || d.length !== 2) return false;
  const yearNum = Number(y);
  if (Number.isNaN(yearNum) || yearNum < 1900 || yearNum > 9999) return false;
  return !Number.isNaN(Date.parse(value));
}

/** ISO TIMESTAMPTZ -> KST 기준 YYYY-MM-DD */
export function toKstDateStr(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const kst = new Date(d.getTime() + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** ISO TIMESTAMPTZ -> <input type="datetime-local"> 용 KST 문자열 (YYYY-MM-DDTHH:mm) */
export function toKstDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const kst = new Date(d.getTime() + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kst.getUTCDate()).padStart(2, '0');
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

/** ISO TIMESTAMPTZ -> 화면 표시용 KST 문자열 (YYYY-MM-DD HH:mm) */
export function formatKstDateTime(iso: string | null): string {
  const local = toKstDatetimeLocal(iso);
  if (!local) return '-';
  return local.replace('T', ' ');
}

/** 두 YYYY-MM-DD 날짜 간의 일수 차이 (target - base) */
export function diffCalendarDays(targetYmd: string, baseYmd: string): number {
  const [ty, tm, td] = targetYmd.split('-').map(Number);
  const [by, bm, bd] = baseYmd.split('-').map(Number);
  if (!ty || !by) return NaN;
  const targetUtc = Date.UTC(ty, tm - 1, td);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  return Math.round((targetUtc - baseUtc) / 86_400_000);
}

/** 금액 포맷 (원) */
export function formatKrw(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

/** 뷰/테이블 응답 정규화 */
export function normalizeMedicalRecordRow(
  raw: Record<string, unknown>
): MedicalRecordItem {
  return {
    ...(raw as unknown as MedicalRecordItem),
    stay_days:
      raw.stay_days !== null && raw.stay_days !== undefined
        ? Number(raw.stay_days)
        : null,
    linked_total_cost: Number(raw.linked_total_cost) || 0,
    prescriptions: Array.isArray(raw.prescriptions)
      ? (raw.prescriptions as MedicalPrescription[])
      : [],
    attachments: Array.isArray(raw.attachments)
      ? (raw.attachments as string[])
      : [],
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
  };
}