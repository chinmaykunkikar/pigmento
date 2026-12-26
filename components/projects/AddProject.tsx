"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { Key } from "../search/Matches";
import { ProjectPicker } from "./ProjectPicker";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (id: number) => void;
  onClosed: () => void;
};

export function AddProject({ open, onOpenChange, onAdded, onClosed }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 animate-appear bg-overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            if (e.currentTarget instanceof Element) e.currentTarget.querySelector("input")?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            onClosed();
          }}
          className="fixed inset-0 z-50 mx-auto flex animate-appear flex-col bg-surface phone:inset-x-6 phone:top-[10dvh] phone:bottom-auto phone:h-[min(36rem,80dvh)] phone:max-w-160 phone:shadow-drawer"
        >
          <div className="flex flex-none items-center justify-between pt-3.5 pr-2 pb-3 pl-4 phone:pr-3 phone:pl-5">
            <Dialog.Title className="text-xl font-bold">Add a project</Dialog.Title>
            <Dialog.Close className="cursor-pointer px-2 py-1.5 text-sm font-semibold hover:underline hover:underline-offset-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
              Close
              <Key>esc</Key>
            </Dialog.Close>
          </div>
          <ProjectPicker
            className="flex-1"
            onAdded={(id) => {
              onAdded(id);
              onOpenChange(false);
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
