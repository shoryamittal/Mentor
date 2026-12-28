export const local = import.meta.env.MODE === "render",
  cloud = false;
export function structured(): never {
  throw Error("Cloud inference requires the Node server.");
}
export { localApplication, localLesson } from "../server/local";
