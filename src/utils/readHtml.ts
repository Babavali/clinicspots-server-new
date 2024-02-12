import * as fs from "fs";

export function readHTML(path: string) {
  try {
    return fs.readFileSync(path, { encoding: "utf-8" });
  } catch (err: any) {
    throw new Error(err?.message);
  }
}
