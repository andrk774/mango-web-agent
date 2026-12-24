// Build the bundled example with Node 22 and three 0.180.0
const T = require('three'),
  fs = require('node:fs');
global.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
(async () => {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const base = new T.Group();
  base.name = 'Mango';
  const jewel = new T.Group();
  jewel.name = 'Crystal';
  base.add(jewel);
  function mesh(name, parent, geometry, color, glow = 0) {
    const obj = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({
        color,
        emissive: glow,
        flatShading: true,
        roughness: 0.29,
        metalness: 0.22,
      }),
    );
    obj.name = name;
    parent.add(obj);
    return obj;
  }
  mesh('Jade', jewel, new T.OctahedronGeometry(0.62), 0x33e4cb, 0x023b33).scale.y = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    mesh('Shard' + i, jewel, new T.OctahedronGeometry(0.167), 0xb4a2ff, 0x3b1a6d).position.set(
      0.87 * Math.sin(a),
      0,
      0.87 * Math.cos(a),
    );
  }
  const halo = mesh('Halo', jewel, new T.TorusGeometry(0.86, 0.022, 8, 48), 0xffac32, 0x9b470e);
  halo.rotation.x = Math.PI / 2;
  mesh('Plinth', base, new T.CylinderGeometry(0.76, 1, 0.23, 8), 0x64609e).position.y = -1.34;
  mesh('Trim', base, new T.CylinderGeometry(0.98, 1, 0.04, 8), 0x72f9ec, 0x1cafa0).position.y = -1.46;
  const clock = [0, 1, 2, 3, 4],
    y = new T.Vector3(0, 1, 0);
  const spin = new T.QuaternionKeyframeTrack(
    'Crystal.quaternion',
    clock,
    clock.flatMap((i) => new T.Quaternion().setFromAxisAngle(y, (i * Math.PI) / 2).toArray()),
  );
  const bob = new T.VectorKeyframeTrack(
    'Crystal.position',
    clock,
    clock.flatMap((i) => [0, i % 2 ? 0.32 : 0, 0]),
  );
  const buf = await new GLTFExporter().parseAsync(base, {
    binary: true,
    animations: [new T.AnimationClip('Orbit', 4, [spin, bob]), new T.AnimationClip('Float', 4, [bob])],
  });
  fs.writeFileSync('examples/Mango-Crystal.glb', new Uint8Array(buf));
})();
