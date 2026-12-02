// RGBA8 from the tone-mapped photo, with straight alpha. Packed buffers have no row padding.
struct Settings { width:u32, height:u32, step:u32, strength:f32 }
@group(0) @binding(0) var<storage,read> source:array<u32>;
@group(0) @binding(1) var<storage,read_write> target_pixels:array<u32>;
@group(0) @binding(2) var<uniform> settings:Settings;

@compute @workgroup_size(8,8,1)
fn denoise(@builtin(global_invocation_id) id:vec3<u32>){
  if(id.x>=settings.width || id.y>=settings.height){return;}
  let index=id.y*settings.width+id.x;
  let center=unpack4x8unorm(source[index]);
  if(center.a==0.0){target_pixels[index]=source[index];return;}
  var total=vec3<f32>(0.0); var weights=0.0;
  let sigma=0.035+settings.strength*0.095;
  for(var oy=-1;oy<=1;oy++){
    for(var ox=-1;ox<=1;ox++){
      let x=clamp(i32(id.x)+ox*i32(settings.step),0,i32(settings.width)-1);
      let y=clamp(i32(id.y)+oy*i32(settings.step),0,i32(settings.height)-1);
      let sample_color=unpack4x8unorm(source[u32(y)*settings.width+u32(x)]);
      let diff=center.rgb-sample_color.rgb;
      let alpha_diff=center.a-sample_color.a;
      let spatial=f32((2-abs(ox))*(2-abs(oy)));
      let weight=spatial*sample_color.a*exp(-dot(diff,diff)/(3.0*sigma*sigma)-alpha_diff*alpha_diff*96.0);
      total+=sample_color.rgb*weight; weights+=weight;
    }
  }
  target_pixels[index]=pack4x8unorm(vec4<f32>(mix(center.rgb,total/weights,settings.strength),center.a));
}
