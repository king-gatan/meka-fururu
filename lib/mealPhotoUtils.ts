export const MAX_MEAL_PHOTOS = 6;
const DEFAULT_MAX_DIMENSION = 960;
const DEFAULT_JPEG_QUALITY = 0.78;

export type PhotoTimestampInfo = {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  source: 'EXIF' | 'FILE';
  epochMs: number;
};

export type PreparedMealPhoto = {
  id: string;
  fileName: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
  timestamp: PhotoTimestampInfo | null;
};

export type MealPhotoAnalysisResponse = {
  menu_items: string[];
  uncertain_notes: string[];
  model?: string;
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function dateToTimestampInfo(
  d: Date,
  source: 'EXIF' | 'FILE'
): PhotoTimestampInfo | null {
  if (Number.isNaN(d.getTime())) return null;
  const year = d.getFullYear();
  if (year < 1900 || year > 9999) return null;

  return {
    date: `${year}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`,
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    source,
    epochMs: d.getTime(),
  };
}

function parseExifDateString(raw: string): PhotoTimestampInfo | null {
  // EXIF 표준 형식: "YYYY:MM:DD HH:MM:SS"
  const match = raw
    .trim()
    .match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || '0');

  if (
    year < 1900 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const dt = new Date(year, month - 1, day, hour, minute, second);
  if (Number.isNaN(dt.getTime())) return null;

  return {
    date: `${year}-${pad2(month)}-${pad2(day)}`,
    time: `${pad2(hour)}:${pad2(minute)}`,
    source: 'EXIF',
    epochMs: dt.getTime(),
  };
}

function readAscii(view: DataView, start: number, length: number): string {
  const end = Math.min(view.byteLength, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

/** JPEG 바이너리 헤더에서 외부 패키지 없이 EXIF DateTimeOriginal / DateTime 추출 */
function parseJpegExifTimestamp(buffer: ArrayBuffer): PhotoTimestampInfo | null {
  try {
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }

    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break;
      while (offset < view.byteLength && view.getUint8(offset) === 0xff) {
        offset += 1;
      }
      if (offset >= view.byteLength) break;

      const marker = view.getUint8(offset);
      offset += 1;

      // SOS(0xDA) 또는 EOI(0xD9) 도달 시 메타데이터 영역 종료
      if (marker === 0xda || marker === 0xd9) break;
      // 길이 필드 없는 마커 건너뛰기
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

      if (offset + 2 > view.byteLength) break;
      const segmentLength = view.getUint16(offset, false);
      if (segmentLength < 2 || offset + segmentLength > view.byteLength) break;

      if (marker === 0xe1 && segmentLength >= 16) {
        const headerStart = offset + 2;
        const exifHeader = readAscii(view, headerStart, 6);
        if (exifHeader === 'Exif') {
          const tiffStart = headerStart + 6;
          if (tiffStart + 8 > view.byteLength) return null;

          const byteOrder = view.getUint16(tiffStart, false);
          const littleEndian = byteOrder === 0x4949;
          if (!littleEndian && byteOrder !== 0x4d4d) return null;
          if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) {
            return null;
          }

          const firstIfdRel = view.getUint32(tiffStart + 4, littleEndian);
          const ifd0Offset = tiffStart + firstIfdRel;
          if (ifd0Offset + 2 > view.byteLength) return null;

          const entryCount = view.getUint16(ifd0Offset, littleEndian);
          let exifIfdOffset: number | null = null;
          let fallbackDateTime: string | null = null;

          for (let i = 0; i < entryCount; i++) {
            const entryOff = ifd0Offset + 2 + i * 12;
            if (entryOff + 12 > view.byteLength) break;
            const tag = view.getUint16(entryOff, littleEndian);
            const type = view.getUint16(entryOff + 2, littleEndian);
            const count = view.getUint32(entryOff + 4, littleEndian);
            const valOrOff = view.getUint32(entryOff + 8, littleEndian);

            if (tag === 0x8769) {
              exifIfdOffset = tiffStart + valOrOff;
            } else if (tag === 0x0132 && type === 2 && count >= 19) {
              fallbackDateTime = readAscii(view, tiffStart + valOrOff, count);
            }
          }

          if (exifIfdOffset !== null && exifIfdOffset + 2 <= view.byteLength) {
            const exifCount = view.getUint16(exifIfdOffset, littleEndian);
            let dateOriginal: string | null = null;
            let dateDigitized: string | null = null;

            for (let i = 0; i < exifCount; i++) {
              const entryOff = exifIfdOffset + 2 + i * 12;
              if (entryOff + 12 > view.byteLength) break;
              const tag = view.getUint16(entryOff, littleEndian);
              const type = view.getUint16(entryOff + 2, littleEndian);
              const count = view.getUint32(entryOff + 4, littleEndian);
              const valOrOff = view.getUint32(entryOff + 8, littleEndian);

              if (tag === 0x9003 && type === 2 && count >= 19) {
                dateOriginal = readAscii(view, tiffStart + valOrOff, count);
              } else if (tag === 0x9004 && type === 2 && count >= 19) {
                dateDigitized = readAscii(view, tiffStart + valOrOff, count);
              }
            }

            const preferred = dateOriginal || dateDigitized;
            if (preferred) {
              const parsed = parseExifDateString(preferred);
              if (parsed) return parsed;
            }
          }

          if (fallbackDateTime) {
            const parsed = parseExifDateString(fallbackDateTime);
            if (parsed) return parsed;
          }
        }
      }

      offset += segmentLength;
    }
  } catch {
    return null;
  }

  return null;
}

