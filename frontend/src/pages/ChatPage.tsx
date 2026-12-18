import { FormEvent, KeyboardEvent, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  chatOnce,
  createConversation,
  getHealth,
  getConversation,
  getModelRecommendations,
  getModels,
  getModelStatus,
  getSystem,
  streamChat,
} from "../services/api";
import type { ResearchSource } from "../services/api";
import type { ChatMessage, ModelInfo, TaskType } from "../types/api";
import { useEffect } from "react";
import { useUiSettings } from "../lib/uiSettings";

type UiMessage = ChatMessage & { id: string; sources?: ResearchSource[] };
type VoiceMode = "wake" | "direct" | null;

type SystemSnapshot = {
  cpu: string;
  gpu: string;
  ram: string;
  ready: boolean;
};

const QUICK_PROMPTS = [
  "Write a clear message from my rough notes.",
  "Plan my week with a realistic task schedule.",
  "Summarize this file in plain language.",
  "Generate image ideas and prompts for this concept.",
  "Analyze this document and list key actions.",
  "Compare model options for my device and use case.",
];

const EVERYONE_FLOWS = [
  {
    title: "Write Better",
    description: "Draft messages, posts, and documents with the right tone.",
    prompt: "Help me draft a clear and friendly message from these notes:",
  },
  {
    title: "Analyze Files",
    description: "Break down PDFs, notes, and text files into useful summaries.",
    prompt: "Analyze this file and give me a simple summary and next steps:",
  },
  {
    title: "Image Ideas",
    description: "Generate creative image concepts and prompt recipes.",
    prompt: "Create 10 image generation prompts for this idea:",
  },
  {
    title: "Research",
    description: "Scan online information and return concise findings.",
    prompt: "Research this topic and give me a beginner-friendly breakdown:",
  },
];

const TASK_PROFILES: Array<{ value: TaskType; label: string; description: string }> = [
  { value: "GENERAL", label: "Everyday Help", description: "Writing, planning, and regular AI help." },
  { value: "FAST", label: "Quick Replies", description: "Short answers and faster turnaround." },
  { value: "REASONING", label: "Deep Thinking", description: "Harder logic, analysis, and step-by-step reasoning." },
  { value: "CODING", label: "Code Assistant", description: "Programming help, debugging, and technical tasks." },
  { value: "VISION", label: "Images & Visual", description: "Image understanding and visual interpretation." },
  { value: "EMBEDDING", label: "Search & Retrieval", description: "Knowledge lookup and document retrieval tasks." },
];

