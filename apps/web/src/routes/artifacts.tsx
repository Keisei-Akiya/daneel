import { ArtifactGallery, removeArtifact } from "@/modules/job/client";

import { useThreadSession } from "@/modules/thread/client";

export function ArtifactsPage() {
  const session = useThreadSession();
  return (
    <ArtifactGallery
      onDelete={removeArtifact}
      onProfile={(imageUrl) => {
        const threadId = session.newThreadId();
        session.dispatch({ type: "profile-from-artifact", threadId, imageUrl });
        session.visit(threadId);
      }}
    />
  );
}
