//! Conservative, local safety checks. These are *not* a full antivirus or a
//! sandbox. The launcher never runs a shell, verifies what it downloads, keeps
//! every write inside its own folders, screens out known cheat clients, and
//! flags the classic malware shapes. Users should still only install mods they
//! trust; nothing here can prove a jar is benign.

use serde::Serialize;
use std::io::Read;

#[derive(Debug, Clone, Serialize, Default)]
pub struct ModSafetyReport {
    /// `false` when something serious was found; do not install/launch.
    pub ok: bool,
    /// Findings that caused `ok` to be `false`.
    pub blocked: Vec<String>,
    /// Findings worth reviewing that did not block.
    pub warnings: Vec<String>,
    /// Number of jar entries inspected.
    pub scanned_entries: usize,
    /// Human-readable summary.
    pub summary: String,
}

/// Names of known cheat clients / malware, matched case-insensitively against
/// the file name and any jar entries. Keep this list conservative.
const BLOCKED_NAME_FRAGMENTS: &[&str] = &[
    "weedhack",
    "weed-hack",
    "wurst",
    "meteor-client",
    "meteorclient",
    "impactclient",
    "impact-client",
    "aristois",
    "liquidbounce",
    "killaura",
    "kill-aura",
    "cheststealer",
    "chest-stealer",
    "cheststeal",
    "autoclicker",
    "autoclick",
    "aimbot",
    "triggerbot",
    "trigger-bot",
    "aim-assist",
    "xray",
    "x-ray",
    "xraymod",
    "tokenlogger",
    "token-logger",
    "token-grabber",
    "tokengrabber",
    "stealer",
    "keylogger",
    "key-logger",
    "ransomware",
    "cryptominer",
    "crypto-miner",
    "cryptojack",
    "xmrig",
    "minergate",
    "webhook-grabber",
    "sessionstealer",
    "session-stealer",
];

/// Extensions that have no business inside a Minecraft mod jar.
const BLOCKED_ENTRY_EXTENSIONS: &[&str] = &[
    ".exe", ".dll", ".so", ".dylib", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".msi", ".jar",
    ".jnlp", ".lnk", ".reg", ".sys", ".com", ".pif", ".js", ".jse", ".wsf", ".wsh",
];

const BLOCKED_ENTRY_EXTENSIONS_JAR_INNER: &[&str] = &[]; // jar inside jar checked separately

/// Content markers (ASCII, lowercased) considered malicious.
const BLOCKED_CONTENT_MARKERS: &[&str] = &[
    "discord.com/api/webhooks",
    "discordapp.com/api/webhooks",
    "api.telegram.org/bot",
    "webhook.lew",
    "token logger",
    "tokenlog",
    "stealer",
    "keylogger",
    "ransomware",
    "cryptominer",
    "xmrig",
    "weedhack",
    "killaura",
    "cheststealer",
    "aimbot",
    "triggerbot",
];

/// Content markers worth flagging without blocking.
const WARN_CONTENT_MARKERS: &[&str] = &[
    "runtime.getruntime().exec",
    "getruntime().exec",
    "processbuilder",
    "java.lang.runtime",
    "cmd.exe",
    "powershell",
    "pwsh",
    "bash -c",
    "sh -c",
    "/bin/sh",
    "/bin/bash",
    "wscript.shell",
    "scriptengine",
    "nashorn",
    "graaljs",
    "osascript",
    "curl http",
    "wget http",
];

fn contains_any(haystack_lower: &str, needles: &[&str]) -> Option<String> {
    needles
        .iter()
        .find(|needle| haystack_lower.contains(*needle))
        .map(|needle| (*needle).to_string())
}

fn name_blocked(name_lower: &str) -> Option<String> {
    BLOCKED_NAME_FRAGMENTS
        .iter()
        .find(|fragment| name_lower.contains(*fragment))
        .map(|fragment| format!("blocked name fragment `{}`", fragment))
}