export function ChatPage() {
  const navigate = useNavigate();
  const { conversationId: conversationParam } = useParams<{ conversationId: string }>();
  const [conversationId, setConversationId] = useState<number | undefined>(undefined);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [localModelIds, setLocalModelIds] = useState<string[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>("auto");
  const [chatReady, setChatReady] = useState(false);
  const [readinessMessage, setReadinessMessage] = useState("Checking local AI runtime...");
  const [systemSnapshot, setSystemSnapshot] = useState<SystemSnapshot>({
    cpu: "Unknown",
    gpu: "Unknown",
    ram: "Unknown",
    ready: false,
  });
  const [recommendedModelId, setRecommendedModelId] = useState<string>("");
  const [suggestedModelNames, setSuggestedModelNames] = useState<string[]>([]);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Please select a microphone in Settings to use voice.");
  const logRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceModeRef = useRef<VoiceMode>(null);
  const shouldResumeWakeRef = useRef(false);
  const shouldResumeDirectRef = useRef(false);
  const voiceSessionRef = useRef(0);
  const { settings, updateSettings } = useUiSettings();
  const activeTaskProfile = TASK_PROFILES.find((profile) => profile.value === settings.defaultTaskType);

  function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
    if (typeof window === "undefined") {
      return null;
    }
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function stopVoiceListening(manual = true) {
    voiceSessionRef.current += 1;
    shouldResumeWakeRef.current = false;
    shouldResumeDirectRef.current = false;
    if (manual) {
      voiceModeRef.current = null;
    }
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.stop();
      recognitionRef.current = null;
    }
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current = null;
    setVoiceListening(false);
  }

  async function startVoiceListening(mode: Exclude<VoiceMode, null>) {
    const sessionId = voiceSessionRef.current + 1;
    voiceSessionRef.current = sessionId;
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor || !settings.voiceEnabled) {
      setVoiceStatus("Voice input is unavailable on this device.");
      return;
    }

    if (!settings.voiceInputDeviceId) {
      setVoiceStatus("Pick a microphone in Settings before using voice.");
      return;
    }

    if (settings.voiceInputDeviceId && !navigator.mediaDevices?.getUserMedia) {
      setVoiceStatus("Microphone selection is unavailable on this device.");
      return;
    }

    let selectedStream: MediaStream | null = null;
    if (settings.voiceInputDeviceId) {
      try {
        selectedStream = await navigator.mediaDevices.getUserMedia({
          audio: { deviceId: { exact: settings.voiceInputDeviceId } },
        });
      } catch {
        setVoiceStatus("The selected microphone is unavailable. Choose another microphone in Settings.");
        return;
      }
      if (sessionId !== voiceSessionRef.current) {
        selectedStream.getTracks().forEach((track) => track.stop());
        return;
      }
    }

    const existing = recognitionRef.current;
    if (existing) {
      shouldResumeWakeRef.current = false;
      existing.stop();
    }
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current = selectedStream;

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "en-US";
    recognition.interimResults = mode === "direct";
    recognition.continuous = true;
    voiceModeRef.current = mode;
    shouldResumeWakeRef.current = mode === "wake";
    shouldResumeDirectRef.current = mode === "direct";

    recognition.onstart = () => {
      if (sessionId !== voiceSessionRef.current) {
        recognition.stop();
        return;
      }
      setVoiceListening(true);
      setVoiceStatus(mode === "wake" ? 'Listening for “Hi Jae”…' : "Listening for your voice...");
    };

    recognition.onresult = (event) => {
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript?.trim();
        if (!transcript) {
          continue;
        }

        if (mode === "wake") {
          const match = transcript.toLowerCase().match(/\bhi\s+jae\b[\s,:-]*(.*)/i);
          if (result.isFinal && match) {
            const afterWake = match[1]?.trim() || "";
            setVoiceStatus("Wake phrase heard. Speak now.");
            stopVoiceListening(false);
            voiceModeRef.current = null;
            if (afterWake) {
              setInput((prev) => `${prev}${prev ? " " : ""}${afterWake}`.trim());
            }
            window.setTimeout(() => void startVoiceListening("direct"), 120);
            return;
          }
          continue;
        }

        if (result.isFinal) {
          setInput((prev) => `${prev}${prev ? " " : ""}${transcript}`.trim());
          setVoiceStatus("Voice captured. You can keep speaking or send the message.");
        } else {
          interimText = transcript;
        }
      }

      if (interimText) {
        setVoiceStatus(`Listening: ${interimText}`);
      }
    };

    recognition.onerror = (event) => {
      if (sessionId !== voiceSessionRef.current) {
        return;
      }
      if (event.error === "no-speech") {
        setVoiceStatus("Listening for your voice...");
        return;
      }
      setVoiceStatus("Voice input hit an issue. Try the button again.");
      setVoiceListening(false);
      recognitionRef.current = null;
      shouldResumeWakeRef.current = false;
      shouldResumeDirectRef.current = false;
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      voiceStreamRef.current = null;
    };

    recognition.onend = () => {
      if (sessionId !== voiceSessionRef.current) {
        return;
      }
      const shouldResumeWake = shouldResumeWakeRef.current && settings.voiceEnabled && settings.voiceWakePhraseEnabled && chatReady;
      const shouldResumeDirect = shouldResumeDirectRef.current && settings.voiceEnabled && chatReady;
      setVoiceListening(false);
      recognitionRef.current = null;
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      voiceStreamRef.current = null;
      if (shouldResumeWake) {
        window.setTimeout(() => void startVoiceListening("wake"), 250);
        return;
      }
      if (shouldResumeDirect) {
        window.setTimeout(() => void startVoiceListening("direct"), 250);
        return;
      }
      if (voiceModeRef.current === "direct") {
        setVoiceStatus("Voice stopped. Review your message or tap the mic again.");
      } else if (settings.voiceEnabled && settings.voiceWakePhraseEnabled && chatReady) {
        setVoiceStatus('Wake phrase listening is armed for “Hi Jae”.');
      } else {
        setVoiceStatus("Voice is off.");
      }
      voiceModeRef.current = null;
    };

    recognitionRef.current = recognition;
    const selectedTrack = selectedStream?.getAudioTracks()[0];
    try {
      recognition.start(selectedTrack);
    } catch {
      voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
      voiceStreamRef.current = null;
      try {
        recognition.start();
      } catch {
        if (sessionId === voiceSessionRef.current) {
          recognitionRef.current = null;
          setVoiceStatus("Voice input could not start. Check microphone permission and try again.");
        }
      }
    }
  }

  useEffect(() => {
    setVoiceSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const [availableModels, statusRes, healthRes] = await Promise.all([
          settings.showChatModelPicker
            ? getModels().then((res) => (res.data.models as ModelInfo[]) || [])
            : Promise.resolve([] as ModelInfo[]),
          getModelStatus(),
          getHealth(),
        ]);

        if (cancelled) {
          return;
        }

        setModels(availableModels);

        const local = ((statusRes.data.models as Array<{ id: string; exists: boolean }>) || [])
          .filter((m) => m.exists)
          .map((m) => m.id);
        setLocalModelIds(local);

        const inference = (healthRes.data.inference || {}) as { ok?: boolean; message?: string };
        if (local.length === 0) {
          setChatReady(false);
          setReadinessMessage("Install at least one local model in Models before starting a chat.");
        } else if (!inference.ok) {
          setChatReady(false);
          setReadinessMessage(`Local AI runtime is offline: ${inference.message || "provider unavailable"}.`);
        } else {
          setChatReady(true);
          setReadinessMessage("Local AI runtime is ready.");
        }

        const [systemRes, recommendationsRes] = await Promise.allSettled([
          getSystem(),
          getModelRecommendations(settings.defaultTaskType),
        ]);

        if (cancelled) {
          return;
        }

        if (systemRes.status === "fulfilled") {
          const systemData = systemRes.value.data as Record<string, unknown>;
          const hardware = (systemData.hardware as Record<string, unknown>) || {};
          const cpu = (hardware.cpu as Record<string, unknown>) || {};
          const gpus = (hardware.gpus as Array<Record<string, unknown>>) || [];
          const primaryGpu = gpus[0] || null;
          const gpuLabel = primaryGpu
            ? `${String(primaryGpu.vendor || "GPU")} ${String(primaryGpu.model || "Unknown")}`
            : "No discrete GPU";

          setSystemSnapshot({
            cpu: String(cpu.model || "Unknown CPU"),
            gpu: gpuLabel,
            ram: `${String(hardware.total_ram_gb || "?")} GB`,
            ready: Boolean(inference.ok),
          });
        }

        if (recommendationsRes.status === "fulfilled") {
          const compatible = recommendationsRes.value.data.compatible_models || [];
          setRecommendedModelId(recommendationsRes.value.data.selected_model_id || "");
          setSuggestedModelNames(compatible.slice(0, 5).map((m) => m.name));
        } else {
          setRecommendedModelId("");
          setSuggestedModelNames([]);
        }
      } catch {
        if (cancelled) {
          return;
        }
        setModels([]);
        setLocalModelIds([]);
        setChatReady(false);
        setReadinessMessage("Unable to verify local AI runtime status.");
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [settings.defaultTaskType, settings.showChatModelPicker]);

  useEffect(() => {
    setSelectedModelId(settings.preferredModelId || "auto");
  }, [settings.preferredModelId]);

  useEffect(() => {
    if (!conversationParam) {
      return;
    }

    const id = Number(conversationParam);
    if (!Number.isInteger(id) || id <= 0) {
      setVoiceStatus("That conversation could not be opened.");
      return;
    }

    let cancelled = false;
    getConversation(id)
      .then((response) => {
        if (cancelled) {
          return;
        }
        setConversationId(response.data.conversation.id);
        setMessages(
          response.data.messages.map((message) => ({
            id: String(message.id),
            role: message.role,
            content: message.content,
          }))
        );
      })
      .catch(() => {
        if (!cancelled) {
          setMessages([]);
          setVoiceStatus("That conversation could not be opened.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [conversationParam]);

  useEffect(() => {
    const log = logRef.current;
    if (!log) {
      return;
    }
    log.scrollTop = log.scrollHeight;
  }, [messages, streaming]);

  useEffect(() => {
    if (!voiceSupported) {
      setVoiceStatus("Please select a microphone in Settings to use voice.");
      return;
    }

    if (!settings.voiceEnabled) {
      stopVoiceListening();
      setVoiceStatus("Voice is turned off in Settings.");
      return;
    }

    if (!settings.voiceInputDeviceId) {
      stopVoiceListening(false);
      setVoiceStatus("Pick a microphone in Settings before using voice.");
      return;
    }

    if (!chatReady || streaming) {
      stopVoiceListening(false);
      setVoiceStatus(chatReady ? "Voice waits until the response is finished." : readinessMessage);
      return;
    }

    if (!settings.voiceWakePhraseEnabled && voiceModeRef.current === "wake") {
      stopVoiceListening();
      setVoiceStatus("Wake phrase listening is off.");
    }
  }, [chatReady, readinessMessage, settings.voiceEnabled, settings.voiceWakePhraseEnabled, streaming, voiceListening, voiceSupported]);

  useEffect(() => () => stopVoiceListening(), []);

  async function ensureConversation(): Promise<number> {
    if (conversationId) {
      return conversationId;
    }
    const created = await createConversation();
    const id = created.data.conversation_id;
    setConversationId(id);
    return id;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || streaming || !chatReady) {
      return;
    }
    const userMessage: UiMessage = { id: crypto.randomUUID(), role: "user", content: text };
    const assistantMessageId = crypto.randomUUID();

    setMessages((prev) => [...prev, userMessage, { id: assistantMessageId, role: "assistant", content: "" }]);
    setInput("");
    setStreaming(true);

    try {
      const cid = await ensureConversation();
      const payloadMessages: ChatMessage[] = [...messages, userMessage].map((m) => ({
        role: m.role,
        content: m.content,
      }));

      streamChat(
        {
          conversation_id: cid,
          messages: payloadMessages,
          task_type: settings.defaultTaskType,
          model_id: selectedModelId !== "auto" ? selectedModelId : undefined,
          internet_research: settings.internetResearchEnabled,
        },
        {
          onToken(token) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMessageId ? { ...m, content: m.content + token } : m))
            );
          },
          onDone(done) {
            setConversationId(done.conversation_id);
            if (done.sources.length) {
              setMessages((previous) =>
                previous.map((message) =>
                  message.id === assistantMessageId ? { ...message, sources: done.sources } : message
                )
              );
            }
            setStreaming(false);
          },
          onError() {
            chatOnce({
              conversation_id: cid,
              messages: payloadMessages,
              task_type: settings.defaultTaskType,
              model_id: selectedModelId !== "auto" ? selectedModelId : undefined,
              internet_research: settings.internetResearchEnabled,
            })
              .then((res) => {
                const reply = res.data.response || "";
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMessageId ? { ...m, content: reply, sources: res.data.sources || [] } : m
                  )
                );
                setConversationId(res.data.conversation_id);
              })
              .catch((fallbackErr: Error) => {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantMessageId
                      ? { ...m, content: `AI runtime is temporarily unavailable. Details: ${fallbackErr.message}` }
                      : m
                  )
                );
              })
              .finally(() => {
                setStreaming(false);
              });
          },
        }
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to start chat";
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMessageId ? { ...m, content: `Connection error: ${message}` } : m))
      );
      setStreaming(false);
    }
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const form = event.currentTarget.form;
      if (form) {
        form.requestSubmit();
      }
    }
  }

  function onVoiceButtonClick() {
    if (!voiceSupported || !settings.voiceEnabled || !chatReady) {
      return;
    }
    inputRef.current?.focus();
    if (voiceModeRef.current === "direct") {
      stopVoiceListening();
      setVoiceStatus("Voice dictation stopped.");
      return;
    }
    void startVoiceListening(settings.voiceWakePhraseEnabled ? "wake" : "direct");
  }

  function startNewConversation() {
    stopVoiceListening();
    setConversationId(undefined);
    setInput("");
    setMessages([]);
  }

  const capabilityNotes: string[] = [];
  if (settings.filesLocalOnly) {
    capabilityNotes.push("Files stay local-only");
  } else {
    capabilityNotes.push("File access mode is not limited to local-only");
  }
  if (settings.internetResearchEnabled) {
    capabilityNotes.push("Internet research is enabled for this prompt");
  } else {
    capabilityNotes.push("Internet research is disabled");
  }
  if (settings.freeModelAccess) {
    capabilityNotes.push("Selected AI models are open and free to use with no API keys required");
  }

  const noModelsReady = localModelIds.length === 0;
  const emptyChatMessage = noModelsReady
    ? "No local model is installed yet. Open Models to download one and start your first chat."
    : "Conversation output appears here once you send a prompt.";

  return (
    <section className="chat-page chat-workspace">
      <header className="conversation-header">
        <div>
          <p className="conversation-eyebrow">JAE</p>
          <h3>{conversationId ? "Conversation" : "New conversation"}</h3>
        </div>
        <button type="button" className="new-chat-button" onClick={startNewConversation} disabled={streaming}>
          New chat
        </button>
      </header>

      <div className={`conversation-scroll${messages.length === 0 ? " conversation-empty" : ""}`} ref={logRef}>
        {messages.length === 0 ? (
          <div className="chat-welcome">
            <p className="conversation-eyebrow">Private local AI</p>
            <h1>How can JAE help?</h1>
            <p>Write, plan, analyze, and research from one focused local workspace.</p>
            {noModelsReady ? (
              <div className="chat-empty-actions">
                <button type="button" className="chat-link-button" onClick={() => navigate("/models")}>Open Models</button>
                <button type="button" className="chat-link-button" onClick={() => navigate("/settings")}>Open Settings</button>
              </div>
            ) : (
              <div className="prompt-grid">
            {EVERYONE_FLOWS.map((flow) => (
              <button
                key={flow.title}
                type="button"
                className="everyday-flow-card"
                onClick={() => {
                  setInput(flow.prompt);
                  if (flow.title === "Research") {
                    updateSettings({ internetResearchEnabled: true });
                  }
                  inputRef.current?.focus();
                }}
                disabled={!chatReady || streaming}
              >
                <strong>{flow.title}</strong>
                <span>{flow.description}</span>
              </button>
            ))}
              </div>
            )}
          </div>
        ) : (
          <div className="message-thread">
            {messages.map((m) => (
              <article key={m.id} className={`msg ${m.role}`}>
                <strong>{m.role === "user" ? "You" : "JAE"}</strong>
                <p>{m.content || (m.role === "assistant" && streaming ? "Thinking..." : "")}</p>
                {m.sources?.length ? (
                  <ol className="research-sources">
                    {m.sources.map((source) => (
                      <li key={source.url}>
                        <a href={source.url} target="_blank" rel="noreferrer">{source.title || source.url}</a>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </div>

      <form className="chat-form" onSubmit={onSubmit}>
        <div className="composer-shell">
          <textarea
              className="chat-input"
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onInputKeyDown}
              placeholder={chatReady ? "Ask JAE anything..." : readinessMessage}
              rows={3}
              disabled={!chatReady || streaming}
            />
            <div className="composer-footer">
              <div className="composer-options">
                <label className="research-toggle">
                  <input
                    type="checkbox"
                    checked={settings.internetResearchEnabled}
                    onChange={(event) => updateSettings({ internetResearchEnabled: event.target.checked })}
                    disabled={streaming}
                  />
                  <span>Research</span>
                </label>
                <select
                  aria-label="Task profile"
                  value={settings.defaultTaskType}
                  onChange={(event) => updateSettings({ defaultTaskType: event.target.value as TaskType })}
                  disabled={streaming}
                >
                  {TASK_PROFILES.map((profile) => <option key={profile.value} value={profile.value}>{profile.label}</option>)}
                </select>
                {settings.showChatModelPicker && (
                  <select aria-label="Model" value={selectedModelId} onChange={(event) => setSelectedModelId(event.target.value)} disabled={streaming}>
                    <option value="auto">Auto model</option>
                    {models.filter((model) => localModelIds.includes(model.id)).map((model) => (
                      <option key={model.id} value={model.id}>{model.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="chat-actions">
              <button
                className={`voice-button${voiceModeRef.current === "direct" ? " voice-button-live" : ""}`}
                type="button"
                onClick={onVoiceButtonClick}
                disabled={!voiceSupported || !chatReady || streaming || noModelsReady}
              >
                {voiceModeRef.current === "direct" ? "Stop Voice" : "Voice"}
              </button>
              <button className="chat-send" type="submit" disabled={!chatReady || streaming}>
                {streaming ? "Generating..." : "Send"}
              </button>
              </div>
            </div>
        </div>
        <p className="muted chat-hint voice-status">{voiceStatus}</p>
        <p className="muted chat-hint">{capabilityNotes.join(". ") + "."}</p>
      </form>
    </section>
  );
}
