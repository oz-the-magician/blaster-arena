// Real three.js, minus the GPU: the renderer only updates matrices, the clock always advances 1/60 s.
import * as T from "../../dist/vendor/three.module.js";
export * from "../../dist/vendor/three.module.js";
export class WebGLRenderer {
  constructor(o = {}) {
    this.domElement = o.canvas || {};
    this.shadowMap = {};
  }
  setPixelRatio() {}
  getPixelRatio() {
    return 1;
  }
  setSize() {}
  setClearColor() {}
  compile() {}
  dispose() {}
  render(scene, camera) {
    globalThis.__lastScene = scene;
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
  }
}
export class Clock {
  getDelta() {
    return 1 / 60;
  }
}
export class TextureLoader {
  load(url, done) {
    const t = new T.Texture();
    done?.(t);
    return t;
  }
  async loadAsync() {
    return new T.Texture();
  }
}
