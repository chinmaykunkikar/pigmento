"use client";

import { useQueryClient } from "@tanstack/react-query";
import { type RefObject, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ApiError } from "@/lib/queries/client";
import { qk } from "@/lib/queries/keys";
import { useCheck, useChoose } from "@/lib/queries/tidy";
import { plural } from "@/lib/search/wording";
import { mergeBrief } from "./brief";
import { foldInto, moveApart, prefersCalm } from "./motion";
import { isLikely, type Place, placeAfter, placeAt, placeFor, type Stop } from "./round";
import { type Choice, type CopySet, choiceOf, isUnfinished, statusOf, withChoice } from "./status";

const NO_SERVER = "Pigmento is not answering. Start it again, then try once more.";
const NOT_SAVED =
  "Pigmento is not answering, so what you just chose was not saved. Start it again.";
const CHANGED =
  "Those files have changed since Pigmento read them, so your last choice was not saved. Check the code first.";
const NO_COPY = "The browser didn’t allow copying. Select the text and copy it yourself.";

type Options = {
  sourceId: number;
  label: string;
  sets: CopySet[];
  stop: Stop;
  cards: RefObject<HTMLDivElement | null>;
  say: (text: string) => void;
  onLeave: () => void;
};

function checkProblem(error: Error | null): string {
  if (!error) return "";
  if (!(error instanceof ApiError)) return NO_SERVER;
  return error.status === 409
    ? "Pigmento is already reading this project. Try again in a moment."
    : `Pigmento couldn’t read the project: ${error.message}`;
}

function saveProblem(error: Error | null): string {
  if (!error) return "";
  return error instanceof ApiError && error.status === 409 ? CHANGED : NOT_SAVED;
}

type Decided = { hash: string; before: Choice };

