// In-process event bus feeding the dashboard's server-sent events stream.
import { EventEmitter } from "node:events";
import type { ServerEvent } from "../../src/lib/shared/types";

const em = new EventEmitter();
em.setMaxListeners(100);
export const publish = (e: ServerEvent) => em.emit("event", e);
export const onEvent = (f: (e: ServerEvent) => void) => { em.on("event", f); return () => { em.off("event", f); }; };
