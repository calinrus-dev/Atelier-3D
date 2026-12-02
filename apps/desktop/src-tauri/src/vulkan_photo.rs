use serde::Serialize;
use std::{
    sync::mpsc,
    time::{Duration, Instant},
};
use wgpu::{util::DeviceExt, BufferUsages};

pub const MAX_PIXELS: u64 = 8_388_608;
pub const MAX_PNG_BYTES: usize = 48 * 1024 * 1024;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdapterDetails {
    pub name: String,
    pub driver: String,
    pub backend: String,
    pub timestamp_queries: bool,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Timing {
    pub round_trip_ms: f64,
    pub gpu_ms: Option<f64>,
}

pub struct PhotoFilter {
    device: wgpu::Device,
    queue: wgpu::Queue,
    pipeline: wgpu::ComputePipeline,
    pub adapter: AdapterDetails,
}
impl PhotoFilter {
    pub async fn open() -> Result<Self, String> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor {
            backends: wgpu::Backends::VULKAN,
            ..wgpu::InstanceDescriptor::new_without_display_handle()
        });
        let mut adapters = instance.enumerate_adapters(wgpu::Backends::VULKAN).await;
        adapters.retain(|a| {
            matches!(
                a.get_info().device_type,
                wgpu::DeviceType::DiscreteGpu | wgpu::DeviceType::IntegratedGpu
            )
        });
        adapters.sort_by_key(|a| {
            let info = a.get_info();
            let translated =
                info.driver.to_lowercase().contains("dozen") || info.name.contains("Direct3D12");
            (
                translated,
                info.device_type != wgpu::DeviceType::DiscreteGpu,
            )
        });
        let mut last_error = "No se encontró una GPU Vulkan compatible.".to_string();
        for adapter in adapters {
            let info = adapter.get_info();
            let clock = adapter.features() & wgpu::Features::TIMESTAMP_QUERY;
            let Ok((device, queue)) = adapter
                .request_device(&wgpu::DeviceDescriptor {
                    label: Some("Atelier photo"),
                    required_features: clock,
                    ..Default::default()
                })
                .await
            else {
                continue;
            };
            let validation = device.push_error_scope(wgpu::ErrorFilter::Validation);
            let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
                label: Some("Atelier bilateral"),
                source: wgpu::ShaderSource::Wgsl(include_str!("photo_filter.wgsl").into()),
            });
            let pipeline = device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                label: Some("Atelier photo filter"),
                layout: None,
                module: &module,
                entry_point: Some("denoise"),
                compilation_options: Default::default(),
                cache: None,
            });
            if let Some(error) = validation.pop().await {
                last_error = error.to_string();
                continue;
            }
            return Ok(Self {
                device,
                queue,
                pipeline,
                adapter: AdapterDetails {
                    name: info.name,
                    driver: info.driver,
                    backend: format!("{:?}", info.backend),
                    timestamp_queries: !clock.is_empty(),
                },
            });
        }
        Err(last_error)
    }

    pub fn filter_rgba(
        &self,
        width: u32,
        height: u32,
        rgba: &[u8],
        strength: f32,
    ) -> Result<(Vec<u8>, Timing), String> {
        let pixels = u64::from(width) * u64::from(height);
        if pixels == 0
            || pixels > MAX_PIXELS
            || width > 8192
            || height > 8192
            || rgba.len() as u64 != pixels * 4
            || !(0.0..=1.0).contains(&strength)
        {
            return Err("Dimensiones o intensidad de filtro no válidas.".into());
        }
        let start = Instant::now();
        let size = pixels * 4;
        let a = self
            .device
            .create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("Photo A"),
                contents: rgba,
                usage: BufferUsages::STORAGE | BufferUsages::COPY_SRC,
            });
        let buffer = |label, size, usage| {
            self.device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label),
                size,
                usage,
                mapped_at_creation: false,
            })
        };
        let b = buffer("Photo B", size, BufferUsages::STORAGE);
        let stamp_size = if self.adapter.timestamp_queries {
            32
        } else {
            0
        };
        let staging = buffer(
            "Photo readback",
            size + stamp_size,
            BufferUsages::MAP_READ | BufferUsages::COPY_DST,
        );
        let queries = self.adapter.timestamp_queries.then(|| {
            self.device.create_query_set(&wgpu::QuerySetDescriptor {
                label: Some("Photo dispatch timings"),
                ty: wgpu::QueryType::Timestamp,
                count: 4,
            })
        });
        let mut encoder = self.device.create_command_encoder(&Default::default());
        let layout = self.pipeline.get_bind_group_layout(0);
        for (i, (src, dst)) in [(&a, &b), (&b, &a)].into_iter().enumerate() {
            let config = [width, height, 1 << i, strength.to_bits()]
                .map(u32::to_le_bytes)
                .concat();
            let uniform = self
                .device
                .create_buffer_init(&wgpu::util::BufferInitDescriptor {
                    label: Some("Photo settings"),
                    contents: &config,
                    usage: BufferUsages::UNIFORM,
                });
            let entries = [src, dst, &uniform].map(|buf| buf.as_entire_binding());
            let bindings = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: None,
                layout: &layout,
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: entries[0].clone(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: entries[1].clone(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: entries[2].clone(),
                    },
                ],
            });
            let stamps = queries.as_ref().map(|q| wgpu::ComputePassTimestampWrites {
                query_set: q,
                beginning_of_pass_write_index: Some(i as u32 * 2),
                end_of_pass_write_index: Some(i as u32 * 2 + 1),
            });
            let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
                label: Some("Photo denoise"),
                timestamp_writes: stamps,
            });
            pass.set_pipeline(&self.pipeline);
            pass.set_bind_group(0, &bindings, &[]);
            pass.dispatch_workgroups(width.div_ceil(8), height.div_ceil(8), 1);
        }
        encoder.copy_buffer_to_buffer(&a, 0, &staging, 0, size);
        if let Some(q) = &queries {
            let resolved = buffer(
                "Photo timestamps",
                32,
                BufferUsages::QUERY_RESOLVE | BufferUsages::COPY_SRC,
            );
            encoder.resolve_query_set(q, 0..4, &resolved, 0);
            encoder.copy_buffer_to_buffer(&resolved, 0, &staging, size, 32);
        }
        let submission = self.queue.submit(Some(encoder.finish()));
        let (send, recv) = mpsc::channel();
        staging.slice(..).map_async(wgpu::MapMode::Read, move |r| {
            let _ = send.send(r);
        });
        self.device
            .poll(wgpu::PollType::Wait {
                submission_index: Some(submission),
                timeout: Some(Duration::from_secs(30)),
            })
            .map_err(|e| e.to_string())?;
        recv.recv_timeout(Duration::from_secs(2))
            .map_err(|e| e.to_string())?
            .map_err(|e| e.to_string())?;
        let data = staging
            .slice(..)
            .get_mapped_range()
            .map_err(|e| e.to_string())?;
        let output = data[..size as usize].to_vec();
        let gpu_ms = if queries.is_some() {
            let ticks: Vec<_> = data[size as usize..]
                .chunks_exact(8)
                .map(|p| u64::from_le_bytes(p.try_into().unwrap()))
                .collect();
            Some(
                ((ticks[1].saturating_sub(ticks[0])) + (ticks[3].saturating_sub(ticks[2]))) as f64
                    * f64::from(self.queue.get_timestamp_period())
                    / 1e6,
            )
        } else {
            None
        };
        drop(data);
        staging.unmap();
        Ok((
            output,
            Timing {
                round_trip_ms: start.elapsed().as_secs_f64() * 1000.0,
                gpu_ms,
            },
        ))
    }
}

