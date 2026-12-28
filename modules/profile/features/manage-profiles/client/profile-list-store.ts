import { createSignal } from "solid-js";
import { listProfiles, type ProfileListItem } from "./api";

export const createProfilesStore = (categoryId?: string) => {
  const [profiles, setProfiles] = createSignal<ProfileListItem[]>([]);
  const refresh = async (): Promise<void> => {
    setProfiles(await listProfiles(categoryId));
  };
  return { profiles, refresh };
};
