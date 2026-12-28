/**
 * The one page of the add-in: the pane, and the functions its ribbon buttons run.
 *
 * Microsoft's shared runtime puts both in one page, so a button can open the pane without
 * losing the review in it (ADR-0193).
 */
import "../commands/commands";
import { start } from "./bootstrap";

start();
