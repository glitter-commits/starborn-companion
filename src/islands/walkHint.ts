/** How to walk, worded for the device: phones and tablets get "Drag to walk", keyboards also get WASD. */
export function walkHow(coarse: boolean = coarsePointer()): string {
  return coarse ? "Drag to walk" : "Drag or WASD";
}

function coarsePointer(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}
