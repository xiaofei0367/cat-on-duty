import { APP_VERSION } from '../types/catOnDuty';

export const GITHUB_REPO_URL = 'https://github.com/xiaofei0367/cat-on-duty';
const RAW_PACKAGE_JSON_URL =
  'https://raw.githubusercontent.com/xiaofei0367/cat-on-duty/main/package.json';
const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/xiaofei0367/cat-on-duty/releases/latest';

export const WORKBUDDY_UPDATE_PROMPT =
  '帮我把电脑上的 Cat on Duty 从 https://github.com/xiaofei0367/cat-on-duty 拉取最新代码更新到最新版本，并重新编译启动。';

export type UpdateCheckResult =
  | {
      status: 'up-to-date';
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
    }
  | {
      status: 'update-available';
      currentVersion: string;
      latestVersion: string;
      releaseUrl: string;
    }
  | {
      status: 'error';
      currentVersion: string;
      message: string;
    };

function parseVersionParts(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((p) => {
    const n = Number.parseInt(p, 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

export function compareVersions(a: string, b: string): number {
  const pa = parseVersionParts(a);
  const pb = parseVersionParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function formatDisplayVersion(raw: string): string {
  const [maj, min, patch] = parseVersionParts(raw);
  return patch > 0 ? `${maj}.${min}.${patch}` : `${maj}.${min}`;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Lightweight on-demand GitHub version check. Never runs in the background;
 * only invoked when the user explicitly clicks "检查更新".
 */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = formatDisplayVersion(APP_VERSION);

  // 1. Primary: read version directly from main branch package.json
  try {
    const pkg = (await fetchJsonWithTimeout(RAW_PACKAGE_JSON_URL)) as {
      version?: unknown;
    };
    if (typeof pkg?.version === 'string' && pkg.version.trim().length > 0) {
      const latestVersion = formatDisplayVersion(pkg.version);
      if (compareVersions(pkg.version, APP_VERSION) > 0) {
        return {
          status: 'update-available',
          currentVersion,
          latestVersion,
          releaseUrl: GITHUB_REPO_URL,
        };
      }
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion,
        releaseUrl: GITHUB_REPO_URL,
      };
    }
  } catch {
    // Fall through to GitHub Releases API
  }

  // 2. Fallback: GitHub Releases latest tag
  try {
    const rel = (await fetchJsonWithTimeout(GITHUB_RELEASES_API_URL)) as {
      tag_name?: unknown;
      html_url?: unknown;
    };
    if (typeof rel?.tag_name === 'string' && rel.tag_name.trim().length > 0) {
      const latestVersion = formatDisplayVersion(rel.tag_name);
      const releaseUrl =
        typeof rel.html_url === 'string' && rel.html_url.startsWith('https://')
          ? rel.html_url
          : GITHUB_REPO_URL;
      if (compareVersions(rel.tag_name, APP_VERSION) > 0) {
        return {
          status: 'update-available',
          currentVersion,
          latestVersion,
          releaseUrl,
        };
      }
      return {
        status: 'up-to-date',
        currentVersion,
        latestVersion,
        releaseUrl,
      };
    }
  } catch {
    // Both endpoints unreachable
  }

  return {
    status: 'error',
    currentVersion,
    message: '暂时无法连接到 GitHub，请检查网络或稍后再试。',
  };
}
