export class BulkUpsertResponseDto<T> {
  createdCount: number;
  updatedCount: number;

  created: T[];
  updated: T[];
}