export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ListQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
}
