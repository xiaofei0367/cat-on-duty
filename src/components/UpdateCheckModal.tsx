import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import { APP_VERSION } from '../types/catOnDuty';
import {
  checkForUpdates,
  GITHUB_REPO_URL,
  UpdateCheckResult,
  WORKBUDDY_UPDATE_PROMPT,
} from '../engine/updateChecker';

interface UpdateCheckModalProps {
  open: boolean;
  onClose: () => void;
}

export const UpdateCheckModal: React.FC<UpdateCheckModalProps> = ({ open, onClose }) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheckResult | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const runCheck = useCallback(async () => {
    setChecking(true);
    setResult(null);
    const res = await checkForUpdates();
    setResult(res);
    setChecking(false);
  }, []);

  useEffect(() => {
    if (open) {
      setCopiedPrompt(false);
      void runCheck();
    }
  }, [open, runCheck]);

  if (!open) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(WORKBUDDY_UPDATE_PROMPT);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#16181e] p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <RefreshCw
              className={`h-4 w-4 text-emerald-400 ${checking ? 'animate-spin' : ''}`}
            />
            <h2 className="text-sm font-semibold text-zinc-100">检查更新</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {checking ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-6 text-center">
              <p className="text-sm text-zinc-200">正在查询 GitHub 最新版本…</p>
              <p className="mt-1 font-mono text-xs text-zinc-500">当前版本 v{APP_VERSION}</p>
            </div>
          ) : result?.status === 'up-to-date' ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="text-sm font-medium">
                  当前已是最新版本 v{result.currentVersion}
                </span>
              </div>
              <p className="text-xs text-zinc-300">
                你正在使用的已经是 GitHub 上的最新版，无需升级。
              </p>
            </div>
          ) : result?.status === 'update-available' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-amber-300">
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span className="text-sm font-semibold">
                    发现新版本 v{result.latestVersion}
                  </span>
                </div>
                <p className="text-xs text-zinc-300">
                  当前版本 v{result.currentVersion}，可打开 GitHub 查看新版，或复制下方口令直接发给 WorkBuddy 帮你一键升级。
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs text-zinc-300 leading-relaxed">
                {WORKBUDDY_UPDATE_PROMPT}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 whitespace-nowrap"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>已复制升级口令</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>复制 WorkBuddy 升级口令</span>
                    </>
                  )}
                </button>
                <a
                  href={result.releaseUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-100 transition hover:bg-zinc-700 whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>打开 GitHub</span>
                </a>
              </div>
            </div>
          ) : result?.status === 'error' ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span className="text-sm font-medium">检查更新失败</span>
              </div>
              <p className="text-xs text-zinc-300">{result.message}</p>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-zinc-400 transition hover:text-zinc-200"
            >
              <ExternalLink className="h-3 w-3" />
              <span>GitHub 仓库</span>
            </a>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={checking}
                onClick={runCheck}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
              >
                重新检查
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-900 transition hover:bg-white"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
