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
pub fn probe(explicit: Option<&Path>) -> Result<Value> {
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
pub fn start(root: &Path, spec: VideoSpec) -> Result<Arc<Job>> {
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
    fs::write(job.dir.join(format!("frame-{index:06}.png")), bytes).map_err(err)?;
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
        if !job.spec.mp4 {
            fs::rename(&job.dir, &dest).map_err(err)?;
            return Ok(json!({"id":export_id,"path":dest,"frames":job.spec.frames,"format":"PNG"}));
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
            // Original synthesized C major pad. No downloaded or licensed recording.
            let audio=format!("aevalsrc=0.055*(sin(2*PI*130.8128*t)+0.55*sin(2*PI*164.8138*t)+0.4*sin(2*PI*195.9977*t))*(0.75+0.25*sin(2*PI*t/8)):s=48000:d={duration}");
            encoder.args([
                "-f",
                "lavfi",
                "-i",
                &audio,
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
                    job.spec.volume.unwrap_or(0.3),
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
        fs::create_dir(&dest).map_err(err)?;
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
        fs::rename(&partial, dest.join("recorrido.mp4")).map_err(err)?;
        fs::copy(job.dir.join("frame-000000.png"), dest.join("poster.png")).map_err(err)?;
        fs::write(
            dest.join("verification.json"),
            serde_json::to_vec_pretty(&report).map_err(err)?,
        )
        .map_err(err)?;
        Ok(
            json!({"id":export_id,"path":dest.join("recorrido.mp4"),"frames":job.spec.frames,"format":"MP4","verification":report}),
        )
    })();
    job.encoding.store(false, Ordering::SeqCst);
    if job.dir.exists() {
        let _ = fs::remove_dir_all(&job.dir);
    }
    result
}
#[cfg(test)]
mod tests {
    use super::*;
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