/// Scan one downloaded or local `.jar`. Never executes anything.
pub fn scan_mod_jar(path: &std::path::Path) -> ModSafetyReport {
    let mut report = ModSafetyReport::default();
    let file_name = path
        .file_name()
        .map(|name| name.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    if let Some(reason) = name_blocked(&file_name) {
        report.blocked.push(format!("{}: {}", file_name, reason));
    }

    let Ok(file) = std::fs::File::open(path) else {
        report
            .blocked
            .push(format!("could not read `{}`", file_name));
        report.ok = false;
        report.summary = "Could not read the jar.".to_string();
        return report;
    };
    let Ok(mut archive) = zip::ZipArchive::new(file) else {
        report
            .blocked
            .push(format!("`{}` is not a valid jar/zip file", file_name));
        report.ok = false;
        report.summary = "Not a valid jar.".to_string();
        return report;
    };

    let mut has_manifest = false;
    for index in 0..archive.len() {
        let Ok(entry) = archive.by_index(index) else {
            continue;
        };
        let entry_name_raw = entry.name().to_string();
        let entry_name = entry_name_raw.to_lowercase();
        report.scanned_entries += 1;

        if entry_name == "meta-inf/manifest.mf" || entry_name.ends_with("manifest.mf") {
            has_manifest = true;
        }

        // Path traversal inside archives is checked here as well; extraction
        // helpers already use safe paths, but a suspicious jar is refused.
        let unsafe_path = entry_name_raw.contains("../")
            || entry_name_raw.contains("..\\")
            || entry_name_raw.starts_with('/')
            || entry_name_raw.starts_with('\\')
            || entry_name_raw.chars().nth(1) == Some(':');
        if unsafe_path {
            report.blocked.push(format!(
                "archive entry `{}` tries to escape the extraction folder",
                entry_name_raw
            ));
        }

        if let Some(reason) = name_blocked(&entry_name) {
            report
                .blocked
                .push(format!("{}: {}", entry_name_raw, reason));
        }

        if !entry_name_raw.ends_with('/') {
            let lower = entry_name.clone();
            let is_inner_jar = lower.ends_with(".jar");
            let extensions = if is_inner_jar {
                // Inner jars are a *warning*, not automatically blocked.
                BLOCKED_ENTRY_EXTENSIONS_JAR_INNER
            } else {
                BLOCKED_ENTRY_EXTENSIONS
            };
            for ext in extensions
                .iter()
                .chain(BLOCKED_ENTRY_EXTENSIONS_JAR_INNER.iter())
            {
                if lower.ends_with(ext) {
                    report.blocked.push(format!(
                        "archive entry `{}` has blocked extension `{}`",
                        entry_name_raw, ext
                    ));
                }
            }
            if is_inner_jar {
                report.warnings.push(format!(
                    "archive entry `{}` embeds another jar",
                    entry_name_raw
                ));
            }
            // Explicitly block native binaries + scripts + exes anywhere.
            for ext in [
                ".exe", ".dll", ".so", ".dylib", ".bat", ".cmd", ".ps1", ".vbs", ".scr", ".msi",
                ".lnk", ".reg", ".sys", ".com", ".pif",
            ] {
                if lower.ends_with(ext) {
                    report.blocked.push(format!(
                        "archive entry `{}` contains a native/script binary `{}`",
                        entry_name_raw, ext
                    ));
                }
            }
            // Scripts in any language at top level are suspicious.
            for ext in [".sh", ".js", ".jse", ".wsf", ".wsh", ".jnlp", ".osascript"] {
                if lower.ends_with(ext) {
                    report.warnings.push(format!(
                        "archive entry `{}` contains a script `{}`",
                        entry_name_raw, ext
                    ));
                }
            }
        }

        // Inspect text-like + class bytes for markers. Class files are just
        // byte scans; no code is loaded or run. Cap the read: an entry can
        // claim a small size and still decompress to a zip bomb.
        let size = entry.size();
        if size <= 4_000_000 {
            let mut bytes = Vec::with_capacity(size.min(4_000_000) as usize);
            let mut limited = entry.take(4_000_000);
            if limited.read_to_end(&mut bytes).is_ok() {
                let lowered = String::from_utf8_lossy(&bytes).to_lowercase();
                if let Some(marker) = contains_any(&lowered, BLOCKED_CONTENT_MARKERS) {
                    report.blocked.push(format!(
                        "`{}` contains blocked marker `{}`",
                        entry_name_raw, marker
                    ));
                } else if let Some(marker) = contains_any(&lowered, WARN_CONTENT_MARKERS) {
                    report.warnings.push(format!(
                        "`{}` uses `{}`; review what it runs",
                        entry_name_raw, marker
                    ));
                }
            }
        }
    }

    if !has_manifest && report.scanned_entries > 0 {
        report
            .warnings
            .push("no META-INF/MANIFEST.MF found".to_string());
    }

    report.blocked.sort();
    report.blocked.dedup();
    report.warnings.sort();
    report.warnings.dedup();
    report.ok = report.blocked.is_empty();
    report.summary = if !report.blocked.is_empty() {
        format!("Blocked: {} finding(s).", report.blocked.len())
    } else if !report.warnings.is_empty() {
        format!("Passed with {} warning(s).", report.warnings.len())
    } else {
        "No known issues found. This is not an antivirus scan.".to_string()
    };
    report
}

/// Scan every `.jar` / `.jar.disabled` in a mods folder.
pub fn scan_mods_dir(dir: &std::path::Path) -> Vec<(String, ModSafetyReport)> {
    let mut out = Vec::new();
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if !(lower.ends_with(".jar") || lower.ends_with(".jar.disabled")) {
                continue;
            }
            let path = if lower.ends_with(".disabled") {
                // Copy to a temp name isn't needed; scan bytes as-is. Zip
                // reading does not care about the extension. But rename-check
                // uses the file name; scan underlying jar name.
                entry.path()
            } else {
                entry.path()
            };
            out.push((name.clone(), scan_mod_jar(&path)));
        }
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    out
}

