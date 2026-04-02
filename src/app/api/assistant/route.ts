import { NextResponse } from "next/server";
import path from "path";
import { pathToFileURL } from "url";

const DEFAULT_AGENTX_URL = "https://agentx-dev.hgsdigital.com/api/v1/airunner";

type AssistantApiResponse = {
  output?: string;
  response?: string;
  message?: string;
  data?: unknown;
  [key: string]: unknown;
};

const MAX_ATTACHMENT_TEXT_CHARS = 15000;

type NormalizedAttachment = {
  name: string;
  size?: number;
  type?: string;
  text?: string;
  extraction_error?: string;
};

function isPdfAttachment(file: { name?: string; type?: string }): boolean {
  const name = file.name?.toLowerCase() ?? "";
  const type = file.type ?? "";
  return type === "application/pdf" || name.endsWith(".pdf");
}

async function extractPdfTextFromBase64(base64: string): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    path.join(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ).href;

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(Buffer.from(base64, "base64")),
    standardFontDataUrl: `${pathToFileURL(
      path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts"),
    ).href}/`,
  });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex += 1) {
    const page = await pdf.getPage(pageIndex);
    const textContent = await page.getTextContent();
    const text = textContent.items
      .map((item) => ("str" in item ? item.str : ""))
      .filter(Boolean)
      .join(" ");
    pageTexts.push(text);
  }

  return pageTexts.join("\n");
}

function composeMessageWithAttachmentText(
  message: string,
  attachments: NormalizedAttachment[],
): string {
  const filesWithText = attachments.filter((file) => typeof file.text === "string" && file.text.trim());
  if (filesWithText.length === 0) {
    return message;
  }

  const sections = filesWithText.map((file) => {
    const content = file.text ?? "";
    const bounded =
      content.length > MAX_ATTACHMENT_TEXT_CHARS
        ? `${content.slice(0, MAX_ATTACHMENT_TEXT_CHARS)}\n...[truncated]`
        : content;
    return `File: ${file.name}\n${bounded}`;
  });

  return [
    message,
    "Use the extracted resume text below as the source of truth.",
    "If extracted text is present, do not claim file processing failed.",
    "",
    "Attached file text:",
    "",
    sections.join("\n\n---\n\n"),
  ].join("\n");
}

function cleanFalseFileProcessingWarnings(reply: string, hasExtractedText: boolean): string {
  if (!hasExtractedText || !reply.trim()) {
    return reply;
  }

  const sentences = reply.split(/(?<=[.!?])\s+/);
  const filtered = sentences.filter((sentence) => {
    const normalized = sentence.toLowerCase();
    const mentionsFailure =
      normalized.includes("issue") ||
      normalized.includes("error") ||
      normalized.includes("unable") ||
      normalized.includes("technical") ||
      normalized.includes("didn't receive") ||
      normalized.includes("did not receive") ||
      normalized.includes("misunderstanding") ||
      normalized.includes("problem") ||
      normalized.includes("try uploading") ||
      normalized.includes("upload again") ||
      normalized.includes("please upload") ||
      normalized.includes("ensure that you upload") ||
      normalized.includes("haven't uploaded") ||
      normalized.includes("have not uploaded") ||
      normalized.includes("please attach") ||
      normalized.includes("attach the file");
    const mentionsFile =
      normalized.includes("resume") ||
      normalized.includes("file") ||
      normalized.includes("upload") ||
      normalized.includes("attachment");
    return !(mentionsFailure && mentionsFile);
  });

  return filtered.join(" ").replace(/\n{3,}/g, "\n\n").trim();
}

function shouldReplaceUploadFailureReply(reply: string, hasExtractedText: boolean): boolean {
  if (!hasExtractedText || !reply.trim()) {
    return false;
  }

  const normalized = reply.toLowerCase();
  const asksForUploadAgain =
    normalized.includes("please upload") ||
    normalized.includes("upload your resume") ||
    normalized.includes("try uploading") ||
    normalized.includes("upload again") ||
    normalized.includes("ensure that you upload") ||
    normalized.includes("please attach") ||
    normalized.includes("attach the file") ||
    normalized.includes("haven't uploaded") ||
    normalized.includes("have not uploaded");
  const mentionsAttachmentContext =
    normalized.includes("resume") ||
    normalized.includes("upload") ||
    normalized.includes("file") ||
    normalized.includes("attachment");

  return asksForUploadAgain && mentionsAttachmentContext;
}

