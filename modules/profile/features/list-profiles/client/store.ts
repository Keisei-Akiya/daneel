import { createSignal } from "solid-js";
import { listProfiles, type ProfileListItem } from "./api";

export const createProfilesStore = () => {
  const [profiles, setProfiles] = createSignal<ProfileListItem[]>([]);
  const refresh = async (): Promise<void> => {
    setProfiles(await listProfiles());
  };
  return { profiles, refresh };
};
