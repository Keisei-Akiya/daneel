export const PAGE_SIZE = 15;

const toArtifactItem = (record: { jobId: string; storageKey: string }) => ({
  jobId: record.jobId,
  imageUrl: `/api/${record.storageKey}`,
});

export const toPage = (records: { id: string; jobId: string; storageKey: string }[]) => ({
  artifacts: records.slice(0, PAGE_SIZE).map(toArtifactItem),
  next: records.length > PAGE_SIZE ? records[PAGE_SIZE - 1].id : null,
});
