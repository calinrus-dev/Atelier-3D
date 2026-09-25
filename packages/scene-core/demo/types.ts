export type Vec3 = [number, number, number];
export interface ModelPart {
  name: string;
  shape: "box" | "cylinder" | "sphere";
  position: Vec3;
  dimensions: Vec3;
  rotation?: Vec3;
  radius?: number;
  materialId: string;
  visible?: boolean;
}
export type ProceduralModelRegistry = Record<string, ModelPart[]>;
