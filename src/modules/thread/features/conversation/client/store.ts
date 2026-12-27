import { useRouter } from "@void/solid";
import { createSignal } from "solid-js";
import { createStore } from "solid-js/store";
import { fieldDefaults, pluginById } from "@/modules/plugin/client";
import { readDrafts, writeDrafts } from "./draft-storage";
import { initialState, createTransition, type State } from "./state";

export const transition = createTransition({ fieldDefaults, pluginById });

const [state, setState] = createStore<State>(initialState());
const [restored, setRestored] = createSignal(false);
let sequence = 0;

const dispatch = (event: Parameters<typeof transition>[1]) => {
  const next = transition(state, event);
  setState(next);
  writeDrafts(next);
};

const restore = () => {
  if (restored()) return;
  setState(readDrafts());
  writeDrafts(state);
  setRestored(true);
};

export function useThreadSession() {
  const router = useRouter();
  const visit = (id: string) => {
    void router.visit(`/chat/${encodeURIComponent(id)}`, { preserveState: true });
  };

  return {
    state,
    restored,
    restore,
    dispatch,
    visit,
    nextSequence: () => (sequence += 1),
    open: (id: string) => {
      dispatch({ type: "open-chat", id });
      visit(id);
    },
    startNew: () => {
      dispatch({ type: "new-chat" });
      void router.visit("/", { preserveState: true });
    },
  };
}