/** 사진 파일에서 촬영 시각(EXIF) 우선 추출, 없으면 파일 수정 시각(lastModified) 반환 */
export async function extractPhotoTimestamp(
  file: File,
  isFromPaste = false
): Promise<PhotoTimestampInfo | null> {
  try {
    // 앞부분 256KB만 읽어 EXIF APP1 세그먼트 빠르게 파싱
    const headBuffer = await file.slice(0, 256 * 1024).arrayBuffer();
    const exifTs = parseJpegExifTimestamp(headBuffer);
    if (exifTs) return exifTs;
  } catch {
    // EXIF 파싱 실패 시 파일 시각으로 폴백
  }

  // 클립보드 붙여넣기 이미지는 브라우저가 현재 시각을 임의로 부여하므로 EXIF가 없으면 무시
  if (isFromPaste) return null;

  if (typeof file.lastModified === 'number' && file.lastModified > 0) {
    return dateToTimestampInfo(new Date(file.lastModified), 'FILE');
  }

  return null;
}

/** 브라우저 <canvas>로 이미지 리사이징 및 JPEG 압축 후 순수 base64 반환 */
export async function compressMealImageFile(
  file: File,
  maxDimension = DEFAULT_MAX_DIMENSION,
  quality = DEFAULT_JPEG_QUALITY
): Promise<{ base64: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(
          new Error(
            `"${file.name}" 이미지를 불러올 수 없습니다. JPG, PNG, WebP 형식의 사진을 사용해 주세요.`
          )
        );
      el.src = objectUrl;
    });

    const origW = img.naturalWidth || img.width;
    const origH = img.naturalHeight || img.height;
    if (!origW || !origH) {
      throw new Error(`"${file.name}" 이미지 크기를 확인할 수 없습니다.`);
    }

    const scale = Math.min(1, maxDimension / Math.max(origW, origH));
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('브라우저 캔버스 초기화에 실패했습니다.');
    }

    // 투명 PNG 배경 대비 흰색 배경 채움
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('이미지 압축 변환에 실패했습니다.');
    }

    return {
      base64: dataUrl.slice(commaIdx + 1),
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** 업로드/붙여넣기된 단일 사진 파일을 썸네일·압축 base64·촬영시각으로 준비 */
export async function prepareMealPhoto(
  file: File,
  isFromPaste = false
): Promise<PreparedMealPhoto> {
  const [timestamp, compressed] = await Promise.all([
    extractPhotoTimestamp(file, isFromPaste),
    compressMealImageFile(file),
  ]);

  const previewUrl = URL.createObjectURL(file);
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: file.name || 'clipboard-photo.jpg',
    previewUrl,
    base64: compressed.base64,
    mimeType: compressed.mimeType,
    timestamp,
  };
}

/** 여러 장의 사진 중 EXIF 우선 + 가장 이른 시각(식사 시작 시각) 선택 */
export function pickEarliestPhotoTimestamp(
  photos: PreparedMealPhoto[]
): PhotoTimestampInfo | null {
  const withTs = photos
    .map((p) => p.timestamp)
    .filter((t): t is PhotoTimestampInfo => t !== null);
  if (withTs.length === 0) return null;

  const exifOnly = withTs.filter((t) => t.source === 'EXIF');
  const pool = exifOnly.length > 0 ? exifOnly : withTs;
  return [...pool].sort((a, b) => a.epochMs - b.epochMs)[0];
}