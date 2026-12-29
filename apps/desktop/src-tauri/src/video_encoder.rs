#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// Kept in a separate process so missing Windows media components cannot prevent the editor opening.
#[cfg(windows)]
use serde::Deserialize;
#[cfg(windows)]
use serde_json::json;
#[cfg(windows)]
use std::{
    fs,
    io::{BufReader, Cursor},
    path::{Path, PathBuf},
};
#[cfg(windows)]
use windows::{
    core::PCWSTR,
    Win32::{Media::MediaFoundation::*, System::Com::*},
};
#[cfg(windows)]
type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
#[cfg(windows)]
#[derive(Deserialize)]
struct Spec {
    width: u32,
    height: u32,
    fps: u32,
    frames: u32,
    quality: Option<String>,
    #[serde(default)]
    soundtrack: bool,
    volume: Option<f64>,
}
#[cfg(windows)]
fn err(message: &str) -> Box<dyn std::error::Error> {
    message.into()
}
#[cfg(windows)]
fn wide(path: &Path) -> Vec<u16> {
    let text = path.to_string_lossy();
    let normalized = if let Some(unc) = text.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{}", unc)
    } else {
        text.strip_prefix(r"\\?\").unwrap_or(&text).to_string()
    };
    normalized.encode_utf16().chain(Some(0)).collect()
}
#[cfg(windows)]
unsafe fn attributes() -> Result<IMFAttributes> {
    let mut attrs = None;
    MFCreateAttributes(&mut attrs, 4)?;
    attrs.ok_or_else(|| err("No se pudieron preparar atributos de vídeo"))
}
#[cfg(windows)]
unsafe fn video_type(spec: &Spec, output: bool) -> Result<IMFMediaType> {
    let media = MFCreateMediaType()?;
    media.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
    media.SetGUID(
        &MF_MT_SUBTYPE,
        if output {
            &MFVideoFormat_H264
        } else {
            &MFVideoFormat_NV12
        },
    )?;
    media.SetUINT64(
        &MF_MT_FRAME_SIZE,
        ((spec.width as u64) << 32) | spec.height as u64,
    )?;
    media.SetUINT64(&MF_MT_FRAME_RATE, ((spec.fps as u64) << 32) | 1)?;
    media.SetUINT64(&MF_MT_PIXEL_ASPECT_RATIO, (1u64 << 32) | 1)?;
    media.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
    media.SetUINT32(&MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32)?;
    media.SetUINT32(&MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32)?;
    if output {
        let quality = match spec.quality.as_deref() {
            Some("draft") => 0.07,
            Some("high") => 0.22,
            _ => 0.13,
        };
        media.SetUINT32(
            &MF_MT_AVG_BITRATE,
            (spec.width as f64 * spec.height as f64 * spec.fps as f64 * quality)
                .clamp(300000., 60000000.) as u32,
        )?;
        media.SetUINT32(&MF_MT_MPEG2_PROFILE, 77)?;
    }
    Ok(media)
}
#[cfg(windows)]
unsafe fn audio_type(output: bool) -> Result<IMFMediaType> {
    let media = MFCreateMediaType()?;
    media.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Audio)?;
    media.SetGUID(
        &MF_MT_SUBTYPE,
        if output {
            &MFAudioFormat_AAC
        } else {
            &MFAudioFormat_PCM
        },
    )?;
    media.SetUINT32(&MF_MT_AUDIO_NUM_CHANNELS, 2)?;
    media.SetUINT32(&MF_MT_AUDIO_SAMPLES_PER_SECOND, 48000)?;
    media.SetUINT32(&MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
    media.SetUINT32(
        &MF_MT_AUDIO_AVG_BYTES_PER_SECOND,
        if output { 20000 } else { 192000 },
    )?;
    if output {
        media.SetUINT32(&MF_MT_AAC_PAYLOAD_TYPE, 0)?;
        media.SetUINT32(&MF_MT_AAC_AUDIO_PROFILE_LEVEL_INDICATION, 0x29)?;
    } else {
        media.SetUINT32(&MF_MT_AUDIO_BLOCK_ALIGNMENT, 4)?;
    }
    Ok(media)
}
#[cfg(windows)]
unsafe fn sample(bytes: &[u8], time: i64, duration: i64) -> Result<IMFSample> {
    let buffer = MFCreateMemoryBuffer(bytes.len() as u32)?;
    let mut pointer = std::ptr::null_mut();
    buffer.Lock(&mut pointer, None, None)?;
    std::ptr::copy_nonoverlapping(bytes.as_ptr(), pointer, bytes.len());
    buffer.Unlock()?;
    buffer.SetCurrentLength(bytes.len() as u32)?;
    let sample = MFCreateSample()?;
    sample.AddBuffer(&buffer)?;
    sample.SetSampleTime(time)?;
    sample.SetSampleDuration(duration)?;
    Ok(sample)
}
#[cfg(windows)]
fn rgb_from_png(path: &Path, spec: &Spec) -> Result<Vec<u8>> {
    let bytes = fs::read(path)?;
    let mut decoder = png::Decoder::new(BufReader::new(Cursor::new(bytes)));
    decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = decoder.read_info()?;
    if reader.info().width != spec.width || reader.info().height != spec.height {
        return Err(err("El fotograma no coincide con la resolución solicitada"));
    }
    let mut data = vec![
        0;
        reader
            .output_buffer_size()
            .ok_or_else(|| err("PNG demasiado grande"))?
    ];
    let info = reader.next_frame(&mut data)?;
    let channels = info.color_type.samples();
    let mut rgb = Vec::with_capacity((spec.width * spec.height * 3) as usize);
    for pixel in data[..info.buffer_size()].chunks_exact(channels) {
        if channels < 3 {
            rgb.extend_from_slice(&[pixel[0]; 3]);
        } else {
            rgb.extend_from_slice(&pixel[..3]);
        }
    }
    Ok(rgb)
}
#[cfg(windows)]
fn nv12(rgb: &[u8], width: usize, height: usize) -> Vec<u8> {
    let mut output = vec![0; width * height * 3 / 2];
    let clamp = |v: f64| v.round().clamp(0., 255.) as u8;
    for y in 0..height {
        for x in 0..width {
            let i = (y * width + x) * 3;
            let r = rgb[i] as f64;
            let g = rgb[i + 1] as f64;
            let b = rgb[i + 2] as f64;
            output[y * width + x] = clamp(16. + 0.182586 * r + 0.614231 * g + 0.062007 * b);
            if x % 2 == 0 && y % 2 == 0 {
                let mut u = 0.;
                let mut v = 0.;
                for dy in 0..2 {
                    for dx in 0..2 {
                        let i = ((y + dy) * width + x + dx) * 3;
                        let r = rgb[i] as f64;
                        let g = rgb[i + 1] as f64;
                        let b = rgb[i + 2] as f64;
                        u += 128. - 0.100644 * r - 0.338572 * g + 0.439216 * b;
                        v += 128. + 0.439216 * r - 0.398942 * g - 0.040274 * b;
                    }
                }
                let i = width * height + y / 2 * width + x;
                output[i] = clamp(u / 4.);
                output[i + 1] = clamp(v / 4.);
            }
        }
    }
    output
}
#[cfg(windows)]
fn soundtrack(spec: &Spec, frame: u32) -> Vec<u8> {
    let per_frame = 48000 / spec.fps;
    let duration = spec.frames as f64 / spec.fps as f64;
    let mut bytes = Vec::with_capacity(per_frame as usize * 4);
    for i in 0..per_frame {
        let t = (frame * per_frame + i) as f64 / 48000.;
        let fade = (t / 0.5).min((duration - t) / 0.5).clamp(0., 1.);
        let value = (((t * 110. * std::f64::consts::TAU).sin()
            + (t * 165. * std::f64::consts::TAU).sin() * 0.5)
            * spec.volume.unwrap_or(0.3)
            * fade
            * 5000.) as i16;
        bytes.extend_from_slice(&value.to_le_bytes());
        bytes.extend_from_slice(&value.to_le_bytes());
    }
    bytes
}
#[cfg(windows)]
unsafe fn encode(dir: &Path, spec: &Spec, probe: bool) -> Result<serde_json::Value> {
    if spec.width < 64
        || spec.height < 64
        || spec.width > 3840
        || spec.height > 3840
        || !spec.width.is_multiple_of(2)
        || !spec.height.is_multiple_of(2)
        || ![24, 25, 30, 60].contains(&spec.fps)
        || spec.frames == 0
        || spec.frames > spec.fps * 180
        || spec
            .volume
            .is_some_and(|v| !v.is_finite() || !(0.0..=1.0).contains(&v))
    {
        return Err(err("Perfil de vídeo inválido"));
    }
    let path = dir.join("native.partial.mp4");
    if path.exists() {
        return Err(err(
            "Ya existe un vídeo temporal; conserva o retira el intento anterior",
        ));
    }
    let target = wide(&path);
    let attrs = attributes()?;
    attrs.SetUINT32(&MF_SINK_WRITER_DISABLE_THROTTLING, 1)?;
    let writer = MFCreateSinkWriterFromURL(PCWSTR(target.as_ptr()), None, &attrs)?;
    let video = writer.AddStream(&video_type(spec, true)?)?;
    writer.SetInputMediaType(video, &video_type(spec, false)?, None)?;
    let audio = if spec.soundtrack {
        let stream = writer.AddStream(&audio_type(true)?)?;
        writer.SetInputMediaType(stream, &audio_type(false)?, None)?;
        Some(stream)
    } else {
        None
    };
    let audio_file = dir.join("audio.wav");
    let imported_audio = if spec.soundtrack && audio_file.is_file() {
        let data = fs::read(audio_file)?;
        let expected = spec.frames as usize * (48000 / spec.fps) as usize * 4;
        if data.len() != 44 + expected
            || &data[0..4] != b"RIFF"
            || &data[8..16] != b"WAVEfmt "
            || &data[36..40] != b"data"
            || data[20..36] != [1, 0, 2, 0, 128, 187, 0, 0, 0, 238, 2, 0, 4, 0, 16, 0]
        {
            return Err(err("Audio WAV incompatible"));
        }
        Some(data)
    } else {
        None
    };
    writer.BeginWriting()?;
    for frame in 0..spec.frames {
        let rgb = if probe {
            (0..spec.width * spec.height)
                .flat_map(|p| {
                    [
                        (p % 256) as u8,
                        ((p / spec.width) % 256) as u8,
                        (frame * 8) as u8,
                    ]
                })
                .collect()
        } else {
            rgb_from_png(&dir.join(format!("frame-{frame:06}.png")), spec)?
        };
        let pixels = nv12(&rgb, spec.width as usize, spec.height as usize);
        let time = frame as i64 * 10000000 / spec.fps as i64;
        let end = (frame + 1) as i64 * 10000000 / spec.fps as i64;
        writer.WriteSample(video, &sample(&pixels, time, end - time)?)?;
        if let Some(audio) = audio {
            let generated;
            let bytes = if let Some(data) = &imported_audio {
                let length = (48000 / spec.fps) as usize * 4;
                let start = 44 + frame as usize * length;
                &data[start..start + length]
            } else {
                generated = soundtrack(spec, frame);
                &generated
            };
            writer.WriteSample(audio, &sample(bytes, time, end - time)?)?;
        }
        if frame % 12 == 0 || frame + 1 == spec.frames {
            fs::write(
                dir.join("native-progress.json"),
                serde_json::to_vec(&json!({"frame":frame + 1,"frames":spec.frames}))?,
            )?;
        }
    }
    writer.Finalize()?;
    drop(writer);
    let reader = MFCreateSourceReaderFromURL(PCWSTR(target.as_ptr()), None)?;
    let stream = MF_SOURCE_READER_FIRST_VIDEO_STREAM.0 as u32;
    let native = reader.GetNativeMediaType(stream, 0)?;
    let size = native.GetUINT64(&MF_MT_FRAME_SIZE)?;
    if native.GetGUID(&MF_MT_SUBTYPE)? != MFVideoFormat_H264
        || size != (((spec.width as u64) << 32) | spec.height as u64)
    {
        return Err(err("El vídeo no coincide con el perfil solicitado"));
    }
    let mut count = 0;
    let mut last_time = 0i64;
    let decoded = MFCreateMediaType()?;
    decoded.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
    decoded.SetGUID(&MF_MT_SUBTYPE, &MFVideoFormat_NV12)?;
    reader.SetCurrentMediaType(stream, None, &decoded)?;
    loop {
        let mut flags = 0;
        let mut sample = None;
        let mut time = 0;
        reader.ReadSample(
            stream,
            0,
            None,
            Some(&mut flags),
            Some(&mut time),
            Some(&mut sample),
        )?;
        if sample.is_some() {
            count += 1;
            last_time = last_time.max(time);
        }
        if flags & MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 {
            break;
        }
        if count > spec.frames + 16 {
            return Err(err("Demasiados fotogramas en el vídeo"));
        }
    }
    if count != spec.frames {
        return Err(err("El vídeo tiene una secuencia incompleta"));
    }
    if spec.soundtrack {
        let audio = reader.GetNativeMediaType(MF_SOURCE_READER_FIRST_AUDIO_STREAM.0 as u32, 0)?;
        if audio.GetGUID(&MF_MT_SUBTYPE)? != MFAudioFormat_AAC {
            return Err(err("La pista de audio no es AAC"));
        }
    }
    Ok(
        json!({"available":true,"encoder":"Windows H.264","version":"Windows Media Foundation · H.264/AAC","codec":"h264","width":spec.width,"height":spec.height,"fps":spec.fps,"frames":count,"duration":spec.frames as f64/spec.fps as f64,"lastTimestamp":last_time,"audio":spec.soundtrack,"path":path}),
    )
}
#[cfg(windows)]
fn run() -> Result<()> {
    let args: Vec<_> = std::env::args_os().skip(1).collect();
    let probe = args.first().is_some_and(|a| a == "--probe");
    let dir = if probe {
        let p = std::env::temp_dir().join(format!("atelier-video-probe-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&p)?;
        p
    } else if args.len() == 2 && args[0] == "--encode" {
        PathBuf::from(&args[1]).canonicalize()?
    } else {
        return Err(err("Invocación del codificador inválida"));
    };
    let spec = if probe {
        Spec {
            width: 64,
            height: 64,
            fps: 30,
            frames: 6,
            quality: None,
            soundtrack: true,
            volume: Some(0.2),
        }
    } else {
        let p = dir.join("job.json");
        if fs::metadata(&p)?.len() > 16384 {
            return Err(err("Trabajo de vídeo demasiado grande"));
        }
        serde_json::from_slice(&fs::read(p)?)?
    };
    let result = unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
        MFStartup(MF_VERSION, MFSTARTUP_FULL)?;
        let r = encode(&dir, &spec, probe);
        let _ = MFShutdown();
        CoUninitialize();
        r
    };
    if probe {
        let _ = fs::remove_file(dir.join("native.partial.mp4"));
        let _ = fs::remove_file(dir.join("native-progress.json"));
        let _ = fs::remove_dir(&dir);
    }
    let report = result?;
    println!("{report}");
    if !probe {
        fs::write(
            dir.join("native-verification.json"),
            serde_json::to_vec_pretty(&report)?,
        )?;
    }
    Ok(())
}
#[cfg(windows)]
fn main() {
    if let Err(error) = run() {
        eprintln!("No se pudo codificar el vídeo con Windows: {error}");
        std::process::exit(1);
    }
}
#[cfg(not(windows))]
fn main() {
    eprintln!("El codificador de Windows Media Foundation solo está disponible en Windows");
    std::process::exit(1);
}
