// Something carved into a flat stone and gilded: the names of people, in whatever alphabet they have.
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';

const FACE = "'Grenze Gotisch', serif";

export class Plaque {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvas = document.createElement('canvas');
  private readonly texture: CanvasTexture;
  constructor(wide: number, high: number, private readonly ink: string) {
    this.canvas.width = Math.round(wide * 130);
    this.canvas.height = Math.round(high * 130);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.mesh = new Mesh(new PlaneGeometry(wide, high), new MeshBasicMaterial({ map: this.texture, transparent: true, depthWrite: false }));
  }
  /** Lines one under the other, each as large as fits: parts of the height. */
  write(lines: string[], share: number[]) {
    // Once the letters are there; the last thing written stays.
    const wanted = (this.wanted = lines.join('\n'));
    void document.fonts.load(`60px ${FACE}`, wanted).finally(() => wanted === this.wanted && this.carve(lines, share));
  }
  private wanted = '';
  private carve(lines: string[], share: number[]) {
    const { canvas } = this;
    const pen = canvas.getContext('2d')!;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    const sizes = lines.map((text, i) => {
      let size = canvas.height * share[i]!;
      pen.font = `${size}px ${FACE}`;
      size *= Math.min(1, (canvas.width * 0.94) / Math.max(1, pen.measureText(text).width));
      return size;
    });
    let y = (canvas.height - sizes.reduce((sum, size) => sum + size, 0)) / 2;
    lines.forEach((text, i) => {
      pen.font = `${sizes[i]}px ${FACE}`;
      y += sizes[i]! / 2;
      pen.fillStyle = '#05061499';
      pen.fillText(text, canvas.width / 2, y + canvas.height * 0.014);
      pen.fillStyle = this.ink;
      pen.fillText(text, canvas.width / 2, y);
      y += sizes[i]! / 2;
    });
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
