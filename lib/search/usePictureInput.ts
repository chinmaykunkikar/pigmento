"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { filePicture, type GivenPicture, pictureFrom } from "./picture";

const ACCEPT = ".svg,.png,.jpg,.jpeg,.webp,.gif,image/*";

function inDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[role=dialog]") !== null;
}

export function usePictureInput(listening: boolean, give: (picture: GivenPicture) => void) {
  const [over, setOver] = useState(false);
  const latest = useRef(give);
  latest.current = give;

  useEffect(() => {
    if (!listening) return;
    let depth = 0;
    const take = async (data: DataTransfer | null) => {
      const picture = data && (await pictureFrom(data));
      if (picture) latest.current(picture);
    };
    const enter = (e: DragEvent) => {
      e.preventDefault();
      depth += 1;
      setOver(true);
    };
    const hover = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setOver(false);
    };
    const drop = (e: DragEvent) => {
      e.preventDefault();
      depth = 0;
      setOver(false);
      void take(e.dataTransfer);
    };
    const paste = (e: ClipboardEvent) => {
      if (inDialog(e.target) || !e.clipboardData) return;
      const holdsPicture =
        e.clipboardData.files.length > 0 || /<svg[\s>]/i.test(e.clipboardData.getData("text"));
      if (!holdsPicture) return;
      e.preventDefault();
      void take(e.clipboardData);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", hover);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", hover);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [listening]);

  const chooseFile = useCallback(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ACCEPT;
    input.onchange = async () => {
      const [file] = input.files ?? [];
      if (file) latest.current(await filePicture(file));
    };
    input.click();
  }, []);

  return { over, chooseFile };
}
