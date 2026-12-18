import { useEffect, useState, type ReactNode } from "react";
import { LoadingSkeleton } from "../components/LoadingSkeleton";
import { PageHeader } from "../components/PageHeader";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { useUiSettings } from "../lib/uiSettings";
import { getModels, getModelStatus, getSettings, getStorageStatus, useAutoStorage, useLocalStorage, usePortableStorage } from "../services/api";
import type { ModelInfo, StorageStatus } from "../types/api";

type SettingsCategory = "General" | "Appearance" | "AI & Models" | "Voice" | "Privacy" | "Storage" | "Advanced";

const CATEGORIES: SettingsCategory[] = ["General", "Appearance", "AI & Models", "Voice", "Privacy", "Storage", "Advanced"];

function SettingsRow({ title, description, control }: { title: string; description: string; control: ReactNode }) {
  return (
    <div className="settings-row">
      <div>
        <h4>{title}</h4>
        <p>{description}</p>
      </div>
      <div className="settings-row-control">{control}</div>
    </div>
  );
}

export function SettingsPage() {
  const { settings: uiSettings, updateSettings } = useUiSettings();
  const [category, setCategory] = useState<SettingsCategory>("General");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [localModelIds, setLocalModelIds] = useState<string[]>([]);
  const [storageStatus, setStorageStatus] = useState<StorageStatus | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [storageMessage, setStorageMessage] = useState("");
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  const [microphoneStatus, setMicrophoneStatus] = useState("Pick a microphone, then allow access to list available devices.");
  const [microphoneBusy, setMicrophoneBusy] = useState(false);

  useEffect(() => {
    Promise.all([getSettings(), getModels(), getModelStatus(), getStorageStatus()])
      .then(([settingsRes, modelsRes, statusRes, storageRes]) => {
        setSettings(settingsRes.data);
        setModels((modelsRes.data.models as ModelInfo[]) || []);
        const local = ((statusRes.data.models as Array<{ id: string; exists: boolean }>) || [])
          .filter((m) => m.exists)
          .map((m) => m.id);
        setLocalModelIds(local);
        setStorageStatus(storageRes.data);
      })
      .catch(() => {
        setSettings({});
        setModels([]);
        setLocalModelIds([]);
        setStorageStatus(null);
      })
      .finally(() => setLoading(false));
  }, []);

  async function refreshMicrophones() {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setMicrophoneStatus("Microphone selection is unavailable on this device.");
      return;
    }

    try {
      setMicrophoneBusy(true);
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((device) => device.kind === "audioinput" && device.label.trim());
      setMicrophones(inputs);
      if (uiSettings.voiceInputDeviceId && !inputs.some((device) => device.deviceId === uiSettings.voiceInputDeviceId)) {
        updateSettings({ voiceInputDeviceId: "" });
      }
      setMicrophoneStatus(inputs.length ? "Choose a microphone for voice input." : "No microphone listing yet. Pick a microphone and allow access first.");
    } catch (error) {
      setMicrophoneStatus(error instanceof Error ? error.message : "Microphone access was not granted.");
    } finally {
      setMicrophoneBusy(false);
    }
  }

  useEffect(() => {
    void refreshMicrophones();
    const onDeviceChange = () => void refreshMicrophones();
    navigator.mediaDevices?.addEventListener("devicechange", onDeviceChange);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", onDeviceChange);
  }, [uiSettings.voiceInputDeviceId, updateSettings]);

  async function runStorageAction(action: () => Promise<{ data: StorageStatus; message: string }>) {
    try {
      setStorageBusy(true);
      const res = await action();
      setStorageStatus(res.data);
      setStorageMessage(res.message || "Storage updated.");
    } catch (error) {
      setStorageMessage(error instanceof Error ? error.message : "Storage update failed.");
    } finally {
      setStorageBusy(false);
    }
  }

  const renderCategory = () => {
    if (category === "General") {
      return <SettingsSection title="Interface" description="Keep the everyday workspace focused and easy to scan.">
        <SettingsRow title="Show model picker" description="Display the active model directly in Chat." control={<ToggleSwitch label="Show model picker" checked={uiSettings.showChatModelPicker} onChange={(checked) => updateSettings({ showChatModelPicker: checked })} />} />
        <SettingsRow title="Advanced navigation" description="Show technical workspace sections in the sidebar." control={<ToggleSwitch label="Advanced navigation" checked={uiSettings.showAdvancedNavigation} onChange={(checked) => updateSettings({ showAdvancedNavigation: checked })} />} />
      </SettingsSection>;
    }
    if (category === "Appearance") {
      return <SettingsSection title="Appearance" description="Choose the visual mode that feels comfortable for long sessions.">
        <SettingsRow title="Theme" description="Choose how JAE appears." control={<select value={uiSettings.themeMode} onChange={(e) => updateSettings({ themeMode: e.target.value as "dark" | "light" })}><option value="dark">Dark</option><option value="light">Light</option></select>} />
      </SettingsSection>;
    }
    if (category === "AI & Models") {
      return <SettingsSection title="AI & Models" description="Set how JAE chooses and presents local models.">
        <SettingsRow title="Default task" description="Chat uses this profile when choosing a compatible model." control={<select value={uiSettings.defaultTaskType} onChange={(e) => updateSettings({ defaultTaskType: e.target.value as typeof uiSettings.defaultTaskType })}><option value="GENERAL">Everyday Help</option><option value="FAST">Quick Replies</option><option value="REASONING">Deep Thinking</option><option value="CODING">Code Assistant</option><option value="VISION">Images & Visual</option><option value="EMBEDDING">Search & Retrieval</option></select>} />
        <SettingsRow title="Preferred model" description="Pin a downloaded model instead of using automatic selection." control={<select value={uiSettings.preferredModelId} onChange={(e) => updateSettings({ preferredModelId: e.target.value })}><option value="auto">Auto (recommended)</option>{models.filter((model) => localModelIds.includes(model.id)).map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}</select>} />
      </SettingsSection>;
    }
    if (category === "Voice") {
      return <SettingsSection title="Voice" description="Voice stays passive until you choose a device and start it yourself.">
        <SettingsRow title="Wake phrase" description="Allow “Hi Jae” to activate voice after you start Voice." control={<ToggleSwitch label="Wake phrase" checked={uiSettings.voiceWakePhraseEnabled} onChange={(checked) => updateSettings({ voiceWakePhraseEnabled: checked })} />} />
        <SettingsRow title="Microphone" description={microphoneStatus} control={<select value={uiSettings.voiceInputDeviceId} onChange={(e) => updateSettings({ voiceInputDeviceId: e.target.value })} disabled={microphoneBusy}><option value="">Please select a device</option>{microphones.map((microphone) => <option key={microphone.deviceId} value={microphone.deviceId}>{microphone.label}</option>)}</select>} />
        <p className="settings-note">JAE will not request permission or activate a microphone on launch.</p>
      </SettingsSection>;
    }
    if (category === "Privacy") {
      return <SettingsSection title="Privacy & Internet" description="Choose when information may leave this device.">
        <SettingsRow title="Keep files local" description="JAE stores conversations and files on this device by default." control={<ToggleSwitch label="Keep files local" checked={uiSettings.filesLocalOnly} onChange={(checked) => updateSettings({ filesLocalOnly: checked })} />} />
        <SettingsRow title="Internet research" description="Allow public web searches only when you explicitly request them." control={<ToggleSwitch label="Internet research" checked={uiSettings.internetResearchEnabled} onChange={(checked) => updateSettings({ internetResearchEnabled: checked })} />} />
      </SettingsSection>;
    }
    if (category === "Storage") {
      return <SettingsSection title="Storage" description="Keep conversations on this PC or carry them on supported USB storage.">
        {storageStatus ? <>
          <SettingsRow title="Primary storage" description={`${storageStatus.active_storage === "local" ? "Stored on this PC" : "Stored on portable storage"}.`} control={<button className="button-secondary" onClick={() => void runStorageAction(() => useLocalStorage())} disabled={storageBusy}>Move to this PC</button>} />
          <div className="storage-summary"><span>Current location</span><code>{storageStatus.active_root}</code><span>{storageStatus.portable_candidates.length ? `${storageStatus.portable_candidates.length} removable device available` : "No removable device detected"}</span></div>
          <div className="storage-actions"><button className="button-secondary" onClick={() => void runStorageAction(() => useAutoStorage())} disabled={storageBusy}>Detect USB</button></div>
          {storageStatus.portable_candidates.map((candidate) => <SettingsRow key={candidate.portable_root} title={candidate.drive} description={`${candidate.free_gb} GB free in ${candidate.portable_root}.`} control={<button className="button-primary" onClick={() => void runStorageAction(() => usePortableStorage(candidate.drive))} disabled={storageBusy}>{candidate.has_portable_data ? "Use USB" : "Move to USB"}</button>} />)}
          {storageStatus.restart_required && <p className="settings-note">Restart JAE after switching storage.</p>}
          {storageMessage && <p className="settings-note">{storageMessage}</p>}
        </> : <p className="settings-note">Storage status is unavailable right now.</p>}
      </SettingsSection>;
    }
    return <SettingsSection title="Advanced" description="Technical details for troubleshooting and power users."><SettingsRow title="Runtime status" description="The local runtime and native bridge are managed by the desktop app." control={<span className="status-badge">Local</span>} /><SettingsRow title="Configuration" description="Advanced navigation exposes system, logs, security, and diagnostic pages." control={<span className="status-badge">{uiSettings.showAdvancedNavigation ? "Visible" : "Hidden"}</span>} /></SettingsSection>;
  };

  return <section className="settings-page">
    <PageHeader title="Settings" description="Manage JAE’s behaviour, appearance, privacy, and local environment." />
    {loading ? <LoadingSkeleton variant="cards" rows={3} /> : <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings categories">{CATEGORIES.map((item) => <button key={item} type="button" className={category === item ? "is-active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</nav>
      <main className="settings-content">{renderCategory()}</main>
    </div>}
  </section>;
}

function SettingsSection({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return <section className="settings-section"><div className="settings-section-header"><h2>{title}</h2><p>{description}</p></div>{children}</section>;
}
