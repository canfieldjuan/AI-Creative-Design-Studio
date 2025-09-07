// api.js — hardened chat client with streaming, retries, cancel, context, and upload progress
import configLoader from './configLoader.js';

// ---------- Dynamic Config ----------
let API_BASE_URL = "http://localhost:8000"; // fallback
let API_KEY = "dev-api-key-123"; // fallback
let DEFAULT_TIMEOUT_MS = 30000;
let MAX_RETRIES = 3;

// Initialize configuration
let API_KEY_HEADER = "X-Adapter-Key"; // fallback
async function initializeApiConfig() {
  try {
    const config = await configLoader.initialize();
    API_BASE_URL = config.services.api_gateway.base_url;
    API_KEY = config.authentication.default_api_key;
    API_KEY_HEADER = config.authentication.api_key_header;
    DEFAULT_TIMEOUT_MS = config.services.api_gateway.timeout_ms;
    MAX_RETRIES = config.services.api_gateway.max_retries;
    
    console.log('[API] Configuration loaded:', {
      baseUrl: API_BASE_URL,
      timeout: DEFAULT_TIMEOUT_MS,
      retries: MAX_RETRIES
    });
  } catch (error) {
    console.warn('[API] Config load failed, using fallback values:', error.message);
  }
}

// Call initialization immediately
initializeApiConfig();
const RETRY_BASE_DELAY_MS = 400; // exponential backoff base

// ---------- Utils ----------
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isRetriable(status) {
  return status === 429 || (status >= 500 && status < 600);
}

function withTimeout(promise, ms, abortController) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      abortController?.abort();
      reject(new Error(`Request timed out after ${ms} ms`));
    }, ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

function headersJson(extra = {}) {
  return {
    "Content-Type": "application/json",
    [API_KEY_HEADER]: API_KEY,
    ...extra,
  };
}

// RFC 4122-ish v4 UUID for client-side IDs
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ---------- Core fetch with retries ----------
async function fetchFromGateway(endpoint, options = {}, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const ac = new AbortController();
  const opts = {
    ...options,
    headers: {
      ...headersJson(),
      ...(options.headers || {}),
    },
    signal: ac.signal,
  };

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const doFetch = fetch(url, opts);
      const response = await withTimeout(doFetch, timeoutMs, ac);

      if (!response.ok) {
        // Attempt to read JSON; fall back to text; then to statusText
        let errPayload = { message: response.statusText, status: response.status };
        try {
          errPayload = await response.json();
        } catch {
          try {
            const t = await response.text();
            if (t) errPayload = { message: t, status: response.status };
          } catch {}
        }

        if (isRetriable(response.status) && attempt < MAX_RETRIES) {
          attempt += 1;
          const backoff = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1) + Math.random() * 150;
          await sleep(backoff);
          continue;
        }
        return { error: true, data: errPayload, status: response.status };
      }

      if (response.status === 204) {
        return { error: false, data: { message: "Success (No Content)" }, status: 204 };
      }

      // Try JSON; fall back to text
      try {
        const data = await response.json();
        return { error: false, data, status: response.status };
      } catch {
        const text = await response.text();
        return { error: false, data: { text }, status: response.status };
      }
    } catch (e) {
      if (attempt < MAX_RETRIES) {
        attempt += 1;
        const backoff = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1) + Math.random() * 150;
        await sleep(backoff);
        continue;
      }
      return { error: true, data: { message: e.message || "Network error" } };
    }
  }
}

// ---------- Conversations ----------
/**
 * Start a new conversation. Returns { conversationId }.
 */
export function startConversation() {
  return { conversationId: uuid(), createdAt: Date.now() };
}

// ---------- Natural language (legacy non-stream) ----------
/**
 * Sends natural language text to the NLP Adapter for processing (non-streaming).
 * Compatible with your existing backend route.
 * @param {string} text
 * @param {object} options
 * @param {string} [options.conversationId]
 * @param {string} [options.parentMessageId]
 * @param {object} [options.context] - arbitrary JSON passed through
 * @returns {Promise<{error:boolean,data:any,status?:number}>}
 */
export async function processNaturalLanguage(text, options = {}) {
  // Preserves your original behavior while allowing context (backward compatible)
  return await fetchFromGateway("/process-command", {
    method: "POST",
    headers: headersJson(),
    body: JSON.stringify({
      text,
      conversationId: options.conversationId || undefined,
      parentMessageId: options.parentMessageId || undefined,
      context: options.context || undefined,
    }),
  });
}

