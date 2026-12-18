#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::Mutex;

use tauri::Manager;

struct NativeBackend {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

struct BackendState(Mutex<Option<NativeBackend>>);

fn copy_dir_all(source: &Path, target: &Path) -> Result<(), String> {
    if !source.exists() {
        return Ok(());
    }

    fs::create_dir_all(target).map_err(|err| err.to_string())?;
    for entry in fs::read_dir(source).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let entry_path = entry.path();
        let target_path = target.join(entry.file_name());
        if entry.file_type().map_err(|err| err.to_string())?.is_dir() {
            copy_dir_all(&entry_path, &target_path)?;
        } else {
            fs::copy(&entry_path, &target_path).map_err(|err| err.to_string())?;
        }
    }
    Ok(())
}

fn ensure_app_runtime(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|err| err.to_string())?
        .join("runtime");

    fs::create_dir_all(&app_data_dir).map_err(|err| err.to_string())?;
    fs::create_dir_all(app_data_dir.join("data")).map_err(|err| err.to_string())?;
    fs::create_dir_all(app_data_dir.join("backups")).map_err(|err| err.to_string())?;

    let template_dir = app
        .path()
        .resolve("app-template", tauri::path::BaseDirectory::Resource)
        .map_err(|err| err.to_string())?;

    copy_dir_all(&template_dir.join("config"), &app_data_dir.join("config"))?;
    Ok(app_data_dir)
}

fn spawn_backend(app: &tauri::AppHandle) -> Result<NativeBackend, String> {
    if cfg!(debug_assertions) {
        let workspace_root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .parent()
            .ok_or_else(|| String::from("failed to locate frontend root"))?
            .parent()
            .ok_or_else(|| String::from("failed to locate workspace root"))?
            .to_path_buf();

        let python_exe = workspace_root.join(".venv").join("Scripts").join("python.exe");
        if !python_exe.exists() {
            return Err(format!(
                "python runtime not found at {}. Run scripts/install.ps1 first.",
                python_exe.display()
            ));
        }

        let child = Command::new(python_exe)
            .arg("backend_runtime.py")
            .arg("--native-bridge")
            .current_dir(&workspace_root)
            .env("JAE_AI_PROJECT_ROOT", &workspace_root)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|err| err.to_string());
        return native_backend_from_child(child?);
    }

    let runtime_root = ensure_app_runtime(app)?;
    let backend_exe = app
        .path()
        .resolve(
            "backend-runtime/jae-ai-backend/jae-ai-backend.exe",
            tauri::path::BaseDirectory::Resource,
        )
        .map_err(|err| err.to_string())?;

    let child = Command::new(backend_exe)
        .arg("--native-bridge")
        .current_dir(&runtime_root)
        .env("JAE_AI_PROJECT_ROOT", &runtime_root)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| err.to_string())?;
    native_backend_from_child(child)
}

fn native_backend_from_child(mut child: Child) -> Result<NativeBackend, String> {
    let stdin = child.stdin.take().ok_or_else(|| String::from("backend stdin unavailable"))?;
    let stdout = child.stdout.take().ok_or_else(|| String::from("backend stdout unavailable"))?;
    Ok(NativeBackend {
        child,
        stdin,
        stdout: BufReader::new(stdout),
    })
}

#[tauri::command]
fn native_request(request: serde_json::Value, state: tauri::State<'_, BackendState>) -> Result<serde_json::Value, String> {
    let mut guard = state.0.lock().map_err(|_| String::from("backend state lock poisoned"))?;
    let backend = guard.as_mut().ok_or_else(|| String::from("native backend is unavailable"))?;
    serde_json::to_writer(&mut backend.stdin, &request).map_err(|err| err.to_string())?;
    backend.stdin.write_all(b"\n").map_err(|err| err.to_string())?;
    backend.stdin.flush().map_err(|err| err.to_string())?;

    let mut response = String::new();
    backend.stdout.read_line(&mut response).map_err(|err| err.to_string())?;
    let response: serde_json::Value = serde_json::from_str(&response).map_err(|err| err.to_string())?;
    if response.get("ok").and_then(serde_json::Value::as_bool) == Some(true) {
        return response.get("data").cloned().ok_or_else(|| String::from("native response was empty"));
    }
    Err(response
        .get("error")
        .and_then(serde_json::Value::as_str)
        .unwrap_or("native request failed")
        .to_string())
}

fn main() {
    tauri::Builder::default()
        .manage(BackendState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![native_request])
        .setup(|app| {
            let child = spawn_backend(app.handle())?;
            let state = app.state::<BackendState>();
            let mut guard = state.0.lock().map_err(|_| String::from("backend state lock poisoned"))?;
            *guard = Some(child);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let maybe_child = {
                    let state = window.state::<BackendState>();
                    let child = match state.0.lock() {
                        Ok(mut guard) => guard.take(),
                        Err(_) => None,
                    };
                    child
                };

                if let Some(mut backend) = maybe_child {
                    let _ = backend.child.kill();
                    let _ = backend.child.wait();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
