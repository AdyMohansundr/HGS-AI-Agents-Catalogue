"use client";

import { ChangeEvent, FormEvent, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bot,
  CalendarDays,
  CircleUserRound,
  Paperclip,
  HeartPulse,
  Landmark,
  LucideIcon,
  Phone,
  Plane,
  Send,
  ShoppingBag,
  Sparkles,
  X,
  User,
} from "lucide-react";
import {
  AssistantProfile,
  AssistantToolSettings,
  assistantsByCategory,
  ChatMessage,
  joannaAssistant,
  SolutionCategory,
  solution,
  solutionCategories,
} from "@/lib/config";

const categoryIcons: Record<string, LucideIcon> = {
  "financial-services": Landmark,
  logistics: Plane,
  "human-relation": CalendarDays,
  medical: HeartPulse,
  "data-analysis": BarChart3,
  retail: ShoppingBag,
};

function nowTimestamp() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildWelcomeMessage(assistantName: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: `Hi, I am ${assistantName}. How can I help you today?`,
    createdAt: nowTimestamp(),
  };
}

const MAX_ATTACHMENT_TEXT_CHARS = 15000;

type TextAttachmentPayload = {
  name: string;
  size: number;
  type: string;
  text?: string;
  extractionError?: string;
  base64?: string;
};

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    disableWorker: true,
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

async function extractFileAsText(file: File): Promise<TextAttachmentPayload> {
  const contentType = file.type || "application/octet-stream";
  const lowerName = file.name.toLowerCase();
  const isPdf = contentType === "application/pdf" || lowerName.endsWith(".pdf");
  const isTextLike =
    contentType.startsWith("text/") ||
    contentType.includes("json") ||
    contentType.includes("xml") ||
    contentType.includes("javascript") ||
    contentType.includes("csv") ||
    contentType.includes("markdown") ||
    /\.(txt|md|csv|json|xml|html|css|js|ts|tsx|py|java|go|rs|sql|yml|yaml)$/i.test(lowerName);

  if (!isTextLike && !isPdf) {
    return {
      name: file.name,
      size: file.size,
      type: contentType,
      extractionError: "Unsupported file type for text extraction.",
    };
  }

  try {
    const rawText = isPdf ? await extractPdfText(file) : await file.text();
    const normalized = rawText.replace(/\u0000/g, "");
    const trimmed = normalized.trim();

    if (!trimmed) {
      const pdfFallbackBase64 = isPdf ? arrayBufferToBase64(await file.arrayBuffer()) : undefined;
      return {
        name: file.name,
        size: file.size,
        type: contentType,
        extractionError: "File is empty or contains no readable text.",
        base64: pdfFallbackBase64,
      };
    }

    const text =
      normalized.length > MAX_ATTACHMENT_TEXT_CHARS
        ? `${normalized.slice(0, MAX_ATTACHMENT_TEXT_CHARS)}\n...[truncated]`
        : normalized;

    return {
      name: file.name,
      size: file.size,
      type: contentType,
      text,
    };
  } catch {
    const pdfFallbackBase64 = isPdf ? arrayBufferToBase64(await file.arrayBuffer()) : undefined;
    return {
      name: file.name,
      size: file.size,
      type: contentType,
      extractionError: "Failed to read file content.",
      base64: pdfFallbackBase64,
    };
  }
}

