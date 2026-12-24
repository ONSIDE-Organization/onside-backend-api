import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env') });

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32
    ? process.env.JWT_SECRET
    : 'test-jwt-secret-must-be-at-least-32-chars';
process.env.SPORTS_API_KEY = process.env.SPORTS_API_KEY || 'test-sports-key';
process.env.SPORTS_API_BASE_URL =
  process.env.SPORTS_API_BASE_URL || 'https://sports.bzzoiro.com/api/v2';

const LOCAL_TEST_DB =
  'postgresql://onside:onside_local@localhost:5432/onside_test?schema=public';

function hostnameOf(url?: string) {
  if (!url) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function databaseNameOf(url?: string) {
  if (!url) return '';
  try {
    return new URL(url).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
}

const currentUrl = process.env.E2E_DATABASE_URL || process.env.DATABASE_URL;
const localHosts = new Set(['localhost', '127.0.0.1']);
const useCurrent =
  localHosts.has(hostnameOf(currentUrl)) &&
  (databaseNameOf(currentUrl) === 'onside_test' ||
    process.env.E2E_USE_DEV_DB === '1');

process.env.DATABASE_URL = useCurrent ? currentUrl : LOCAL_TEST_DB;
process.env.DIRECT_URL = process.env.DATABASE_URL;
