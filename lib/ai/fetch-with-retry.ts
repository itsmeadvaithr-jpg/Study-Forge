export interface RetryOptions {
  /** Maximum number of retry attempts after the initial request (default: 3) */
  maxRetries?: number;
  /** Base delay in ms for exponential backoff (default: 900) */
  baseDelayMs?: number;
  /** Maximum delay cap in ms (default: 10000) */
  maxDelayMs?: number;
  /** Optional callback invoked before each retry wait */
  onRetry?: (attempt: number, delayMs: number, reason: string) => void;
}

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

function isAbortError(error: unknown): boolean {
  return (
    error instanceof DOMException && error.name === "AbortError"
  ) || (error instanceof Error && error.name === "AbortError");
}

function parseRetryAfterMs(response: Response): number | null {
  const header = response.headers.get("Retry-After");
  if (!header) return null;

  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 15_000);
  }

  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) {
    const diff = dateMs - Date.now();
    return diff > 0 ? Math.min(diff, 15_000) : null;
  }

  return null;
}

function computeBackoffDelay(
  attempt: number,
  baseDelayMs: number,
  maxDelayMs: number,
  retryAfterMs?: number | null
): number {
  if (retryAfterMs != null && retryAfterMs > 0) {
    return retryAfterMs;
  }
  const exponential = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
  // Full jitter in [0.5 * exponential, exponential] to prevent thundering herds
  return Math.round(exponential * (0.5 + Math.random() * 0.5));
}

function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Fetches a resource with exponential backoff and jitter for transient failures
 * (network errors, 429 rate limits, and 5xx server errors).
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: RetryOptions = {}
): Promise<Response> {
  const {
    maxRetries = 3,
    baseDelayMs = 900,
    maxDelayMs = 10_000,
    onRetry,
  } = options;

  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (init?.signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    try {
      const response = await fetch(input, init);

      if (response.ok || !RETRYABLE_STATUS_CODES.has(response.status)) {
        return response;
      }

      if (attempt === maxRetries) {
        return response;
      }

      const retryAfterMs = parseRetryAfterMs(response);
      const delayMs = computeBackoffDelay(
        attempt,
        baseDelayMs,
        maxDelayMs,
        retryAfterMs
      );
      const reason =
        response.status === 429
          ? "Rate limited (429)"
          : `Server error (${response.status})`;
      onRetry?.(attempt + 1, delayMs, reason);
      await sleep(delayMs, init?.signal);
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }
      const delayMs = computeBackoffDelay(attempt, baseDelayMs, maxDelayMs);
      onRetry?.(attempt + 1, delayMs, "Network error");
      await sleep(delayMs, init?.signal);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Request failed after retries.");
}

/**
 * Converts raw HTTP / network / AI errors into calm, user-friendly messages.
 */
export function toFriendlyErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (isAbortError(error)) {
    return "Request was cancelled.";
  }

  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "";

  const lower = raw.toLowerCase();

  if (!raw.trim()) return fallback;

  if (
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("err_internet_disconnected")
  ) {
    return "Unable to reach the server. Check your internet connection and try again.";
  }

  if (
    lower.includes("429") ||
    lower.includes("rate limit") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota")
  ) {
    return "The AI service is temporarily busy (rate limit reached). Please wait a moment and try again.";
  }

  if (
    lower.includes("401") ||
    lower.includes("api_key_invalid") ||
    lower.includes("invalid api key") ||
    lower.includes("api key not valid")
  ) {
    return "Your Gemini API key appears invalid or expired. Please check your key and try again.";
  }

  if (
    lower.includes("503") ||
    lower.includes("502") ||
    lower.includes("504") ||
    lower.includes("overloaded") ||
    lower.includes("unavailable")
  ) {
    return "The AI service is temporarily unavailable. We retried automatically—please try again in a few seconds.";
  }

  if (lower.includes("timeout") || lower.includes("timed out")) {
    return "The request took too long to complete. Try reducing the size or retrying.";
  }

  if (lower.includes("quotaexceedederror") || lower.includes("storage")) {
    return "Browser storage is full. Try removing unused PDFs or background images to free up space.";
  }

  return raw;
}
