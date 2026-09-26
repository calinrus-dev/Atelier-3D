use crate::storage::{err, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Arc,
    },
    thread,
    time::Duration,
};
#[derive(Deserialize, Serialize, Clone)]
pub struct VideoSpec {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub frames: u32,
    pub mp4: bool,
    pub quality: Option<String>,
    #[serde(default)]
    pub soundtrack: bool,
    #[serde(default)]
    pub volume: Option<f64>,
}
pub struct Job {
    pub id: String,
    pub dir: PathBuf,
    pub spec: VideoSpec,
    pub next: AtomicU32,
    pub canceled: AtomicBool,
    pub encoding: AtomicBool,
}
pub fn command(path: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000);
    }
    c
}
pub fn paths(explicit: Option<&Path>) -> (PathBuf, PathBuf) {
    let f = explicit
        .map(Path::to_path_buf)
        .unwrap_or_else(|| PathBuf::from("ffmpeg"));
    let probe = if f.is_absolute() {
        f.with_file_name(if cfg!(windows) {
            "ffprobe.exe"
        } else {
            "ffprobe"
        })
    } else {
        PathBuf::from("ffprobe")
    };
    (f, probe)
}
pub fn native_encoder() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let parent = exe.parent()?;
    let path = parent.join("runtime").join("atelier-video.exe");
    if path.is_file() {
        return Some(path);
    }
    #[cfg(debug_assertions)]
    return [
        parent.join("atelier-video.exe"),
        parent.parent()?.join("atelier-video.exe"),
    ]
    .into_iter()
    .find(|path| path.is_file());
    #[cfg(not(debug_assertions))]
    None
}
pub fn probe(explicit: Option<&Path>) -> Result<Value> {
    if explicit.is_none() {
        if let Some(path) = native_encoder() {
            let output = command(path).arg("--probe").output().map_err(err)?;
            if output.status.success() {
                return serde_json::from_slice(&output.stdout).map_err(err);
            }
            return Err(format!(
                "El codificador de Windows no está disponible: {}. Puedes seleccionar FFmpeg.",
                String::from_utf8_lossy(&output.stderr)
            ));
        }
    }
    let (f, p) = paths(explicit);
    let version = command(&f).arg("-version").output().map_err(|_| {
        "FFmpeg no disponible. Selecciona ffmpeg.exe o exporta una secuencia PNG.".to_string()
    })?;
    if !version.status.success() {
        return Err("No se puede ejecutar FFmpeg".into());
    }
    let test = command(&f)
        .args([
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=s=64x64:r=30:d=0.1",
            "-frames:v",
            "1",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-f",
            "null",
            "-",
        ])
        .output()
        .map_err(err)?;
    if !test.status.success() {
        return Err(format!(
            "libx264 no pudo codificar: {}",
            String::from_utf8_lossy(&test.stderr)
        ));
    }
    if !command(&p)
        .arg("-version")
        .output()
        .map_err(err)?
        .status
        .success()
    {
        return Err("FFprobe no disponible junto a FFmpeg".into());
    }
    Ok(
        json!({"available":true,"encoder":"libx264","version":String::from_utf8_lossy(&version.stdout).lines().next().unwrap_or("")}),
    )
}
pub fn audio(job: &Job, bytes: &[u8]) -> Result<()> {
    if job.encoding.load(Ordering::SeqCst)
        || job.canceled.load(Ordering::SeqCst)
        || !job.spec.soundtrack
    {
        return Err("El trabajo no admite audio".into());
    }
    let expected = job.spec.frames as usize * (48000 / job.spec.fps) as usize * 4;
    if bytes.len() != 44 + expected
        || &bytes[0..4] != b"RIFF"
        || &bytes[8..16] != b"WAVEfmt "
        || &bytes[36..40] != b"data"
        || u32::from_le_bytes(bytes[16..20].try_into().unwrap()) != 16
        || u16::from_le_bytes(bytes[20..22].try_into().unwrap()) != 1
        || u16::from_le_bytes(bytes[22..24].try_into().unwrap()) != 2
        || u32::from_le_bytes(bytes[24..28].try_into().unwrap()) != 48000
        || u16::from_le_bytes(bytes[32..34].try_into().unwrap()) != 4
        || u16::from_le_bytes(bytes[34..36].try_into().unwrap()) != 16
        || u32::from_le_bytes(bytes[40..44].try_into().unwrap()) as usize != expected
    {
        return Err(
            "Audio PCM inválido: se requiere estéreo 48 kHz/16 bits y duración exacta".into(),
        );
    }
    crate::storage::atomic(&job.dir.join("audio.wav"), bytes)
}
fn validate_spec(spec: &VideoSpec) -> Result<()> {
    if spec.width < 64
        || spec.height < 64
        || spec.width > 1920
        || spec.height > 1920
        || !spec.width.is_multiple_of(2)
        || !spec.height.is_multiple_of(2)
        || ![24, 25, 30, 60].contains(&spec.fps)
        || spec.frames == 0
        || spec.frames > spec.fps * 180
        || spec
            .volume
            .is_some_and(|v| !v.is_finite() || !(0.0..=1.0).contains(&v))
        || spec
            .quality
            .as_ref()
            .is_some_and(|q| !["draft", "balanced", "high"].contains(&q.as_str()))
    {
        return Err("Ajustes de vídeo no válidos (máximo 1920 px, 180 s)".into());
    }
    Ok(())
}
pub fn start(root: &Path, spec: VideoSpec) -> Result<Arc<Job>> {
    validate_spec(&spec)?;
    let required =
        spec.width as u64 * spec.height as u64 * 4 * spec.frames as u64 + 100 * 1024 * 1024;
    if fs2::available_space(root).map_err(err)? < required {
        return Err("No hay espacio libre suficiente para la secuencia temporal".into());
    }
    let id = uuid::Uuid::new_v4().to_string();
    let dir = root.join("jobs").join(&id);
    fs::create_dir(&dir).map_err(err)?;
    fs::write(
        dir.join("job.json"),
        serde_json::to_vec(&spec).map_err(err)?,
    )
    .map_err(err)?;
    Ok(Arc::new(Job {
        id,
        dir,
        spec,
        next: AtomicU32::new(0),
        canceled: AtomicBool::new(false),
        encoding: AtomicBool::new(false),
    }))
}
pub fn restore_job(root: &Path, id: &str) -> Result<Arc<Job>> {
    uuid::Uuid::parse_str(id).map_err(err)?;
    let base = root.join("jobs").canonicalize().map_err(err)?;
    let dir = base.join(id).canonicalize().map_err(err)?;
    if dir.parent() != Some(base.as_path()) {
        return Err("Trabajo fuera de su carpeta".into());
    }
    let bytes = fs::read(dir.join("job.json")).map_err(err)?;
    if bytes.len() > 16384 {
        return Err("Trabajo demasiado grande".into());
    }
    let spec: VideoSpec = serde_json::from_slice(&bytes).map_err(err)?;
    validate_spec(&spec)?;
    let mut next = 0;
    while next < spec.frames {
        let path = dir.join(format!("frame-{next:06}.png"));
        let Ok(meta) = fs::metadata(&path) else {
            break;
        };
        if meta.len() < 24 || meta.len() > spec.width as u64 * spec.height as u64 * 5 {
            break;
        }
        next += 1;
    }
    if next > 0 {
        let bytes = fs::read(dir.join(format!("frame-{:06}.png", next - 1))).map_err(err)?;
        let valid = (|| {
            let mut reader = png::Decoder::new(std::io::Cursor::new(bytes))
                .read_info()
                .ok()?;
            if reader.info().width != spec.width || reader.info().height != spec.height {
                return None;
            }
            let mut output = vec![0; reader.output_buffer_size()?];
            reader.next_frame(&mut output).ok()?;
            Some(())
        })()
        .is_some();
        if !valid {
            next -= 1;
        }
    }
    Ok(Arc::new(Job {
        id: id.into(),
        dir,
        spec,
        next: AtomicU32::new(next),
        canceled: AtomicBool::new(false),
        encoding: AtomicBool::new(false),
    }))
}
pub fn job_snapshot(job: &Job) -> Result<Value> {
    let path = job.dir.join("render.json");
    if fs::metadata(&path).map_err(err)?.len() > 20 * 1024 * 1024 {
        return Err("Estado de render demasiado grande".into());
    }
    let value: Value = serde_json::from_slice(&fs::read(path).map_err(err)?).map_err(err)?;
    crate::storage::validate(&value["document"])?;
    if !["sequence", "orbit"].contains(&value["source"].as_str().unwrap_or(""))
        || !value["orbitDegrees"]
            .as_f64()
            .is_some_and(|v| v.is_finite() && v.abs() <= 360.)
    {
        return Err("Recorrido guardado inválido".into());
    }
    Ok(value)
}
pub fn pending(root: &Path) -> Result<Vec<Value>> {
    let mut jobs = vec![];
    for entry in fs::read_dir(root.join("jobs")).map_err(err)? {
        let entry = entry.map_err(err)?;
        let id = entry.file_name().to_string_lossy().into_owned();
        if let Ok(job) = restore_job(root, &id) {
            let snapshot = job_snapshot(&job).ok();
            jobs.push(json!({"id":id,"spec":job.spec,"next":job.next.load(Ordering::SeqCst),"projectId":snapshot.as_ref().map(|s| &s["document"]["id"]),"name":snapshot.as_ref().and_then(|s| s["document"]["name"].as_str()).unwrap_or("Exportación recuperable"),"resumable":snapshot.is_some(),"error":fs::read_to_string(job.dir.join("failure.txt")).unwrap_or_default()}));
        }
    }
    let order: Vec<String> = fs::read(root.join("video-queue-order.json"))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default();
    jobs.sort_by_key(|job| {
        (
            order
                .iter()
                .position(|id| job["id"] == id.as_str())
                .unwrap_or(usize::MAX),
            job["id"].as_str().unwrap_or("").to_string(),
        )
    });
    Ok(jobs)
}
pub fn queue_order(root: &Path, ids: &[String]) -> Result<()> {
    let _guard = crate::storage::mutation_lock()?;
    let jobs = pending(root)?;
    let unique: std::collections::HashSet<_> = ids.iter().collect();
    if unique.len() != ids.len()
        || jobs.len() != ids.len()
        || ids
            .iter()
            .any(|id| !jobs.iter().any(|j| j["id"] == id.as_str()))
    {
        return Err("La cola ha cambiado. Actualiza antes de reordenar.".into());
    }
    crate::storage::atomic(
        &root.join("video-queue-order.json"),
        &serde_json::to_vec(ids).map_err(err)?,
    )
}
pub fn enqueue(root: &Path, spec: VideoSpec, snapshot: Value) -> Result<String> {
    let _guard = crate::storage::mutation_lock()?;
    let queued = pending(root)?;
    if queued.len() >= 20 {
        return Err("La cola admite hasta 20 trabajos pendientes.".into());
    }
    crate::storage::validate(&snapshot["document"])?;
    let encoded = serde_json::to_vec(&snapshot).map_err(err)?;
    if encoded.len() > 20 * 1024 * 1024 {
        return Err("Estado de render demasiado grande".into());
    }
    let job = start(root, spec)?;
    let result = (|| {
        crate::storage::atomic(&job.dir.join("render.json"), &encoded)?;
        job_snapshot(&job)?;
        let mut order: Vec<String> = queued
            .iter()
            .filter_map(|j| j["id"].as_str().map(str::to_string))
            .collect();
        order.push(job.id.clone());
        crate::storage::atomic(
            &root.join("video-queue-order.json"),
            &serde_json::to_vec(&order).map_err(err)?,
        )?;
        Ok(job.id.clone())
    })();
    if result.is_err() {
        let _ = cancel(&job);
    }
    result
}
pub fn frame(job: &Job, index: u32, bytes: &[u8]) -> Result<u32> {
    if job.canceled.load(Ordering::SeqCst) {
        return Err("Exportación cancelada".into());
    }
    if job.encoding.load(Ordering::SeqCst)
        || index != job.next.load(Ordering::SeqCst)
        || index >= job.spec.frames
    {
        return Err("Fotograma fuera de orden".into());
    }
    if bytes.len() < 24
        || bytes.len() > job.spec.width as usize * job.spec.height as usize * 5
        || &bytes[..8] != b"\x89PNG\r\n\x1a\n"
        || u32::from_be_bytes(bytes[16..20].try_into().unwrap()) != job.spec.width
        || u32::from_be_bytes(bytes[20..24].try_into().unwrap()) != job.spec.height
    {
        return Err("PNG o resolución incorrectos".into());
    }
    crate::storage::atomic(&job.dir.join(format!("frame-{index:06}.png")), bytes)?;
    job.next.store(index + 1, Ordering::SeqCst);
    Ok(index + 1)
}
pub fn cancel(job: &Job) -> Result<()> {
    job.canceled.store(true, Ordering::SeqCst);
    if !job.encoding.load(Ordering::SeqCst) && job.dir.exists() {
        fs::remove_dir_all(&job.dir).map_err(err)?;
    }
    Ok(())
}
pub fn finish(root: &Path, job: Arc<Job>, explicit: Option<PathBuf>) -> Result<Value> {
    if job.next.load(Ordering::SeqCst) != job.spec.frames {
        return Err("Secuencia incompleta".into());
    }
    if job.canceled.load(Ordering::SeqCst) {
        return Err("Exportación cancelada".into());
    }
    if job.encoding.swap(true, Ordering::SeqCst) {
        return Err("Trabajo ya en codificación".into());
    }
    let result = (|| {
        let export_id = format!("recorrido-{}", job.id);
        let dest = root.join("exports").join(&export_id);
        let receipt = job.dir.join("result.json");
        if receipt.exists() && fs::metadata(&receipt).map_err(err)?.len() <= 1024 * 1024 {
            let previous: Value =
                serde_json::from_slice(&fs::read(&receipt).map_err(err)?).map_err(err)?;
            let expected = if job.spec.mp4 {
                dest.join("recorrido.mp4")
            } else {
                dest.clone()
            };
            if previous["id"] == export_id
                && previous["path"] == json!(expected)
                && expected.exists()
            {
                return Ok(previous);
            }
            return Err("El archivo final del trabajo no está disponible".into());
        }
        if !job.spec.mp4 {
            // Publish only rendered frames. The resumable job contains private project data.
            let staging = root
                .join("exports")
                .join(format!(".frames-{}", uuid::Uuid::new_v4()));
            fs::create_dir(&staging).map_err(err)?;
            let copy_result = (|| -> Result<()> {
                for index in 0..job.spec.frames {
                    if job.canceled.load(Ordering::SeqCst) {
                        return Err("Exportación cancelada".into());
                    }
                    let name = format!("frame-{index:06}.png");
                    fs::copy(job.dir.join(&name), staging.join(name)).map_err(err)?;
                }
                fs::rename(&staging, &dest).map_err(err)?;
                Ok(())
            })();
            if staging.exists() {
                let _ = fs::remove_dir_all(&staging);
            }
            copy_result?;
            return Ok(json!({"id":export_id,"path":dest,"frames":job.spec.frames,"format":"PNG"}));
        }
        if explicit.is_none() {
            if let Some(path) = native_encoder() {
                let previous = job.dir.join("native.partial.mp4");
                if previous.exists() {
                    fs::rename(
                        &previous,
                        job.dir
                            .join(format!("attempt-{}.mp4", uuid::Uuid::new_v4())),
                    )
                    .map_err(err)?;
                }
                let log = fs::File::create(job.dir.join("native.log")).map_err(err)?;
                let mut child = command(path)
                    .arg("--encode")
                    .arg(&job.dir)
                    .stdout(Stdio::null())
                    .stderr(Stdio::from(log))
                    .spawn()
                    .map_err(err)?;
                loop {
                    if job.canceled.load(Ordering::SeqCst) {
                        let _ = child.kill();
                        let _ = child.wait();
                        return Err("Exportación cancelada".into());
                    }
                    match child.try_wait().map_err(err)? {
                        Some(status) => {
                            if !status.success() {
                                return Err(fs::read_to_string(job.dir.join("native.log"))
                                    .unwrap_or_else(|_| "Falló el codificador de Windows".into()));
                            }
                            break;
                        }
                        None => thread::sleep(Duration::from_millis(100)),
                    }
                }
                let report: Value = serde_json::from_slice(
                    &fs::read(job.dir.join("native-verification.json")).map_err(err)?,
                )
                .map_err(err)?;
                if report["frames"] != job.spec.frames
                    || report["width"] != job.spec.width
                    || report["height"] != job.spec.height
                    || report["fps"] != job.spec.fps
                    || report["codec"] != "h264"
                    || report["audio"] != job.spec.soundtrack
                {
                    return Err("La verificación del vídeo no coincide con el trabajo".into());
                }
                fs::create_dir_all(&dest).map_err(err)?;
                fs::copy(job.dir.join("frame-000000.png"), dest.join("poster.png")).map_err(err)?;
                fs::write(
                    dest.join("verification.json"),
                    serde_json::to_vec_pretty(&report).map_err(err)?,
                )
                .map_err(err)?;
                fs::rename(
                    job.dir.join("native.partial.mp4"),
                    dest.join("recorrido.mp4"),
                )
                .map_err(err)?;
                return Ok(
                    json!({"id":export_id,"path":dest.join("recorrido.mp4"),"frames":job.spec.frames,"format":"MP4","verification":report}),
                );
            }
        }
        let (f, p) = paths(explicit.as_deref());
        let partial = job.dir.join("video.partial.mp4");
        let log = fs::File::create(job.dir.join("ffmpeg.log")).map_err(err)?;
        let mut encoder = command(&f);
        encoder
            .args([
                "-hide_banner",
                "-nostdin",
                "-y",
                "-framerate",
                &job.spec.fps.to_string(),
                "-i",
            ])
            .arg(job.dir.join("frame-%06d.png"));
        if job.spec.soundtrack {
            let duration = job.spec.frames as f64 / job.spec.fps as f64;
            let imported = job.dir.join("audio.wav");
            // Synthesized fallback only when the project has no imported audio.
            let audio=format!("aevalsrc=0.055*(sin(2*PI*130.8128*t)+0.55*sin(2*PI*164.8138*t)+0.4*sin(2*PI*195.9977*t))*(0.75+0.25*sin(2*PI*t/8)):s=48000:d={duration}");
            if imported.is_file() {
                encoder.arg("-i").arg(&imported);
            } else {
                encoder.args(["-f", "lavfi", "-i", &audio]);
            }
            encoder.args([
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-af",
                &format!(
                    "volume={},afade=t=in:d=0.5,afade=t=out:st={}:d=0.5",
                    if imported.is_file() {
                        1.0
                    } else {
                        job.spec.volume.unwrap_or(0.3)
                    },
                    (duration - 0.5).max(0.0)
                ),
                "-t",
                &duration.to_string(),
            ]);
        } else {
            encoder.arg("-an");
        }
        let mut child = encoder
            .args([
                "-frames:v",
                &job.spec.frames.to_string(),
                "-c:v",
                "libx264",
                "-preset",
                match job.spec.quality.as_deref() {
                    Some("draft") => "veryfast",
                    Some("high") => "slow",
                    _ => "medium",
                },
                "-crf",
                match job.spec.quality.as_deref() {
                    Some("draft") => "24",
                    Some("high") => "16",
                    _ => "20",
                },
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
            ])
            .arg(&partial)
            .stdout(Stdio::null())
            .stderr(Stdio::from(log))
            .spawn()
            .map_err(err)?;
        loop {
            if job.canceled.load(Ordering::SeqCst) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Exportación cancelada".into());
            }
            match child.try_wait().map_err(err)? {
                Some(status) => {
                    if !status.success() {
                        return Err(fs::read_to_string(job.dir.join("ffmpeg.log"))
                            .unwrap_or_else(|_| "Falló FFmpeg".into()));
                    }
                    break;
                }
                None => thread::sleep(Duration::from_millis(100)),
            }
        }
        let output=command(&p).args(["-v","error","-select_streams","v:0","-count_frames","-show_entries","stream=codec_name,width,height,r_frame_rate,nb_read_frames,duration:format=format_name,duration","-of","json"]).arg(&partial).output().map_err(err)?;
        if !output.status.success() {
            return Err("FFprobe no pudo validar el vídeo".into());
        }
        let report: Value = serde_json::from_slice(&output.stdout).map_err(err)?;
        let stream = &report["streams"][0];
        let duration = stream["duration"]
            .as_str()
            .and_then(|s| s.parse::<f64>().ok())
            .ok_or("Duración inválida")?;
        if stream["codec_name"] != "h264"
            || stream["width"] != job.spec.width
            || stream["height"] != job.spec.height
            || stream["nb_read_frames"].as_str() != Some(job.spec.frames.to_string().as_str())
            || stream["r_frame_rate"] != format!("{}/1", job.spec.fps)
            || (duration - job.spec.frames as f64 / job.spec.fps as f64).abs()
                > 1.0 / job.spec.fps as f64
        {
            return Err("El vídeo no coincide con los ajustes solicitados".into());
        }
        fs::create_dir_all(&dest).map_err(err)?;
        if job.spec.soundtrack {
            let audio = command(&p)
                .args([
                    "-v",
                    "error",
                    "-select_streams",
                    "a:0",
                    "-show_entries",
                    "stream=codec_name,duration",
                    "-of",
                    "json",
                ])
                .arg(&partial)
                .output()
                .map_err(err)?;
            let track: Value = serde_json::from_slice(&audio.stdout).map_err(err)?;
            if !audio.status.success() || track["streams"][0]["codec_name"] != "aac" {
                return Err("No se pudo validar el audio del vídeo".into());
            }
        }
        fs::copy(job.dir.join("frame-000000.png"), dest.join("poster.png")).map_err(err)?;
        fs::write(
            dest.join("verification.json"),
            serde_json::to_vec_pretty(&report).map_err(err)?,
        )
        .map_err(err)?;
        fs::rename(&partial, dest.join("recorrido.mp4")).map_err(err)?;
        Ok(
            json!({"id":export_id,"path":dest.join("recorrido.mp4"),"frames":job.spec.frames,"format":"MP4","verification":report}),
        )
    })();
    // Persist gallery metadata before deleting the resumable project snapshot.
    let result=result.and_then(|output| {
        crate::storage::atomic(&job.dir.join("result.json"),&serde_json::to_vec(&output).map_err(err)?)?;
        if let Ok(snapshot)=job_snapshot(&job) {
          let doc=&snapshot["document"];
          if doc["id"].as_str().is_some_and(crate::storage::valid_id) {
            crate::outputs::record(root,json!({"exportId":output["id"],"path":output["path"],"projectId":doc["id"],"name":format!("{} · {}",doc["name"].as_str().unwrap_or("Proyecto"),if job.spec.mp4{"Vídeo"}else{"Secuencia"}),"kind":if job.spec.mp4{"mp4"}else{"frames"},"room":if snapshot["source"]=="sequence"{"Montaje"}else{"Escena"},"render":job.spec,"projectRevision":doc["modified"]}))?;
          }
        }
        Ok(output)
    });
    job.encoding.store(false, Ordering::SeqCst);
    if job.dir.exists() && (result.is_ok() || job.canceled.load(Ordering::SeqCst)) {
        let _ = fs::remove_dir_all(&job.dir);
    }
    if let Err(ref error) = result {
        if job.dir.exists() {
            let _ = fs::write(job.dir.join("failure.txt"), error);
        }
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn queue_survives_restart_reorders_and_preserves_snapshot() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("jobs")).unwrap();
        let spec = || VideoSpec {
            width: 64,
            height: 64,
            fps: 30,
            frames: 1,
            mp4: false,
            quality: None,
            soundtrack: false,
            volume: None,
        };
        let snapshot = |name: &str| json!({"document":{"format":"atelier-project","version":1,"id":"queue-test","name":name,"nodes":[],"resources":{}},"source":"orbit","orbitDegrees":90});
        let first = enqueue(root.path(), spec(), snapshot("Original")).unwrap();
        let second = enqueue(root.path(), spec(), snapshot("Segunda")).unwrap();
        assert_eq!(pending(root.path()).unwrap()[0]["id"], first);
        queue_order(root.path(), &[second.clone(), first.clone()]).unwrap();
        assert_eq!(pending(root.path()).unwrap()[0]["id"], second);
        assert!(queue_order(root.path(), &[first.clone(), first.clone()]).is_err());
        assert!(queue_order(root.path(), &["../unknown".into()]).is_err());
        let restored = restore_job(root.path(), &first).unwrap();
        assert_eq!(
            job_snapshot(&restored).unwrap()["document"]["name"],
            "Original"
        );
        cancel(&restored).unwrap();
        assert_eq!(pending(root.path()).unwrap().len(), 1);
        let mut invalid = snapshot("Invalid");
        invalid["source"] = json!("invalid");
        assert!(enqueue(root.path(), spec(), invalid).is_err());
        assert_eq!(pending(root.path()).unwrap().len(), 1);
    }
    #[test]
    fn png_sequence_does_not_publish_private_job_snapshot() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("jobs")).unwrap();
        fs::create_dir(root.path().join("exports")).unwrap();
        let job = start(
            root.path(),
            VideoSpec {
                width: 64,
                height: 64,
                fps: 30,
                frames: 1,
                mp4: false,
                quality: None,
                soundtrack: false,
                volume: None,
            },
        )
        .unwrap();
        let mut bytes = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut bytes, 64, 64);
            encoder.set_color(png::ColorType::Rgb);
            encoder
                .write_header()
                .unwrap()
                .write_image_data(&vec![128; 64 * 64 * 3])
                .unwrap();
        }
        frame(&job, 0, &bytes).unwrap();
        fs::write(job.dir.join("render.json"), b"PRIVATE PROJECT").unwrap();
        fs::write(job.dir.join("failure.txt"), b"PRIVATE PATH").unwrap();
        let result = finish(root.path(), job.clone(), None).unwrap();
        let dest = Path::new(result["path"].as_str().unwrap());
        assert_eq!(fs::read_dir(dest).unwrap().count(), 1);
        assert_eq!(fs::read(dest.join("frame-000000.png")).unwrap(), bytes);
        assert!(!job.dir.exists());
    }
    #[test]
    fn failed_encoding_preserves_frames_and_can_resume() {
        let root = tempfile::tempdir().unwrap();
        fs::create_dir(root.path().join("jobs")).unwrap();
        fs::create_dir(root.path().join("exports")).unwrap();
        let job = start(
            root.path(),
            VideoSpec {
                width: 64,
                height: 64,
                fps: 30,
                frames: 1,
                mp4: true,
                quality: None,
                soundtrack: false,
                volume: None,
            },
        )
        .unwrap();
        let mut bytes = vec![];
        {
            let mut encoder = png::Encoder::new(&mut bytes, 64, 64);
            encoder.set_color(png::ColorType::Rgb);
            let mut writer = encoder.write_header().unwrap();
            writer.write_image_data(&vec![120; 64 * 64 * 3]).unwrap();
        }
        frame(&job, 0, &bytes).unwrap();
        assert!(finish(
            root.path(),
            job.clone(),
            Some(PathBuf::from("Z:/missing-encoder.exe"))
        )
        .is_err());
        assert!(job.dir.join("failure.txt").exists());
        assert_eq!(fs::read(job.dir.join("frame-000000.png")).unwrap(), bytes);
        let resumed = restore_job(root.path(), &job.id).unwrap();
        assert_eq!(resumed.next.load(Ordering::SeqCst), 1);
        fs::write(job.dir.join("frame-000000.png"), &bytes[..bytes.len() / 2]).unwrap();
        let torn = restore_job(root.path(), &job.id).unwrap();
        assert_eq!(torn.next.load(Ordering::SeqCst), 0);
        cancel(&torn).unwrap();
        assert!(!job.dir.exists());
        assert!(restore_job(root.path(), "../projects").is_err());
    }
    #[test]
    fn missing_encoder_is_error() {
        assert!(probe(Some(Path::new("Z:/atelier-missing/ffmpeg.exe"))).is_err());
    }
    #[test]
    fn invalid_profile() {
        let d = tempfile::tempdir().unwrap();
        assert!(start(
            d.path(),
            VideoSpec {
                width: 1279,
                height: 720,
                fps: 30,
                frames: 150,
                mp4: false,
                quality: None,
                soundtrack: false,
                volume: None,
            }
        )
        .is_err());
    }
    #[test]
    fn cancel_cleans() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir(d.path().join("jobs")).unwrap();
        let j = start(
            d.path(),
            VideoSpec {
                width: 64,
                height: 64,
                fps: 30,
                frames: 1,
                mp4: false,
                quality: None,
                soundtrack: false,
                volume: None,
            },
        )
        .unwrap();
        cancel(&j).unwrap();
        assert!(!j.dir.exists());
    }
    #[test]
    fn quality_and_duration_limits() {
        let d = tempfile::tempdir().unwrap();
        fs::create_dir(d.path().join("jobs")).unwrap();
        let spec = VideoSpec {
            width: 64,
            height: 64,
            fps: 30,
            frames: 5400,
            mp4: false,
            quality: Some("draft".into()),
            soundtrack: false,
            volume: None,
        };
        let job = start(d.path(), spec).unwrap();
        cancel(&job).unwrap();
        let invalid = VideoSpec {
            width: 64,
            height: 64,
            fps: 30,
            frames: 5401,
            mp4: false,
            quality: Some("draft".into()),
            soundtrack: false,
            volume: None,
        };
        assert!(start(d.path(), invalid).is_err());
        let quality = VideoSpec {
            width: 64,
            height: 64,
            fps: 30,
            frames: 1,
            mp4: false,
            quality: Some("unknown".into()),
            soundtrack: false,
            volume: None,
        };
        assert!(start(d.path(), quality).is_err());
    }
}
