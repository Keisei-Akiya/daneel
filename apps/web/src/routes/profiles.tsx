import { ProfileList, UploadProfile } from "@/modules/profile/client";

export function ProfilesPage() {
  let refresh: (() => Promise<void>) | undefined;
  return (
    <section class="view on profile-view">
      <div class="profile-page">
        <h1>プロファイル</h1>
        <UploadProfile onCreated={() => void refresh?.()} />
        <ProfileList refresh={(run) => (refresh = run)} />
      </div>
    </section>
  );
}
