/// <reference lib="webworker" />
// Background spellchecker: loading a dictionary takes a couple of seconds and must not block typing.
import nspell from "nspell";
// LibreOffice's dictionaries. The packages don't export the files, hence the relative paths.
import enGbAff from "../../node_modules/dictionary-en-gb/index.aff?url";
import enGbDic from "../../node_modules/dictionary-en-gb/index.dic?url";
import enUsAff from "../../node_modules/dictionary-en/index.aff?url";
import enUsDic from "../../node_modules/dictionary-en/index.dic?url";
import esArAff from "../../node_modules/dictionary-es-ar/index.aff?url";
import esArDic from "../../node_modules/dictionary-es-ar/index.dic?url";
import esEsAff from "../../node_modules/dictionary-es/index.aff?url";
import esEsDic from "../../node_modules/dictionary-es/index.dic?url";
import type { TextLanguage } from "../model/language";

export type SpellRequest =
  | { id: number; language: TextLanguage; op: "check"; words: string[] }
  | { id: number; language: TextLanguage; op: "suggest"; word: string };

export type SpellResponse =
  | { id: number; op: "check"; wrong: string[] }
  | { id: number; op: "suggest"; suggestions: string[] }
  | { id: number; op: "error"; message: string };

const DICTIONARIES: Record<TextLanguage, [aff: string, dic: string]> = {
  // Argentina's recognizes voseo along with "tú"
  "es-AR": [esArAff, esArDic],
  "es-ES": [esEsAff, esEsDic],
  "en-US": [enUsAff, enUsDic],
  "en-GB": [enGbAff, enGbDic],
};

const text = (url: string) => fetch(url).then((r) => {
  if (!r.ok) throw new Error(`Couldn't load the dictionary (${r.status})`);
  return r.text();
});

// Only the one in use is kept: each takes tens of MB once loaded
let current: { language: TextLanguage; checker: Promise<ReturnType<typeof nspell>> } | null = null;

function checkerFor(language: TextLanguage) {
  if (current?.language !== language) {
    const [aff, dic] = DICTIONARIES[language];
    current = { language, checker: Promise.all([text(aff), text(dic)]).then(([a, d]) => nspell(a, d)) };
  }
  return current.checker;
}

self.onmessage = async (e: MessageEvent<SpellRequest>) => {
  const req = e.data;
  try {
    const sp = await checkerFor(req.language);
    const res: SpellResponse = req.op === "check"
      ? { id: req.id, op: "check", wrong: req.words.filter((w) => !sp.correct(w)) }
      : { id: req.id, op: "suggest", suggestions: sp.suggest(req.word) };
    self.postMessage(res);
  } catch (err) {
    self.postMessage({ id: req.id, op: "error", message: String(err) } satisfies SpellResponse);
  }
};