function stripBackendArtifacts(reply: string): string {
  return reply
    .replace(/\{'internal server error'\}/gi, "")
    .replace(/internal server error/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractAssistantTextFromEventStream(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("data:"));

  if (lines.length === 0) {
    return raw.trim();
  }

  const chunks: string[] = [];
  for (const line of lines) {
    const data = line.replace(/^data:\s?/, "");
    if (!data || data === "[DONE]") continue;
    try {
      const parsed = JSON.parse(data) as Record<string, unknown>;
      const nestedData =
        parsed.data && typeof parsed.data === "object"
          ? (parsed.data as Record<string, unknown>)
          : undefined;
      const text =
        (nestedData && typeof nestedData.content === "string" && nestedData.content) ||
        (nestedData && typeof nestedData.output === "string" && nestedData.output) ||
        (typeof parsed.output === "string" && parsed.output) ||
        (typeof parsed.response === "string" && parsed.response) ||
        (typeof parsed.message === "string" && parsed.message);
      if (text && text !== "__end__") {
        chunks.push(text);
      }
    } catch {
      chunks.push(data);
    }
  }

  return chunks.join("").trim() || raw.trim();
}

function extractAssistantText(payload: AssistantApiResponse): string {
  if (typeof payload.output === "string" && payload.output.trim()) {
    return payload.output;
  }
  if (typeof payload.response === "string" && payload.response.trim()) {
    return payload.response;
  }
  if (typeof payload.message === "string" && payload.message.trim()) {
    return payload.message;
  }
  return JSON.stringify(payload, null, 2);
}

export async function POST(request: Request) {
  const apiKey = process.env.AGENTX_API_KEY;
  const accessToken = process.env.AGENTX_ACCESS_TOKEN;
  const idToken = process.env.AGENTX_ID_TOKEN;
  const upstreamUrl = process.env.AGENTX_API_URL?.trim() || DEFAULT_AGENTX_URL;

  if (!apiKey && !(accessToken && idToken)) {
    return NextResponse.json(
      {
        error:
          "Missing auth configuration. Set AGENTX_ACCESS_TOKEN + AGENTX_ID_TOKEN, or AGENTX_API_KEY.",
      },
      { status: 500 },
    );
  }

  try {
    const body = (await request.json()) as {
      assistantId?: string;
      projectName?: string;
      message?: string;
      sessionId?: string;
      attachments?: Array<{
        name?: string;
        size?: number;
        type?: string;
        text?: string;
        extractionError?: string;
        base64?: string;
      }>;
    };

    if (!body.assistantId || !body.message) {
      return NextResponse.json(
        { error: "assistantId and message are required." },
        { status: 400 },
      );
    }

    const normalizedAttachments: NormalizedAttachment[] = Array.isArray(body.attachments)
      ? await Promise.all(
          body.attachments
            .filter((file) => typeof file?.name === "string")
            .map(async (file) => {
              let extractedText = typeof file.text === "string" ? file.text : undefined;
              let extractionError =
                typeof file.extractionError === "string" ? file.extractionError : undefined;

              if ((!extractedText || !extractedText.trim()) && file.base64 && isPdfAttachment(file)) {
                try {
                  extractedText = await extractPdfTextFromBase64(file.base64);
                  if (!extractedText.trim()) {
                    extractionError = "PDF contains no extractable text.";
                  } else {
                    extractionError = undefined;
                  }
                } catch (error) {
                  const reason =
                    error instanceof Error && error.message
                      ? `Server-side PDF extraction failed: ${error.message}`
                      : "Server-side PDF extraction failed.";
                  extractionError = extractionError ?? reason;
                }
              }

              return {
                name: file.name ?? "uploaded-file",
                size: typeof file.size === "number" ? file.size : undefined,
                type: typeof file.type === "string" ? file.type : undefined,
                text: extractedText,
                extraction_error: extractionError,
              };
            }),
        )
      : [];

    const upstreamPayload = {
      assistant_id: body.assistantId,
      project_name: body.projectName ?? "hgs_joanna_assistant",
      session_id: body.sessionId ?? crypto.randomUUID(),
      message: composeMessageWithAttachmentText(body.message, normalizedAttachments),
      attachments: normalizedAttachments.length > 0 ? normalizedAttachments : undefined,
    };

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (accessToken && idToken) {
      headers.Authorization = `Bearer ${accessToken}`;
      headers.idtoken = idToken;
    } else if (apiKey) {
      headers["x-api-key"] = apiKey;
    }

    const upstreamResponse = await fetch(upstreamUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamPayload),
      cache: "no-store",
    });

    if (!upstreamResponse.ok) {
      const raw = await upstreamResponse.text();
      return NextResponse.json(
        {
          error: `Upstream API error (${upstreamResponse.status}).`,
          detail: raw,
          upstreamUrl,
        },
        { status: upstreamResponse.status },
      );
    }

    const contentType = upstreamResponse.headers.get("content-type") ?? "";
    const raw = await upstreamResponse.text();
    let result: AssistantApiResponse = {};

    if (contentType.includes("application/json")) {
      result = JSON.parse(raw) as AssistantApiResponse;
    } else if (contentType.includes("text/event-stream") || raw.includes("event:")) {
      result = { output: extractAssistantTextFromEventStream(raw), raw };
    } else {
      try {
        result = JSON.parse(raw) as AssistantApiResponse;
      } catch {
        result = { output: raw };
      }
    }

    const hasExtractedText = normalizedAttachments.some(
      (attachment) => typeof attachment.text === "string" && attachment.text.trim().length > 0,
    );
    const cleanedReply = stripBackendArtifacts(
      cleanFalseFileProcessingWarnings(extractAssistantText(result), hasExtractedText),
    );
    const assistantReply = shouldReplaceUploadFailureReply(cleanedReply, hasExtractedText)
      ? "I received your resume text successfully and can continue without re-uploading. Please share your preferred role/title, and I will suggest matching opportunities."
      : cleanedReply;

    return NextResponse.json({
      raw: result,
      assistantReply,
      sessionId: upstreamPayload.session_id,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
