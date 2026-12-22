/**
 * Closed `re`/`er`, `yse`/`yze`, `ll`/`l`, `ogue`/`og`, `ence`/`ense` and
 * `ae`/`oe` spelling stems (Batch 27 / R:B2.2).
 *
 * Each stem declares the endings valid for its forms; there is no suffix
 * stripping. Unit names and technical pairs are deliberately absent.
 */
import type { SpellingStem } from "./families";

export const RE_STEMS: readonly SpellingStem[] = [
  { key: "centre", stem: "cent" },
  {
    key: "theatre",
    stem: "theat",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
  {
    key: "spectre",
    stem: "spect",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
  {
    key: "fibre",
    stem: "fib",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
  { key: "sombre", stem: "sombr", endings: [{ a: "e", b: "er" }] },
  {
    key: "calibre",
    stem: "calibr",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
  {
    key: "sabre",
    stem: "sabr",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
  {
    key: "lustre",
    stem: "lustr",
    endings: [
      { a: "re", b: "er" },
      { a: "res", b: "ers" },
    ],
  },
];

export const YSE_STEMS: readonly SpellingStem[] = [
  { key: "analyse", stem: "anal" },
  { key: "catalyse", stem: "catal" },
  { key: "paralyse", stem: "paral" },
  { key: "breathalyse", stem: "breathal" },
  { key: "hydrolyse", stem: "hydrol" },
];

export const LL_STEMS: readonly SpellingStem[] = [
  { key: "travel", stem: "trave" },
  { key: "cancel", stem: "cance" },
  { key: "label", stem: "labe" },
  { key: "model", stem: "mode" },
  { key: "signal", stem: "signa" },
  { key: "fuel", stem: "fue" },
  { key: "dial", stem: "dia" },
  { key: "equal", stem: "equa" },
  { key: "marvel", stem: "marve" },
  { key: "counsel", stem: "counse" },
  { key: "quarrel", stem: "quarre" },
  { key: "jewel", stem: "jewe" },
];

export const OGUE_STEMS: readonly SpellingStem[] = [
  { key: "catalogue", stem: "catal" },
  { key: "epilogue", stem: "epilog" },
  { key: "monologue", stem: "monolog" },
  { key: "prologue", stem: "prolog" },
  { key: "travelogue", stem: "travelog" },
];

export const ENCE_STEMS: readonly SpellingStem[] = [
  { key: "defence", stem: "def" },
  { key: "offence", stem: "off" },
  { key: "pretence", stem: "pret" },
];

export const AEOE_STEMS: readonly SpellingStem[] = [
  { key: "anaemia", stem: "an", endings: [{ a: "aemia", b: "emia" }] },
  {
    key: "anaesthetic",
    stem: "an",
    endings: [
      { a: "aesthetic", b: "esthetic" },
      { a: "aesthetics", b: "esthetics" },
    ],
  },
  {
    key: "archaeology",
    stem: "arch",
    endings: [
      { a: "aeology", b: "eology" },
      { a: "aeologist", b: "eologist" },
      { a: "aeologists", b: "eologists" },
      { a: "aeological", b: "eological" },
    ],
  },
  {
    key: "caesarean",
    stem: "c",
    endings: [
      { a: "aesarean", b: "esarean" },
      { a: "aesareans", b: "esareans" },
    ],
  },
  { key: "diarrhoea", stem: "diarrh", endings: [{ a: "oea", b: "ea" }] },
  { key: "gynaecology", stem: "gyn", endings: [{ a: "aecology", b: "ecology" }] },
  { key: "haemoglobin", stem: "h", endings: [{ a: "aemoglobin", b: "emoglobin" }] },
  { key: "oesophagus", stem: "", endings: [{ a: "oesophagus", b: "esophagus" }] },
  {
    key: "paediatric",
    stem: "p",
    endings: [
      { a: "aediatric", b: "ediatric" },
      { a: "aediatrics", b: "ediatrics" },
      { a: "aediatrician", b: "ediatrician" },
      { a: "aediatricians", b: "ediatricians" },
    ],
  },
];