pub fn decode_png(bytes: &[u8]) -> Result<(u32, u32, Vec<u8>), String> {
    if bytes.len() > MAX_PNG_BYTES {
        return Err("La foto supera el tamaño admitido.".into());
    }
    let mut decoder = png::Decoder::new(std::io::Cursor::new(bytes));
    decoder.set_transformations(png::Transformations::EXPAND | png::Transformations::STRIP_16);
    let mut reader = decoder.read_info().map_err(|e| e.to_string())?;
    let (w, h) = (reader.info().width, reader.info().height);
    if u64::from(w) * u64::from(h) > MAX_PIXELS || w > 8192 || h > 8192 {
        return Err("La foto supera el tamaño admitido.".into());
    }
    let mut data = vec![0; reader.output_buffer_size().ok_or("Imagen no válida")?];
    let frame = reader.next_frame(&mut data).map_err(|e| e.to_string())?;
    data.truncate(frame.buffer_size());
    let rgba = match frame.color_type {
        png::ColorType::Rgba => data,
        png::ColorType::Rgb => data
            .chunks_exact(3)
            .flat_map(|p| [p[0], p[1], p[2], 255])
            .collect(),
        png::ColorType::Grayscale => data.into_iter().flat_map(|v| [v, v, v, 255]).collect(),
        png::ColorType::GrayscaleAlpha => data
            .chunks_exact(2)
            .flat_map(|p| [p[0], p[0], p[0], p[1]])
            .collect(),
        _ => return Err("Formato de color no compatible.".into()),
    };
    Ok((w, h, rgba))
}

pub fn encode_png(width: u32, height: u32, rgba: &[u8]) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut bytes, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_source_srgb(png::SrgbRenderingIntent::Perceptual);
        let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
        writer.write_image_data(rgba).map_err(|e| e.to_string())?;
    }
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn png_roundtrip_preserves_every_rgba_channel() {
        let rgba = [99, 70, 30, 0, 40, 50, 60, 127, 10, 20, 30, 255];
        let encoded = encode_png(3, 1, &rgba).unwrap();
        let (width, height, decoded) = decode_png(&encoded).unwrap();
        assert_eq!((width, height), (3, 1));
        assert_eq!(decoded, rgba);
    }

    #[test]
    fn rejects_invalid_and_oversized_images() {
        assert!(decode_png(b"invalid").is_err());
        let oversized = encode_png(8193, 1, &vec![0; 8193 * 4]).unwrap();
        assert!(decode_png(&oversized).is_err());
    }
}
