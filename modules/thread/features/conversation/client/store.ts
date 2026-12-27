import { useNavigate } from "@tanstack/solid-router";
import { createSignal } from "solid-js";
import { v7 as uuidv7 } from "uuid";
import { fieldDefaults, pluginById } from "@/modules/plugin/client";
import {
  readDrafts,
  writeDrafts,
} from "@/modules/thread/features/conversation/client/draft-storage";
import {
  createTransition,
  initialState,
  type State,
} from "@/modules/thread/features/conversation/client/state";

export const transition = createTransition({ fieldDefaults, pluginById });

const [state, setState] = createSignal<State>({ ...initialState(), ...readDrafts() });

const dispatch = (event: Parameters<typeof transition>[1]) => {
  const next = setState((current) => transition(current, event));
  writeDrafts(next);
  return next;
};

export function useThreadSession() {
  const navigate = useNavigate();
  const visit = (id: string) => {
    void navigate({ to: "/chat/$id", params: { id } } as never);
  };

  return {
    get state() {
      return state();
    },
    dispatch,
    visit,
    newThreadId: () => uuidv7(),
    open: (id: string) => {
      dispatch({ type: "open-chat", id });
      visit(id);
    },
    startNew: () => {
      dispatch({ type: "new-chat" });
      void navigate({ to: "/" });
    },
  };
}
