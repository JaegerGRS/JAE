import { useEffect, useRef, useState } from "react";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import {
  cancelModelDownloadJob,
  deleteModel,
  getModelDownloadJob,
  getModelRecommendations,
  getModels,
  getModelStatus,
  startModelDownload,
  type ModelDownloadJob,
  type ModelStorageStatus,
} from "../services/api";
import type { ModelInfo, TaskType } from "../types/api";

type StatusRow = {
  id: string;
  exists: boolean;
  size: number;
  partial_size?: number;
  checksum_ok: boolean | null;
  filename?: string;
  managed_by_ollama?: boolean;
};

const TASK_USE_CASES: Array<{ value: TaskType; label: string; description: string }> = [
  { value: "GENERAL", label: "Everyday Help", description: "Writing, planning, and general questions." },
  { value: "FAST", label: "Quick Replies", description: "Fast lightweight responses." },
  { value: "REASONING", label: "Deep Thinking", description: "Longer reasoning and complex logic." },
  { value: "CODING", label: "Code Assistant", description: "Programming and technical tasks." },
  { value: "VISION", label: "Images & Visual", description: "Image understanding and visual tasks." },
  { value: "EMBEDDING", label: "Search & Retrieval", description: "Document indexing and retrieval flows." },
];

export function ModelsPage() {
  const [taskType, setTaskType] = useState<TaskType>("GENERAL");
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [statusRows, setStatusRows] = useState<Record<string, StatusRow>>({});
  const [storage, setStorage] = useState<ModelStorageStatus | null>(null);
  const [downloadJobs, setDownloadJobs] = useState<ModelDownloadJob[]>([]);
  const hasActiveDownloads = downloadJobs.some((job) => ["queued", "downloading"].includes(job.status));
  const [actionMessage, setActionMessage] = useState("");
  const [compatibleModelIds, setCompatibleModelIds] = useState<string[]>([]);
  const [recommendedModelId, setRecommendedModelId] = useState<string>("");
  const [recommendationReason, setRecommendationReason] = useState<string>("");
  const [recommendationTier, setRecommendationTier] = useState<string>("");
  const [hardwareSummary, setHardwareSummary] = useState<string>("");
  const [lastScannedAt, setLastScannedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [scanning, setScanning] = useState<boolean>(false);
  const [lastScannedTask, setLastScannedTask] = useState<TaskType>("GENERAL");
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const scanRequestRef = useRef(0);

  const selectedTaskMeta = TASK_USE_CASES.find((item) => item.value === taskType);

  async function loadData(selectedTask: TaskType = taskType, silent = false) {
    const requestId = ++scanRequestRef.current;

    if (!silent) {
      setLoading(true);
      setError("");
    }
    setScanning(true);

    try {
      const [modelsRes, recommendationsRes, statusRes] = await Promise.all([
        getModels(),
        getModelRecommendations(selectedTask),
        getModelStatus(),
      ]);

      if (requestId !== scanRequestRef.current) {
        return;
      }

      setModels((modelsRes.data.models as ModelInfo[]) || []);

      const compatible = (recommendationsRes.data.compatible_models || []).map((m) => m.id);
      setCompatibleModelIds(compatible);
      setRecommendedModelId(recommendationsRes.data.selected_model_id || "");
      setRecommendationReason(recommendationsRes.data.reason || "");
      setRecommendationTier(recommendationsRes.data.tier || "");
      const hw = recommendationsRes.data.hardware;
      setHardwareSummary(
        hw ? `Detected hardware: ${hw.total_ram_gb} GB RAM, up to ${hw.max_vram_gb} GB VRAM.` : "Detected hardware unavailable."
      );

      const rows = ((statusRes.data.models as StatusRow[]) || []).reduce<Record<string, StatusRow>>((acc, row) => {
        acc[row.id] = row;
        return acc;
      }, {});
      setStatusRows(rows);
      setStorage(statusRes.data.storage);
      setDownloadJobs(statusRes.data.jobs || []);

      setLastScannedAt(new Date());
      setLastScannedTask(selectedTask);
    } catch (err) {
      if (requestId !== scanRequestRef.current) {
        return;
      }
      const message = err instanceof Error ? err.message : "Failed to refresh models data";
      setError(message);
    } finally {
      if (requestId === scanRequestRef.current) {
        setScanning(false);
        if (!silent) {
          setLoading(false);
        }
      }
    }
  }

  useEffect(() => {
    void loadData(taskType);
  }, [taskType]);

  useEffect(() => {
    const onFocus = () => {
      void loadData(taskType, true);
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [taskType]);

  useEffect(() => {
    if (!hasActiveDownloads) return;
    const activeIds = downloadJobs.filter((job) => ["queued", "downloading"].includes(job.status)).map((job) => job.job_id);
    let stopped = false;
    const poll = async () => {
      const results = await Promise.all(activeIds.map((jobId) => getModelDownloadJob(jobId).catch(() => null)));
      if (stopped) return;
      const jobs = results.flatMap((result) => result ? [result.data.job] : []);
      if (jobs.length) {
        setDownloadJobs((current) => current.map((job) => jobs.find((next) => next.job_id === job.job_id) || job));
        if (jobs.some((job) => ["completed", "failed", "cancelled"].includes(job.status))) {
          void loadData(taskType, true);
        }
      }
    };
    const timer = window.setInterval(() => void poll(), 1000);
    void poll();
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [hasActiveDownloads, taskType]);

  async function onDownload(modelId: string) {
    try {
      setBusy(true);
      setActionMessage("");
      const response = await startModelDownload(modelId);
      setDownloadJobs((current) => [response.data.job, ...current.filter((job) => job.job_id !== response.data.job.job_id)]);
      setActionMessage("Download started. Models download to JAE's local app-data folder.");
      await loadData(taskType, true);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Could not start model download.");
    } finally {
      setBusy(false);
    }
  }

  async function onCancel(jobId: string) {
    try {
      setBusy(true);
      const response = await cancelModelDownloadJob(jobId);
      setDownloadJobs((current) => current.map((job) => job.job_id === jobId ? response.data.job : job));
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Could not cancel download.");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(modelId: string) {
    if (!window.confirm("Remove this model from JAE's local storage? This permanently deletes its downloaded model file to free disk space.")) return;
    try {
      setBusy(true);
      setActionMessage("");
      const result = await deleteModel(modelId);
      const freed = Number(result.data.freed_bytes || 0);
      setActionMessage(freed ? `Model removed. Freed ${formatBytes(freed)}.` : "No JAE model file was found to remove.");
      await loadData(taskType, true);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Could not remove model.");
    } finally {
      setBusy(false);
    }
  }

  function onSelectTask(nextTask: TaskType) {
    if (nextTask === taskType) {
      void loadData(taskType, true);
      return;
    }
    setTaskType(nextTask);
  }

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let value = bytes / 1024;
    let unit = units[0];
    for (let index = 1; value >= 1024 && index < units.length; index++) {
      value /= 1024;
      unit = units[index];
    }
    return `${value.toFixed(value >= 10 ? 0 : 1)} ${unit}`;
  };

  const activeJobsByModel = new Map(downloadJobs.filter((job) => ["queued", "downloading"].includes(job.status)).map((job) => [job.model_id, job]));

  const sortedModels = [...models].sort((a, b) => {
    const aCompatible = compatibleModelIds.includes(a.id) ? 1 : 0;
    const bCompatible = compatibleModelIds.includes(b.id) ? 1 : 0;
    if (aCompatible !== bCompatible) {
      return bCompatible - aCompatible;
    }
    return (a.priority ?? 100) - (b.priority ?? 100);
  });

  return (
    <section className="page">
      <div className="panel">
        <h3>Model Manifest</h3>
        <p className="muted">Choose what you will use AI for, then install the model you want. Nothing is auto-installed from compatibility lists.</p>
        {loading && <LoadingSkeleton variant="table" rows={4} />}
        {error && <p className="muted">Refresh issue: {error}</p>}
        <div className="models-task-picker">
          <div>
            <p className="models-picker-title">What will you use AI for?</p>
            <p className="muted">Pick a task profile to get the best recommendation for your device.</p>
          </div>
          <label className="models-task-select">
            Task Profile
            <select
              value={taskType}
              onChange={(e) => onSelectTask(e.target.value as TaskType)}
              style={{ marginLeft: "8px" }}
            >
              {TASK_USE_CASES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="models-use-case-grid">
          {TASK_USE_CASES.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`models-use-case${taskType === item.value ? " active" : ""}`}
              onClick={() => onSelectTask(item.value)}
            >
              <strong>{item.label}</strong>
              <span>{item.description}</span>
            </button>
          ))}
        </div>
        <div className="models-recommendation-strip">
          <p>
            Recommended: <strong>{recommendedModelId || "none"}</strong>
          </p>
          <p>Compatible models: {compatibleModelIds.length}</p>
          <p>Tier: {recommendationTier || "unknown"}</p>
          <p>{scanning ? `Scanning ${selectedTaskMeta?.label || taskType}...` : `Scan ready for ${selectedTaskMeta?.label || taskType}`}</p>
          <button type="button" onClick={() => void loadData(taskType, true)} disabled={busy}>
            {scanning ? "Scanning..." : "Re-scan Best Model"}
          </button>
        </div>
        {recommendationReason && <p className="muted">Why this recommendation: {recommendationReason}</p>}
        {hardwareSummary && <p className="muted">{hardwareSummary}</p>}
        {lastScannedAt && (
          <p className="muted">Last scan: {lastScannedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })} for {TASK_USE_CASES.find((item) => item.value === lastScannedTask)?.label || lastScannedTask}</p>
        )}
        <div className="model-storage-summary">
          <div>
            <strong>JAE model storage</strong>
            <p className="muted">Models download only when you choose. They are stored separately from the app installer.</p>
            <code>{storage?.directory || "Loading local model folder…"}</code>
          </div>
          <div className="model-storage-total">
            <strong>{formatBytes(storage?.total_bytes || 0)}</strong>
            <span className="muted">used · {storage?.installed_count || 0} models</span>
          </div>
        </div>
        {actionMessage && <p className="muted" role="status">{actionMessage}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Params</th>
                <th>Quant</th>
                <th>Min RAM</th>
                <th>Min VRAM</th>
                <th>Capabilities</th>
                <th>Fit</th>
                <th>Local storage</th>
                <th>Size</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedModels.map((m) => (
                <tr key={m.id}>
                  <td>{m.id}</td>
                  <td>{m.name}</td>
                  <td>{m.parameter_count}</td>
                  <td>{m.quantization}</td>
                  <td>{m.required_ram_gb} GB</td>
                  <td>{m.required_vram_gb} GB</td>
                  <td>{m.capabilities.join(", ")}</td>
                  <td>
                    {compatibleModelIds.includes(m.id) ? "compatible" : "not-fit"}
                    {recommendedModelId === m.id ? " (recommended)" : ""}
                  </td>
                  <td>
                    {statusRows[m.id]?.managed_by_ollama
                      ? (statusRows[m.id]?.exists ? "Ollama · installed" : "Ollama · not installed")
                      : (statusRows[m.id]?.exists ? "JAE · downloaded" : "not downloaded")}
                    {statusRows[m.id]?.checksum_ok === false ? " · checksum warning" : ""}
                  </td>
                  <td>{formatBytes((statusRows[m.id]?.size || 0) + (statusRows[m.id]?.partial_size || 0))}</td>
                  <td>
                    {activeJobsByModel.has(m.id) ? (
                      <div className="model-download-progress">
                        <progress max={100} value={activeJobsByModel.get(m.id)?.progress || 0} />
                        <span>{activeJobsByModel.get(m.id)?.status === "queued" ? "Queued" : `${activeJobsByModel.get(m.id)?.progress || 0}%`}</span>
                        <button type="button" onClick={() => void onCancel(activeJobsByModel.get(m.id)!.job_id)} disabled={busy}>Cancel</button>
                      </div>
                    ) : statusRows[m.id]?.managed_by_ollama ? (
                      <span className="muted">Manage in Ollama</span>
                    ) : statusRows[m.id]?.exists ? (
                      <button type="button" onClick={() => void onDelete(m.id)} disabled={busy}>Uninstall</button>
                    ) : m.download_url?.startsWith("http") ? (
                      <button type="button" onClick={() => void onDownload(m.id)} disabled={busy}>Download</button>
                    ) : (
                      <span className="muted">Unavailable</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {downloadJobs.filter((job) => ["failed", "interrupted"].includes(job.status)).length > 0 && (
          <div className="model-jobs-list">
            <h4>Recent download issues</h4>
            {downloadJobs.filter((job) => ["failed", "interrupted"].includes(job.status)).slice(0, 4).map((job) => (
              <p className="muted" key={job.job_id}>{job.model_id}: {job.status} — {job.error}</p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
