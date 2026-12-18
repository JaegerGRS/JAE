import { invoke } from "@tauri-apps/api/core";
import type { ApiResponse, ChatMessage, ModelRecommendations, StorageStatus, SupportersResponse, TaskType } from "../types/api";

export type ResearchSource = {
  title: string;
  url: string;
};

async function nativeRequest<T>(method: string, path: string, payload?: unknown): Promise<ApiResponse<T>> {
  return invoke<ApiResponse<T>>("native_request", { request: { method, path, payload } });
}

export async function getHealth() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/health");
}

export async function getSystem() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/system");
}

export async function getVersion() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/version");
}

export async function getConversations() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/conversations");
}

export async function getConversation(conversationId: number) {
  return nativeRequest<{
    conversation: { id: number; title: string; created_at: string; updated_at: string };
    messages: Array<{ id: number; role: string; content: string; model_id?: string | null; created_at: string }>;
  }>("GET", `/api/v1/conversations/${conversationId}`);
}

export async function getMemorySummary() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/memory");
}

export async function getNodes() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/nodes");
}

export async function getTools() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/tools");
}

export async function getSkills() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/skills");
}

export async function getAgents() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/agents");
}

export async function getFiles() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/files");
}

export async function getSupporters() {
  return nativeRequest<SupportersResponse>("GET", "/api/v1/supporters");
}

export async function getStorageStatus() {
  return nativeRequest<StorageStatus>("GET", "/api/v1/storage");
}

export async function useAutoStorage() {
  return nativeRequest<StorageStatus>("POST", "/api/v1/storage/auto");
}

export async function useLocalStorage() {
  return nativeRequest<StorageStatus>("POST", "/api/v1/storage/local");
}

export async function usePortableStorage(drivePath: string) {
  return nativeRequest<StorageStatus>("POST", "/api/v1/storage/portable", { drive_path: drivePath });
}

export async function getUpdates() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/updates");
}

export async function getLogs() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/logs");
}

export async function getSecurity() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/security");
}

export type LicenseStatusData = {
  state: string;
  tier: string;
  owner: string;
  license_id: string;
  features: string[];
  locked_features: string[];
  message: string;
  activation_available: boolean;
};

export async function getLicense() {
  return nativeRequest<LicenseStatusData>("GET", "/api/v1/license");
}

export async function activateLicense(licenseKey: string) {
  return nativeRequest<LicenseStatusData>("POST", "/api/v1/license/activate", { license_key: licenseKey });
}

export async function deactivateLicense() {
  return nativeRequest<LicenseStatusData>("POST", "/api/v1/license/deactivate");
}

export async function getModels() {
  return nativeRequest<{ models: unknown[] }>("GET", "/api/v1/models");
}

export async function getModelRecommendations(taskType: TaskType) {
  return nativeRequest<ModelRecommendations>("GET", `/api/v1/models/recommendations?task_type=${encodeURIComponent(taskType)}`);
}

export type ModelDownloadJob = {
  job_id: string;
  model_id: string;
  status: string;
  downloaded_bytes: number;
  total_bytes: number;
  progress: number;
  error: string;
};

export type ModelStorageStatus = {
  directory: string;
  installed_count: number;
  total_bytes: number;
};

export type ModelStatusResponse = {
  models: unknown[];
  storage: ModelStorageStatus;
  jobs: ModelDownloadJob[];
};

export async function getModelStatus() {
  return nativeRequest<ModelStatusResponse>("GET", "/api/v1/models/status");
}

export async function listModelDownloadJobs() {
  return nativeRequest<{ jobs: ModelDownloadJob[] }>("GET", "/api/v1/models/downloads");
}

export async function startModelDownload(modelId: string) {
  return nativeRequest<{ job: ModelDownloadJob }>("POST", "/api/v1/models/download", { model_id: modelId });
}

export async function getModelDownloadJob(jobId: string) {
  return nativeRequest<{ job: ModelDownloadJob }>("GET", `/api/v1/models/download/${jobId}`);
}

export async function cancelModelDownloadJob(jobId: string) {
  return nativeRequest<{ job: ModelDownloadJob }>("POST", `/api/v1/models/download/${jobId}/cancel`);
}

export async function deleteModel(modelId: string) {
  return nativeRequest<Record<string, unknown>>("DELETE", `/api/v1/models/${modelId}`);
}

export async function getSettings() {
  return nativeRequest<Record<string, unknown>>("GET", "/api/v1/settings");
}

export async function listBackups() {
  return nativeRequest<{ backups: Array<Record<string, unknown>> }>("GET", "/api/v1/backups");
}

export async function createBackup(backupName?: string) {
  return nativeRequest<Record<string, unknown>>("POST", "/api/v1/backups/create", { backup_name: backupName ?? null });
}

export async function verifyBackup(backupName: string) {
  return nativeRequest<Record<string, unknown>>("POST", "/api/v1/backups/verify", { backup_name: backupName });
}

export async function preflightBackupRestore(backupName: string) {
  return nativeRequest<Record<string, unknown>>("POST", "/api/v1/backups/preflight", { backup_name: backupName });
}

export async function restoreBackup(backupName: string, expectedPlanHash?: string) {
  return nativeRequest<Record<string, unknown>>("POST", "/api/v1/backups/restore", { backup_name: backupName, expected_plan_hash: expectedPlanHash ?? null });
}

export async function exportBackup(backupName: string, destinationSubdir?: string) {
  return nativeRequest<Record<string, unknown>>("POST", "/api/v1/backups/export", { backup_name: backupName, destination_subdir: destinationSubdir ?? null });
}

export async function createConversation() {
  return nativeRequest<{ conversation_id: number }>("POST", "/api/v1/chat/create");
}

export async function chatOnce(payload: { conversation_id?: number; messages: ChatMessage[]; task_type?: string; model_id?: string; internet_research?: boolean }) {
  return nativeRequest<{ conversation_id: number; model_id: string; response: string; sources: ResearchSource[] }>("POST", "/api/v1/chat", payload);
}

export function streamChat(
  payload: { conversation_id?: number; messages: ChatMessage[]; task_type?: string; model_id?: string; internet_research?: boolean },
  handlers: {
    onToken: (token: string) => void;
    onDone: (doneData: { conversation_id: number; model_id: string; sources: ResearchSource[] }) => void;
    onError: (error: string) => void;
  }
) {
  void chatOnce(payload)
    .then((response) => {
      handlers.onToken(response.data.response);
      handlers.onDone({
        conversation_id: response.data.conversation_id,
        model_id: response.data.model_id,
        sources: response.data.sources || [],
      });
    })
    .catch((error: Error) => handlers.onError(error.message));
}