export default function Home() {
  const [view, setView] = useState<"solutions" | "assistants" | "chat">("solutions");
  const [input, setInput] = useState("");
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [selectedSolution, setSelectedSolution] = useState<SolutionCategory>(solution);
  const [selectedAssistant, setSelectedAssistant] = useState<AssistantProfile>(joannaAssistant);
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildWelcomeMessage(joannaAssistant.name),
  ]);
  const [assistantToolToggles, setAssistantToolToggles] = useState<
    Record<string, AssistantToolSettings>
  >({});
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentTools = assistantToolToggles[selectedAssistant.id] ?? {
    fileUploadEnabled: false,
  };
  const canSend = useMemo(() => {
    const hasText = input.trim().length > 0;
    const hasFiles = currentTools.fileUploadEnabled && pendingFiles.length > 0;
    return (hasText || hasFiles) && !isLoading;
  }, [currentTools.fileUploadEnabled, input, isLoading, pendingFiles.length]);
  const assistantsForSelectedSolution = useMemo(
    () => assistantsByCategory[selectedSolution.id] ?? [],
    [selectedSolution.id],
  );

  function openAssistantsForCategory(category: SolutionCategory) {
    const categoryAssistants = assistantsByCategory[category.id] ?? [];
    const firstEnabledAssistant = categoryAssistants.find((assistant) => assistant.enabled);
    setSelectedSolution(category);
    if (firstEnabledAssistant) {
      setSelectedAssistant(firstEnabledAssistant);
    }
    setView("assistants");
  }

  function toggleAssistantTool(tool: keyof AssistantToolSettings) {
    setAssistantToolToggles((prev) => {
      const current = prev[selectedAssistant.id] ?? { fileUploadEnabled: false };
      return {
        ...prev,
        [selectedAssistant.id]: {
          ...current,
          [tool]: !current[tool],
        },
      };
    });
    if (tool === "fileUploadEnabled") {
      setPendingFiles([]);
    }
  }

  function onFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files ? Array.from(event.target.files) : [];
    if (selected.length === 0) return;
    setPendingFiles((prev) => {
      const existingKeys = new Set(prev.map((file) => `${file.name}-${file.size}`));
      const toAdd = selected.filter(
        (file) => !existingKeys.has(`${file.name}-${file.size}`),
      );
      return [...prev, ...toAdd];
    });
    event.target.value = "";
  }

  function removePendingFile(indexToRemove: number) {
    setPendingFiles((prev) => prev.filter((_, index) => index !== indexToRemove));
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const text = input.trim();
    const attachmentsMeta =
      currentTools.fileUploadEnabled && pendingFiles.length > 0
        ? pendingFiles.map((file) => ({
            name: file.name,
            size: file.size,
            type: file.type || "application/octet-stream",
          }))
        : [];
    if ((!text && attachmentsMeta.length === 0) || isLoading) return;

    setInput("");
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: [
        text || "Please review the attached file(s).",
        attachmentsMeta.length > 0
          ? `\n\nAttached files:\n${attachmentsMeta.map((file) => `- ${file.name}`).join("\n")}`
          : "",
      ]
        .join("")
        .trim(),
      createdAt: nowTimestamp(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsLoading(true);

    try {
      const extractedAttachments =
        currentTools.fileUploadEnabled && pendingFiles.length > 0
          ? await Promise.all(pendingFiles.map((file) => extractFileAsText(file)))
          : [];

      if (currentTools.fileUploadEnabled && pendingFiles.length > 0) {
        const hasExtractedText = extractedAttachments.some(
          (file) => typeof file.text === "string" && file.text.trim().length > 0,
        );
        const hasPdfFallbackPayload = extractedAttachments.some((file) => {
          const lowerName = file.name.toLowerCase();
          const type = file.type || "";
          const isPdf = type === "application/pdf" || lowerName.endsWith(".pdf");
          return isPdf && typeof file.base64 === "string" && file.base64.trim().length > 0;
        });

        if (!hasExtractedText && !hasPdfFallbackPayload) {
          setMessages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              role: "assistant",
              content:
                "I could not extract readable text from the uploaded file(s). Please try a text-based PDF/DOCX or paste the resume text directly.",
              createdAt: nowTimestamp(),
            },
          ]);
          setIsLoading(false);
          return;
        }
      }

      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assistantId: selectedAssistant.id,
          projectName: selectedAssistant.projectName,
          sessionId,
          message: text || "Please review the attached file(s).",
          attachments: extractedAttachments,
        }),
      });

      const data = (await response.json()) as {
        assistantReply?: string;
        error?: string;
        detail?: string;
        upstreamUrl?: string;
      };

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          (data.assistantReply ??
            [
              data.error,
              data.upstreamUrl ? `Upstream: ${data.upstreamUrl}` : undefined,
              data.detail ? `Detail: ${data.detail}` : undefined,
            ]
              .filter(Boolean)
              .join("\n")) || "No response returned from assistant API.",
        createdAt: nowTimestamp(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setPendingFiles([]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Request failed. Please verify AGENTX_API_KEY and try again.",
          createdAt: nowTimestamp(),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  if (view === "solutions") {
    return (
      <main className="flex min-h-screen flex-col bg-gray-100 text-gray-800">
        <header className="flex items-center justify-between bg-white p-5 text-lg font-semibold shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2A3B8F] text-white">
              <Sparkles size={16} />
            </div>
            <div>
              HGS Digital <span className="text-gray-500">Assistants</span>
            </div>
          </div>
          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
            API-driven
          </span>
        </header>

        <section className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-5xl">
            <h1 className="mb-6 text-center text-3xl font-bold">Select Category</h1>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {solutionCategories.map((category) => {
                const Icon = categoryIcons[category.id] ?? Bot;
                const hasAssistants = (assistantsByCategory[category.id]?.length ?? 0) > 0;
                const cardClassName = `agent-card appear w-full overflow-hidden rounded-xl bg-white text-left shadow-md ${
                  hasAssistants
                    ? "cursor-pointer hover:-translate-y-1 hover:scale-[1.01] hover:shadow-xl"
                    : "cursor-not-allowed opacity-95"
                }`;

                if (hasAssistants) {
                  return (
                    <button
                      key={category.id}
                      className={cardClassName}
                      onClick={() => openAssistantsForCategory(category)}
                    >
                      <div className="h-2 w-full" style={{ backgroundColor: category.color }} />
                      <div className="p-6">
                        <div className="mb-4 inline-flex rounded-full bg-gray-100 p-3">
                          <Icon size={22} color={category.color} />
                        </div>
                        <h2
                          className="mb-2 text-2xl font-semibold"
                          style={{ color: category.color }}
                        >
                          {category.name}
                        </h2>
                        <p className="text-sm font-medium text-gray-500">
                          {category.description}
                        </p>
                        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-xs text-green-700">
                          <Phone size={12} />
                          API Session Ready
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <div key={category.id} className={cardClassName}>
                    <div className="h-2 w-full" style={{ backgroundColor: category.color }} />
                    <div className="p-6">
                      <div className="mb-4 inline-flex rounded-full bg-gray-100 p-3">
                        <Icon size={22} color={category.color} />
                      </div>
                      <h2
                        className="mb-2 text-2xl font-semibold"
                        style={{ color: category.color }}
                      >
                        {category.name}
                      </h2>
                      <p className="text-sm font-medium text-gray-500">{category.description}</p>
                      <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                        <Phone size={12} />
                        Coming Soon
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (view === "assistants") {
    const accentColor = selectedSolution.color;
    const assistantIconColor = selectedSolution.id === "human-relation" ? "#6BAFC0" : "#C84545";

    return (
      <main className="flex min-h-screen flex-col bg-gray-100 text-gray-800">
        <header className="flex items-center justify-between bg-white p-5 text-lg font-semibold shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#2A3B8F] text-white">
              <Sparkles size={16} />
            </div>
            <div>
              HGS Digital <span className="text-gray-500">Assistants</span>
            </div>
          </div>
          <button
            onClick={() => setView("solutions")}
            className="rounded-lg bg-black px-4 py-2 text-sm text-white hover:bg-gray-900"
          >
            Show Digital Solutions
          </button>
        </header>

        <section className="flex flex-1 items-center justify-center p-6">
          <div className="w-full max-w-6xl">
            <h1 className="mb-6 text-center text-3xl font-bold">Select AI Assistant</h1>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {assistantsForSelectedSolution.map((assistant) => {
                const cardClassName = `agent-card appear w-full overflow-hidden rounded-xl bg-white text-left shadow-md ${
                  assistant.enabled
                    ? "cursor-pointer hover:-translate-y-1 hover:scale-[1.01] hover:shadow-xl"
                    : "cursor-not-allowed opacity-95"
                }`;

                if (assistant.enabled) {
                  return (
                    <button
                      key={assistant.id}
                      className={cardClassName}
                      onClick={() => {
                        setSelectedAssistant(assistant);
                        setSessionId(crypto.randomUUID());
                        setInput("");
                        setPendingFiles([]);
                        setMessages([buildWelcomeMessage(assistant.name)]);
                        setView("chat");
                      }}
                    >
                      <div className="h-2 w-full" style={{ backgroundColor: accentColor }} />
                      <div className="p-6">
                        <div className="mb-4 inline-flex rounded-full bg-gray-100 p-3">
                          <CircleUserRound size={22} color={assistantIconColor} />
                        </div>
                        <h2 className="mb-2 text-2xl font-semibold" style={{ color: accentColor }}>
                          {assistant.name}
                        </h2>
                        <p className="text-sm font-medium text-gray-500">{assistant.shortDescription}</p>
                        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-green-50 px-3 py-1 text-xs text-green-700">
                          <Phone size={12} />
                          API Session Ready
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <div key={assistant.id} className={cardClassName}>
                    <div className="h-2 w-full" style={{ backgroundColor: accentColor }} />
                    <div className="p-6">
                      <div className="mb-4 inline-flex rounded-full bg-gray-100 p-3">
                        <CircleUserRound size={22} color={assistantIconColor} />
                      </div>
                      <h2 className="mb-2 text-2xl font-semibold" style={{ color: accentColor }}>
                        {assistant.name}
                      </h2>
                      <p className="text-sm font-medium text-gray-500">{assistant.shortDescription}</p>
                      <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-500">
                        <Phone size={12} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-gray-100 text-gray-800">
      <header className="flex items-center justify-between bg-white p-5 text-lg font-semibold shadow-sm">
        <div className="flex items-center gap-3">
          <div className="text-[#2A3B8F]">
            <Bot size={20} />
          </div>
          <div>
            {selectedSolution.name} <span className="text-gray-500">/ {selectedAssistant.name}</span>
          </div>
        </div>
        <button
          onClick={() => setView("assistants")}
          className="rounded-lg bg-black px-4 py-2 text-sm text-white hover:bg-gray-900"
        >
          Back to Assistants
        </button>
      </header>

      <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-4 md:flex-row">
        <div className="relative min-h-[220px] overflow-hidden rounded-xl bg-white p-6 shadow-sm md:w-1/3">
          <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#2A3B8F]/20 blur-3xl" />
          <div className="absolute bottom-0 right-0 h-48 w-48 rounded-full bg-cyan-400/20 blur-3xl" />
          <div className="relative z-10 flex h-full flex-col items-center justify-center gap-4">
            <div className="rounded-full bg-[#2A3B8F] p-4 text-white shadow-lg">
              <Bot size={30} />
            </div>
            <h2 className="text-3xl font-bold text-[#2A3B8F]">{selectedAssistant.name}</h2>
            <p className="text-center text-sm text-gray-600">{selectedAssistant.shortDescription}</p>
            <div className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs text-green-700">
              <Phone size={14} />
              API Session Ready
            </div>
            <button
              type="button"
              onClick={() => toggleAssistantTool("fileUploadEnabled")}
              className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs ${
                currentTools.fileUploadEnabled
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-gray-100 text-gray-600"
              }`}
            >
              <Paperclip size={12} />
              File Upload Tool: {currentTools.fileUploadEnabled ? "On" : "Off"}
            </button>
          </div>
        </div>

        <div className="flex min-h-[65vh] flex-1 flex-col rounded-xl bg-white shadow-sm">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex flex-col ${message.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-2xl rounded-xl p-3 ${
                    message.role === "user"
                      ? "bg-gray-900 text-gray-100"
                      : "bg-gray-100 text-gray-900"
                  }`}
                >
                  <div
                    className={`mb-1 text-xs font-mono ${
                      message.role === "user" ? "text-gray-400" : "text-gray-500"
                    }`}
                  >
                    {message.role === "user" ? (
                      <User size={12} className="inline" />
                    ) : (
                      selectedAssistant.name
                    )}{" "}
                    - {message.createdAt}
                  </div>
                  <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                </div>
              </div>
            ))}

            {isLoading ? (
              <div className="text-sm text-gray-500">{selectedAssistant.name} is thinking...</div>
            ) : null}
          </div>

          <form onSubmit={sendMessage} className="border-t border-gray-200 p-4">
            {currentTools.fileUploadEnabled ? (
              <div className="mb-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={onFilesSelected}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Paperclip size={14} />
                    Upload Files
                  </button>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
                    {pendingFiles.length} {pendingFiles.length === 1 ? "file" : "files"} selected
                  </span>
                </div>
                {pendingFiles.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {pendingFiles.map((file, index) => (
                      <span
                        key={`${file.name}-${file.size}-${index}`}
                        className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700"
                      >
                        {file.name}
                        <button
                          type="button"
                          onClick={() => removePendingFile(index)}
                          className="text-gray-500 hover:text-gray-700"
                          aria-label={`Remove ${file.name}`}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={`Type your question for ${selectedAssistant.name}...`}
              className="flex-1 rounded-lg px-4 py-2 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!canSend}
              className="rounded-full bg-gray-900 p-2 text-white disabled:opacity-50"
            >
              <Send size={18} />
            </button>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}
