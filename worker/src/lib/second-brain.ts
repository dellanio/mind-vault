import type { Env, ItemDTO, SecondBrainSyncResult } from '../types';

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function encodeGitHubPath(path: string): string {
  return path
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function resolveSbMode(raw?: string): 'off' | 'github' | 'gateway' {
  const clean = (raw ?? 'off').trim().toLowerCase();
  if (clean === 'github' || clean === 'gateway') {
    return clean;
  }
  return 'off';
}

/**
 * Syncs Markdown note to GitHub Second Brain repo (00-Inbox/<file>.md) using
 * GitHub REST API Contents PUT. Performs SHA lookup on existing files for dedup.
 */
export async function syncNoteToGitHub(
  env: Env,
  params: {
    path: string;
    content: string;
    knownSha?: string;
    commitMessage: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: 'synced' | 'failed' | 'skipped'; sha: string; error: string }> {
  const token = env.GITHUB_TOKEN?.trim();
  const owner = (env.GITHUB_OWNER ?? '').trim();
  const repo = (env.GITHUB_REPO ?? '').trim();
  if (!token || !owner || !repo) {
    return { status: 'skipped', sha: params.knownSha ?? '', error: '' };
  }

  const branch = (env.GITHUB_BRANCH ?? 'main').trim();
  const encodedPath = encodeGitHubPath(params.path);
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'MindVault-Worker/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };

  let existingSha = params.knownSha?.trim() ?? '';

  try {
    if (!existingSha) {
      const checkRes = await fetchImpl(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
        method: 'GET',
        headers,
      });
      if (checkRes.ok) {
        const existing = (await checkRes.json()) as { sha?: string };
        existingSha = existing.sha ?? '';
      } else if (checkRes.status !== 404) {
        const errText = await checkRes.text();
        return {
          status: 'failed',
          sha: '',
          error: `GitHub GET ${checkRes.status}: ${errText.slice(0, 200)}`,
        };
      }
    }

    const putBody: Record<string, string> = {
      message: params.commitMessage,
      content: utf8ToBase64(params.content),
      branch,
    };
    if (existingSha) {
      putBody.sha = existingSha;
    }

    const putRes = await fetchImpl(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify(putBody),
    });

    if (!putRes.ok) {
      const errText = await putRes.text();
      return {
        status: 'failed',
        sha: existingSha,
        error: `GitHub PUT ${putRes.status}: ${errText.slice(0, 200)}`,
      };
    }

    const result = (await putRes.json()) as { content?: { sha?: string } };
    return {
      status: 'synced',
      sha: result.content?.sha ?? existingSha,
      error: '',
    };
  } catch (err) {
    return {
      status: 'failed',
      sha: existingSha,
      error: err instanceof Error ? err.message : 'GitHub sync error',
    };
  }
}

/** Syncs Markdown note to sb-gateway on mini PC (POST /v1/criar_nota). */
export async function syncNoteToGateway(
  env: Env,
  params: {
    item: ItemDTO;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: 'synced' | 'failed' | 'skipped'; error: string }> {
  const baseUrl = env.SB_GATEWAY_URL?.trim().replace(/\/+$/, '');
  if (!baseUrl) {
    return { status: 'skipped', error: '' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'MindVault-Worker/1.0',
  };
  const token = env.SB_GATEWAY_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetchImpl(`${baseUrl}/v1/criar_nota`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        path: params.item.github_path,
        title: params.item.title,
        markdown: params.item.markdown_content,
        image_url: params.item.image_url,
        source_url: params.item.source_url,
        author: params.item.author,
        topics: params.item.topics,
        sha256: params.item.sha256,
        origin: 'mindvault',
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      return {
        status: 'failed',
        error: `Gateway ${res.status}: ${text.slice(0, 200)}`,
      };
    }
    return { status: 'synced', error: '' };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Gateway sync error',
    };
  }
}

/** Optional Webhook / MCP notification when SECOND_BRAIN_WEBHOOK_URL is configured. */
export async function syncNoteToWebhook(
  env: Env,
  params: {
    event: 'item.created' | 'item.updated';
    item: ItemDTO;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<{ status: 'synced' | 'failed' | 'skipped'; error: string }> {
  const url = env.SECOND_BRAIN_WEBHOOK_URL?.trim();
  if (!url) {
    return { status: 'skipped', error: '' };
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'User-Agent': 'MindVault-Worker/1.0',
  };
  const token = env.SECOND_BRAIN_WEBHOOK_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        event: params.event,
        item: params.item,
        markdown: params.item.markdown_content,
        image_url: params.item.image_url,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      return {
        status: 'failed',
        error: `Webhook ${res.status}: ${text.slice(0, 200)}`,
      };
    }
    return { status: 'synced', error: '' };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Webhook sync error',
    };
  }
}

/**
 * Pluggable Second Brain sync controlled by SB_MODE ('off' | 'github' | 'gateway'),
 * plus optional SECOND_BRAIN_WEBHOOK_URL. Never fails item persistence.
 */
export async function syncToSecondBrain(
  env: Env,
  params: {
    event: 'item.created' | 'item.updated';
    item: ItemDTO;
    commitMessage: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<SecondBrainSyncResult> {
  const mode = resolveSbMode(env.SB_MODE);

  const gh =
    mode === 'github'
      ? await syncNoteToGitHub(
          env,
          {
            path: params.item.github_path,
            content: params.item.markdown_content,
            knownSha: params.item.github_sha,
            commitMessage: params.commitMessage,
          },
          fetchImpl,
        )
      : { status: 'skipped' as const, sha: params.item.github_sha, error: '' };

  const gw =
    mode === 'gateway'
      ? await syncNoteToGateway(env, { item: params.item }, fetchImpl)
      : { status: 'skipped' as const, error: '' };

  const wh = await syncNoteToWebhook(
    env,
    { event: params.event, item: params.item },
    fetchImpl,
  );

  return {
    mode,
    githubStatus: gh.status,
    githubPath: params.item.github_path,
    githubSha: gh.sha,
    githubError: gh.error,
    gatewayStatus: gw.status,
    gatewayError: gw.error,
    webhookStatus: wh.status,
    webhookError: wh.error,
  };
}
