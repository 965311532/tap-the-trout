// Something painted on a flat board: the names of people, in whatever alphabet they have.
import { CanvasTexture, Mesh, MeshLambertMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

export class Plaque {
  readonly mesh: Mesh<PlaneGeometry, MeshLambertMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  constructor(wide: number, high: number, private readonly paper: string, private readonly ink: string) {
    this.canvas.width = Math.round(wide * 130);
    this.canvas.height = Math.round(high * 130);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.mesh = new Mesh(new PlaneGeometry(wide, high), new MeshLambertMaterial({ map: this.texture }));
    this.mesh.receiveShadow = true;
  }
  /** Lines, the first the biggest, each as large as fits. */
  write(lines: string[], share = [0.56, 0.34, 0.24]) {
    const { canvas } = this;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = this.paper;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.fillStyle = this.ink;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const sizes = lines.map((text, i) => {
      let size = canvas.height * share[i]! * (lines.length === 1 ? 1.1 : 1);
      pen.font = `${size}px Ultra, serif`;
      size *= Math.min(1, (canvas.width * 0.9) / Math.max(1, pen.measureText(text).width));
      return size;
    });
    const all = sizes.reduce((sum, size) => sum + size * 1.12, 0);
    let y = (canvas.height - all) / 2;
    lines.forEach((text, i) => {
      pen.font = `${sizes[i]}px Ultra, serif`;
      y += sizes[i]! * 0.56;
      pen.fillText(text, canvas.width / 2, y);
      y += sizes[i]! * 0.56;
    });
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
