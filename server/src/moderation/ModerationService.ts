import fs from 'node:fs';
import path from 'node:path';
import type { ChatMessage, Gender } from '../../../shared/types.js';

const DEFAULT_BANNED_WORDS = [
  'amk',
  'aq',
  'orospu',
  'piç',
  'pic',
  'siktir',
  'sikim',
  'yarrak',
  'göt',
  'gotveren',
  'kahpe',
  'ibne',
  'pezevenk',
  'oç',
  'oc',
  'ananı',
  'anani',
];

export interface ReportRecord {
  id: string;
  createdAt: string;
  roomId: string;
  env: string;
  reporterId: string;
  reporterNickname: string;
  targetId: string;
  targetNickname: string;
  reason: string;
  recentMessages: ChatMessage[];
}

interface RateBucket {
  timestamps: number[];
}

export class ModerationService {
  private readonly dataDir: string;
  private readonly bannedWords: string[];
  private readonly buckets = new Map<string, RateBucket>();

  constructor(dataDir = process.env.DATA_DIR || path.resolve(process.cwd(), 'data')) {
    this.dataDir = dataDir;
    this.bannedWords = this.loadBannedWords();
  }

  private loadBannedWords(): string[] {
    const words = new Set(DEFAULT_BANNED_WORDS.map((w) => w.toLowerCase()));
    try {
      const customPath = path.join(this.dataDir, 'banned-words.json');
      if (fs.existsSync(customPath)) {
        const raw = fs.readFileSync(customPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (typeof entry === 'string' && entry.trim().length > 0) {
              words.add(entry.trim().toLowerCase());
            }
          }
        }
      }
    } catch {
      // Fallback safely to default list if custom file is malformed
    }
    return Array.from(words);
  }

  sanitizeNickname(raw: unknown): string {
    if (typeof raw !== 'string') return 'Misafir';
    const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return 'Misafir';
    const masked = this.maskProfanity(cleaned);
    return masked.slice(0, 34);
  }

  sanitizeGender(raw: unknown): Gender {
    return raw === 'female' ? 'female' : 'male';
  }

  sanitizeChat(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    return this.maskProfanity(cleaned).slice(0, 240);
  }

  sanitizeReason(raw: unknown): string {
    if (typeof raw !== 'string') return 'Uygunsuz davranış';
    const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    return (cleaned || 'Uygunsuz davranış').slice(0, 240);
  }

  maskProfanity(text: string): string {
    let result = text;
    for (const word of this.bannedWords) {
      if (!word) continue;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'giu');
      result = result.replace(regex, (_, prefix: string) => `${prefix}${'*'.repeat(Math.min(word.length, 6))}`);
    }
    return result;
  }

  extractYouTubeId(input: unknown): string | null {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    if (!trimmed) return null;

    if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) {
      return trimmed;
    }

    try {
      const url = new URL(trimmed);
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'youtu.be') {
        const id = url.pathname.slice(1).split('/')[0];
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
        const vParam = url.searchParams.get('v');
        if (vParam && /^[A-Za-z0-9_-]{11}$/.test(vParam)) {
          return vParam;
        }
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
          return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  checkRateLimit(socketId: string, action: 'chat' | 'action' | 'report', maxCount: number, windowMs: number, now = Date.now()): boolean {
    const key = `${socketId}:${action}`;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      this.buckets.set(key, bucket);
    }
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (bucket.timestamps.length >= maxCount) {
      return false;
    }
    bucket.timestamps.push(now);
    return true;
  }

  clearSocketLimits(socketId: string): void {
    for (const key of this.buckets.keys()) {
      if (key.startsWith(`${socketId}:`)) {
        this.buckets.delete(key);
      }
    }
  }

  saveReport(record: ReportRecord): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const targetFile = path.join(this.dataDir, 'reports.ndjson');
    fs.appendFileSync(targetFile, `${JSON.stringify(record)}\n`, 'utf8');
  }
}