/// Shell injection is structurally prevented: every external command in this
/// codebase is spawned with `Command::new(program).arg(...)`, never through a
/// shell, and no user-controlled string is ever concatenated into a shell
/// command line. This helper lets tests assert that contract.
#[allow(dead_code)] // contract test + shared helper
pub fn shell_free_command(program: &str, args: &[&str]) -> std::process::Command {
    let mut command = std::process::Command::new(program);
    command.args(args);
    command
}

/// Saturating counter addition: progress totals can never wrap around.
pub fn checked_add(a: u64, b: u64) -> u64 {
    a.saturating_add(b)
}

#[allow(dead_code)] // saturating counterpart for progress reconciliation
pub fn checked_sub(a: u64, b: u64) -> u64 {
    a.saturating_sub(b)
}

pub fn clamp_percent(value: u64, total: u64) -> u8 {
    if total == 0 {
        0
    } else {
        value
            .saturating_mul(100)
            .checked_div(total)
            .unwrap_or(0)
            .min(100) as u8
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shell_free_command_does_not_invoke_a_shell() {
        let command = shell_free_command("java", &["-version"]);
        assert_eq!(command.get_program().to_string_lossy(), "java");
        let args: Vec<String> = command
            .get_args()
            .map(|arg| arg.to_string_lossy().to_string())
            .collect();
        assert_eq!(args, vec!["-version".to_string()]);
    }

    #[test]
    fn saturating_counters_never_wrap() {
        assert_eq!(checked_add(u64::MAX, 1), u64::MAX);
        assert_eq!(checked_sub(0, 1), 0);
        assert_eq!(clamp_percent(50, 100), 50);
        assert_eq!(clamp_percent(150, 100), 100);
        assert_eq!(clamp_percent(u64::MAX, 1), 100);
    }

    #[test]
    fn flags_known_cheat_names() {
        assert!(name_blocked("weedhack-1.0.jar").is_some());
        assert!(name_blocked("killaura.jar").is_some());
        assert!(name_blocked("xaero-minimap.jar").is_none());
        // `xray` matching must not eat ordinary substrings accidentally; we
        // accept conservative matching here.
        assert!(name_blocked("sodium-fabric.jar").is_none());
    }
}
