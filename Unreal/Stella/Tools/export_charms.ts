// Build from the existing Starborn procedural designs, centred at the hover pivot.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Group, Mesh, MeshStandardMaterial, Color } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { avatarParts, allCharmRefs, CHARM_AT, partHex } from "../../../src/room/bigThreeAvatar";
import { partGeometry } from "../../../src/room/avatarMesh";

// GLTFExporter uses the browser FileReader API for its binary output.
class NodeFileReader {
    result: ArrayBuffer | null = null;
    onloadend: (() => void) | null = null;
    async readAsArrayBuffer(blob: Blob) {
        this.result = await blob.arrayBuffer();
        this.onloadend?.();
    }
}
Object.assign(globalThis, { FileReader: NodeFileReader });
const out = process.argv[2];
if (!out) throw new Error("Give a fresh output folder");
mkdirSync(out, { recursive: true });
for (const charm of allCharmRefs()) {
    const look = { sun: charm.sign, moon: charm.sign, rising: charm.sign, charm,
        shades: { fire: 0, earth: 0, air: 0, water: 0 } as const };
    const group = new Group();
    const materials = new Map<string, MeshStandardMaterial>();
    const name = `SM_Stella_Charm_${String(charm.sign).padStart(2,"0")}_${charm.variant}`;
    group.name = name;
    for (const p of avatarParts(look).charm) {
        const hex = partHex(p, look);
        const key = hex + "_" + p.emit;
        if (!materials.has(key)) {
            const colour = new Color(hex);
            materials.set(key, new MeshStandardMaterial({
                name: name + "_" + key.replace("#","").replace(".","_"),
                color: colour, metalness: p.role === "gold" ? 0.6 : 0.1, roughness: 0.42,
                emissive: p.emit > 0 ? colour : new Color(0), emissiveIntensity: Math.min(1,p.emit*0.6)
            }));
        }
        const mesh = new Mesh(partGeometry(p), materials.get(key));
        mesh.position.set(p.pos[0]-CHARM_AT[0],p.pos[1]-CHARM_AT[1],p.pos[2]-CHARM_AT[2]);
        mesh.quaternion.set(...p.quat);
        mesh.scale.set(...p.scale);
        group.add(mesh);
    }
    const buffer = await new GLTFExporter().parseAsync(group,{binary:true});
    if (!(buffer instanceof ArrayBuffer)) throw new Error(name);
    writeFileSync(join(out,name+".glb"),Buffer.from(buffer),{flag:"wx"});
}
