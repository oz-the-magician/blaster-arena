// Loads the real GLB geometry and animations from disk; textures are dropped (no image decoder in Node).
import fs from "node:fs";
import { GLTFLoader as Real } from "../../dist/vendor/GLTFLoader.js";
export class GLTFLoader {
  async loadAsync(url) {
    const b = fs.readFileSync(new URL("../../dist/" + url, import.meta.url)),
      end = 20 + b.readUInt32LE(12),
      j = JSON.parse(b.subarray(20, end));
    delete j.images;
    delete j.textures;
    for (const m of j.materials || []) if (m.pbrMetallicRoughness) delete m.pbrMetallicRoughness.baseColorTexture;
    j.buffers[0].uri =
      "data:application/octet-stream;base64," + b.subarray(end + 8, end + 8 + b.readUInt32LE(end)).toString("base64");
    return new Real().parseAsync(JSON.stringify(j), "");
  }
}
