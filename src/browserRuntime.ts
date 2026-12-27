export const local = false,
  cloud = false;
function unavailable(): never {
  throw Error("Generative providers require the Node server.");
}
export {
  unavailable as structured,
  unavailable as localApplication,
  unavailable as localLesson,
};