export function useTidyUp({ sourceId, label, sets, stop, cards, say, onLeave }: Options) {
  const client = useQueryClient();
  const { choose, error } = useChoose(sourceId);
  const check = useCheck(sourceId);
  const [chosenPlace, setPlace] = useState<Place>(() => placeFor(stop, sets));
  const [history, setHistory] = useState<Decided[]>([]);
  const [best, setBest] = useState<string[]>([]);
  const [handed, setHanded] = useState<string[]>(() => unfinishedIn(sets));
  const [copied, setCopied] = useState(false);
  const [checked, setChecked] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const finish = useRef<(() => void) | null>(null);

  const now = useCallback(
    () => client.getQueryData<CopySet[]>(qk.sets(sourceId)) ?? [],
    [client, sourceId],
  );
  const isHere = ({ hash, copies }: CopySet) => hash === chosenPlace.hash && copies.length > 1;
  let place = chosenPlace;
  if (place.view === "round" && !sets.some(isHere)) place = placeFor("next", sets);
  if (place.view === "hand" && !now().some(isUnfinished)) place = placeFor("hand", sets);
  const set = sets.find(({ hash }) => hash === place.hash) ?? null;
  const unfinished = useMemo(() => sets.filter(isUnfinished), [sets]);
  const brief = useMemo(
    () => (unfinished.length > 0 ? mergeBrief(label, unfinished) : ""),
    [label, unfinished],
  );
  const canGoBack = ({ hash }: Decided) =>
    sets.some((s) => s.hash === hash && s.copies.length > 1 && s.gone.length === 0);
  const undoable = history.filter(canGoBack);

  const arrive = (next: Place) => {
    if (next.view === "hand") setHanded((old) => [...new Set([...old, ...unfinishedIn(now())])]);
    setPlace(next);
  };

  const change = (changed: CopySet, choice: Choice) => {
    choose(changed, choice);
    setCopied(false);
    setChecked(false);
  };

  const decide = (separate: boolean) => {
    if (!set) return;
    const { picked } = place;
    const keep = separate ? null : picked;
    change(set, keep === null ? "separate" : { keep });
    const decided = { hash: set.hash, before: choiceOf(set) };
    setHistory(set.gone.length > 0 ? [] : [...history, decided]);
    setBest(best.filter((hash) => hash !== set.hash));
    say(keep === null ? "Left separate" : `${keep} stays`);
    const onwards = () => arrive(placeAfter(set, now()));
    if (!cards.current || prefersCalm()) return onwards();
    const at = set.copies.findIndex(({ path }) => path === keep);
    const moves = keep === null ? moveApart(cards.current) : foldInto(cards.current, at);
    const end = () => {
      if (finish.current !== end) return;
      finish.current = null;
      flushSync(onwards);
    };
    finish.current = end;
    Promise.all(moves.map(({ finished }) => finished)).then(end, () => {});
  };

  const undo = () => {
    const last = undoable.at(-1);
    const decided = now().find(({ hash }) => hash === last?.hash);
    if (!last || !decided) return;
    setHistory(history.filter((other) => other !== last));
    change(decided, last.before);
    setPlace(placeAt(withChoice(decided, last.before)));
  };

  const pickBest = () => {
    const rest = now().filter(isLikely);
    if (rest.length === 0) return;
    for (const likely of rest) {
      const { copies, suggested } = likely;
      change(likely, { keep: copies[suggested]?.path ?? "" });
    }
    setBest(rest.map(({ hash }) => hash));
    setHistory([]);
    say(`Best copy picked in ${plural(rest.length, "set")}`);
    arrive(placeFor("hand", now()));
  };

  const pickedForYou = checked
    ? []
    : sets.filter((s) => best.includes(s.hash) && statusOf(s) === "waiting");

  const takeBack = () => {
    for (const picked of pickedForYou) change(picked, "open");
    setBest([]);
    say("Taken back");
    arrive(placeFor("next", now()));
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when the round is opened to pick for the user
  useLayoutEffect(() => {
    if (stop === "best") pickBest();
  }, []);

  const readAgain = () => {
    if (check.isPending) return;
    say("Reading the code");
    check.mutate(undefined, {
      onSuccess: (fresh) => {
        setCopied(false);
        setChecked(true);
        const left = fresh.filter(isUnfinished).length;
        say(left > 0 ? `${left} to go` : "Every chosen set is merged");
        setPlace((old) => (old.view === "hand" && left === 0 ? placeFor("hand", fresh) : old));
      },
    });
  };

  const copy = async () => {
    const worked = await navigator.clipboard.writeText(brief).then(
      () => true,
      () => false,
    );
    setCopied(worked);
    setBlocked(!worked);
    say(worked ? "Copied for your agent" : NO_COPY);
  };

  const settle = (left: CopySet, choice: "done" | "separate") => {
    change(left, choice);
    setChecked(true);
    if (!now().some(isUnfinished)) arrive(placeFor("hand", now()));
  };

  let problem = checkProblem(check.error);
  if (blocked) problem = NO_COPY;
  if (error) problem = saveProblem(error);

  return {
    place,
    set,
    brief,
    copied,
    checked,
    problem,
    reading: check.isPending,
    listed: sets.filter((s) => handed.includes(s.hash) || isUnfinished(s)),
    canUndo: undoable.length > 0,
    finish,
    decide,
    undo,
    pickBest,
    pickedForYou: pickedForYou.length,
    takeBack,
    readAgain,
    copy,
    settle,
    pick: (picked: string) => setPlace({ ...place, picked }),
    goTo: (to: CopySet) => setPlace(placeAt(to)),
    stop: () => (now().some(isUnfinished) ? arrive(placeFor("hand", now())) : onLeave()),
    carryOn: () => arrive(placeFor("next", now())),
  };
}

export type Tidying = ReturnType<typeof useTidyUp>;

function unfinishedIn(sets: CopySet[]): string[] {
  return sets.filter(isUnfinished).map(({ hash }) => hash);
}
