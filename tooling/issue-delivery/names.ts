export const taskQueue = "daneel-issue-delivery";
export const workflowId = (issueNumber: number): string => `${taskQueue}-${issueNumber}`;
