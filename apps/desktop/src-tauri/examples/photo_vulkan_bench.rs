#[path = "../src/vulkan_photo.rs"]
mod vulkan_photo;
use serde_json::{json, Value};
use std::time::Instant;
use vulkan_photo::{decode_png, encode_png, PhotoFilter};

fn distribution(mut times: Vec<f64>) -> Value {
    times.sort_by(f64::total_cmp);
    json!({"medianMs":(times[(times.len()-1)/2]+times[times.len()/2])/2.0,"p95Ms":times[(times.len()*95).div_ceil(100)-1]})
}
fn main() -> Result<(), String> {
    let started = Instant::now();
    let gpu = tauri::async_runtime::block_on(PhotoFilter::open())?;
    let init_ms = started.elapsed().as_secs_f64() * 1000.0;
    let (width, height) = (1280u32, 720u32);
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    let mut seed = 413u32;
    for y in 0..height {
        for x in 0..width {
            seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
            let base = if x < width / 2 { 65i32 } else { 200i32 };
            let v = (base + (seed >> 24) as i32 % 39 - 19) as u8;
            let alpha = if y < 6 {
                0
            } else if y < 10 {
                128
            } else {
                255
            };
            rgba.extend_from_slice(&[v, v, v, alpha]);
        }
    }
    let png = encode_png(width, height, &rgba)?;
    let (mut round, mut timestamps, mut end, mut direct) =
        (Vec::new(), Vec::new(), Vec::new(), Vec::new());
    let mut final_image = Vec::new();
    for run in 0..13 {
        let t = Instant::now();
        let (w, h, src) = decode_png(&png)?;
        let (out, timing) = gpu.filter_rgba(w, h, &src, 0.65)?;
        let result = encode_png(w, h, &out)?;
        let end_ms = t.elapsed().as_secs_f64() * 1000.0;
        if result.is_empty() {
            return Err("Empty PNG".into());
        }
        if run >= 3 {
            end.push(end_ms);
            round.push(timing.round_trip_ms);
            if let Some(v) = timing.gpu_ms {
                timestamps.push(v);
            }
            let plain = Instant::now();
            let (w, h, source) = decode_png(&png)?;
            std::hint::black_box(encode_png(w, h, &source)?);
            direct.push(plain.elapsed().as_secs_f64() * 1000.0);
        }
        final_image = out;
    }
    let (mut noise_in, mut noise_out, mut count) = (0f64, 0f64, 0usize);
    for (i, (a, b)) in rgba
        .chunks_exact(4)
        .zip(final_image.chunks_exact(4))
        .enumerate()
    {
        if a[3] != b[3] || a[3] == 0 && a != b {
            return Err("Alpha or transparent RGB changed".into());
        }
        let x = i as u32 % width;
        let reference = if x < width / 2 { 65.0 } else { 200.0 };
        if a[3] == 255 {
            noise_in += (f64::from(a[0]) - reference).powi(2);
            noise_out += (f64::from(b[0]) - reference).powi(2);
            count += 1;
            if (x == width / 2 || x + 1 == width / 2) && (f64::from(b[0]) - reference).abs() > 26.0
            {
                return Err("Edge lost".into());
            }
        }
    }
    if noise_out >= noise_in {
        return Err("Fixture noise was not reduced".into());
    }
    let report = json!({"version":1,"adapter":gpu.adapter,"resolution":[width,height],"strength":0.65,"fixture":"two tone seeded RGBA8","warmups":3,"runs":10,"deviceInitMs":init_ms,
        "gpuDispatch":if timestamps.is_empty(){Value::Null}else{distribution(timestamps)},"uploadComputeReadback":distribution(round),"decodeFilterEncode":distribution(end),"decodeEncodeWithoutFilter":distribution(direct),
        "inputRmse8bit":(noise_in/count as f64).sqrt(),"outputRmse8bit":(noise_out/count as f64).sqrt(),"alphaAndEdgeChecks":true});
    println!("{}", serde_json::to_string_pretty(&report).unwrap());
    Ok(())
}