// ---------- Natural language (streaming) ----------
/**
 * Streaming chat. Works with either:
 *   1) SSE at GET /api/nlp/stream?conversationId=... (text/event-stream)
 *   2) Chunked NDJSON at POST /api/nlp/stream
 *
 * We auto-detect SSE if {sse:true} is passed; otherwise we default to NDJSON POST.
 *
 * @param {object} params
 * @param {string} params.text
 * @param {string} [params.conversationId]
 * @param {string} [params.parentMessageId]
 * @param {object} [params.context]
 * @param {boolean} [params.sse] - force SSE mode (GET)
 * @param {(chunk:{type:string,data:any,raw?:string})=>void} onChunk - called for each token/chunk
 * @returns {object} controller with { cancel: Function, done: Promise<{final:any, raw:string[]}> }
 */
export function processNaturalLanguageStream(params, onChunk) {
  const {
    text,
    conversationId,
    parentMessageId,
    context,
    sse = false,
  } = params || {};
  const controller = new AbortController();

  let rawChunks = [];
  let finalPayload = { text: "", toolCalls: [], meta: {} };

  if (sse) {
    // ---------- SSE (GET) ----------
    // Server expected: text/event-stream with events: message, token, done, error
    const url = new URL(`${API_BASE_URL}/stream`);
    if (conversationId) url.searchParams.set("conversationId", conversationId);
    if (parentMessageId) url.searchParams.set("parentMessageId", parentMessageId);
    if (text) url.searchParams.set("text", text);
    if (context) url.searchParams.set("context", encodeURIComponent(JSON.stringify(context)));

    const fetchPromise = fetch(url.toString(), {
      method: "GET",
      headers: {
        "Accept": "text/event-stream",
        [API_KEY_HEADER]: API_KEY,
      },
      signal: controller.signal,
    });

    const done = (async () => {
      const res = await fetchPromise;
      if (!res.ok || !res.body) {
        throw new Error(`SSE connection failed: ${res.status} ${res.statusText}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      let buf = "";
      while (true) {
        const { done: dr, value } = await reader.read();
        if (dr) break;
        const chunk = decoder.decode(value, { stream: true });
        rawChunks.push(chunk);
        buf += chunk;

        // Parse simple SSE lines (event: xxx\ndata: yyy\n\n)
        const parts = buf.split("\n\n");
        buf = parts.pop() || "";
        for (const block of parts) {
          const lines = block.split("\n");
          let event = "message";
          let data = "";
          for (const line of lines) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            if (line.startsWith("data:")) data = line.slice(5);
          }
          if (!data) continue;

          let payload = data;
          try {
            payload = JSON.parse(data);
          } catch {}

          if (event === "token") {
            finalPayload.text += typeof payload === "string" ? payload : payload.token || "";
            onChunk?.({ type: "token", data: payload, raw: data });
          } else if (event === "message") {
            onChunk?.({ type: "message", data: payload, raw: data });
          } else if (event === "tool") {
            finalPayload.toolCalls.push(payload);
            onChunk?.({ type: "tool", data: payload, raw: data });
          } else if (event === "done") {
            onChunk?.({ type: "done", data: payload, raw: data });
          } else if (event === "error") {
            onChunk?.({ type: "error", data: payload, raw: data });
          }
        }
      }
      return { final: finalPayload, raw: rawChunks };
    })();

    return {
      cancel: () => controller.abort(),
      done,
    };
  }

  // ---------- NDJSON (POST) ----------
  const fetchPromise = fetch(`${API_BASE_URL}/stream`, {
    method: "POST",
    headers: {
      "Accept": "application/x-ndjson",
      "Content-Type": "application/json",
      [API_KEY_HEADER]: API_KEY,
    },
    body: JSON.stringify({ text, conversationId, parentMessageId, context }),
    signal: controller.signal,
  });

  const done = (async () => {
    const res = await fetchPromise;
    if (!res.ok || !res.body) {
      let errText = "";
      try {
        errText = await res.text();
      } catch {}
      throw new Error(`Stream failed: ${res.status} ${res.statusText} ${errText || ""}`.trim());
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done: dr, value } = await reader.read();
      if (dr) break;
      const chunk = decoder.decode(value, { stream: true });
      rawChunks.push(chunk);
      buf += chunk;

      const lines = buf.split("\n");
      buf = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const evt = JSON.parse(line);
          // expected {type:"token"|"message"|"tool"|"done"|"error", data:...}
          if (evt.type === "token") {
            finalPayload.text += typeof evt.data === "string" ? evt.data : evt.data?.token || "";
          } else if (evt.type === "tool") {
            finalPayload.toolCalls.push(evt.data);
          }
          onChunk?.({ type: evt.type, data: evt.data, raw: line });
        } catch {
          // Treat as raw token fallback
          finalPayload.text += line;
          onChunk?.({ type: "token", data: line, raw: line });
        }
      }
    }

    // Flush any trailing partial line
    if (buf.trim()) {
      try {
        const evt = JSON.parse(buf.trim());
        if (evt.type === "token") {
          finalPayload.text += typeof evt.data === "string" ? evt.data : evt.data?.token || "";
        } else if (evt.type === "tool") {
          finalPayload.toolCalls.push(evt.data);
        }
        onChunk?.({ type: evt.type, data: evt.data, raw: buf.trim() });
      } catch {
        finalPayload.text += buf.trim();
        onChunk?.({ type: "token", data: buf.trim(), raw: buf.trim() });
      }
    }

    return { final: finalPayload, raw: rawChunks };
  })();

  return {
    cancel: () => controller.abort(),
    done,
  };
}

// ---------- Health check ----------
export async function healthCheck() {
  return await fetchFromGateway("/health", { method: "GET" });
}

// ---------- File upload with progress ----------
/**
 * Upload a file with optional prompt + progress.
 * Uses XHR for progress since fetch doesn't support upload progress events.
 *
 * @param {File|Blob} file
 * @param {string} [prompt]
 * @param {(info:{loaded:number,total:number,percent:number})=>void} [onProgress]
 * @returns {Promise<{error:boolean,data:any,status?:number}>}
 */
export function uploadFile(file, prompt = "", onProgress) {
  return new Promise((resolve) => {
    const formData = new FormData();
    formData.append("file", file);
    if (prompt && prompt.trim()) formData.append("prompt", prompt.trim());

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE_URL}/upload-file`, true);
    xhr.setRequestHeader(API_KEY_HEADER, API_KEY);

    xhr.upload.onprogress = (evt) => {
      if (!evt.lengthComputable) return;
      const percent = Math.round((evt.loaded / evt.total) * 100);
      onProgress?.({ loaded: evt.loaded, total: evt.total, percent });
    };

    xhr.onreadystatechange = () => {
      if (xhr.readyState !== 4) return;
      const status = xhr.status;
      try {
        const data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        if (status >= 200 && status < 300) {
          resolve({ error: false, data, status });
        } else {
          resolve({ error: true, data, status });
        }
      } catch (e) {
        resolve({
          error: status < 200 || status >= 300,
          data: { message: e.message || "Upload parse error" },
          status,
        });
      }
    };

    xhr.onerror = () => {
      resolve({ error: true, data: { message: "Network error during upload" } });
    };

    xhr.send(formData);
  });
}

// ---------- High-level chat helper ----------
/**
 * Send a chat message with sensible defaults.
 * If streaming is available, pass {stream:true} and provide onToken/onEvent callbacks.
 *
 * @param {object} args
 * @param {string} args.text
 * @param {string} [args.conversationId]
 * @param {string} [args.parentMessageId]
 * @param {object} [args.context]
 * @param {boolean} [args.stream] - prefer streaming
 * @param {(t:string)=>void} [args.onToken]
 * @param {(ev:{type:string,data:any})=>void} [args.onEvent]
 * @returns {Promise<{messageId:string, response:any, streamed?:boolean, cancel?:Function}>}
 */
export async function sendMessage(args) {
  const {
    text,
    conversationId,
    parentMessageId,
    context,
    stream = false,
    onToken,
    onEvent,
  } = args || {};

  const messageId = uuid();

  if (stream) {
    const streamCtl = processNaturalLanguageStream(
      { text, conversationId, parentMessageId, context, sse: true },
      (chunk) => {
        console.log("[STREAMING DEBUG] Received chunk:", chunk);
        if (chunk.type === "token") {
          const tokenText = typeof chunk.data === "string" ? chunk.data : chunk.data?.token || "";
          console.log("[STREAMING DEBUG] Token text:", JSON.stringify(tokenText));
          onToken?.(tokenText);
        }
        onEvent?.({ type: chunk.type, data: chunk.data });
      }
    );

    const { final } = await streamCtl.done;
    return { messageId, response: final, streamed: true, cancel: streamCtl.cancel };
  }

  const res = await processNaturalLanguage(text, { conversationId, parentMessageId, context });
  return { messageId, response: res, streamed: false };
}
