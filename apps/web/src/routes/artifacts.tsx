import { ArtifactGallery, removeArtifact } from "@/modules/job/client";

export function ArtifactsPage() {
  return <ArtifactGallery onDelete={removeArtifact} />;
}
