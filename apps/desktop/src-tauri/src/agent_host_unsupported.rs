//! Agent commands for systems where the signed Windows extension cannot run.
//! The names match `agent_host`; arguments sent by the frontend are ignored.
use crate::storage::Result;
use serde_json::Value;

const UNSUPPORTED: &str = "El complemento de agente solo está disponible en Windows";

#[derive(Default)]
pub(crate) struct AgentState {
    _private: (),
}

#[tauri::command]
pub(crate) fn agent_status() -> Result<Value> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_install() -> Result<bool> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_uninstall() -> Result<()> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_connections() -> Result<Vec<Value>> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_save_connection() -> Result<()> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_delete_connection() -> Result<()> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_cancel() -> Result<()> {
    Err(UNSUPPORTED.into())
}

#[tauri::command]
pub(crate) fn agent_request() -> Result<Value> {
    Err(UNSUPPORTED.into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_agent_command_reports_the_unsupported_platform() {
        assert_eq!(agent_status().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_install().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_uninstall().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_connections().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_save_connection().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_delete_connection().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_cancel().unwrap_err(), UNSUPPORTED);
        assert_eq!(agent_request().unwrap_err(), UNSUPPORTED);
    }
}
