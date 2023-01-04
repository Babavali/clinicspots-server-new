import { PageMetaDtoParameters } from "../interfaces";

export class PageMetaDto {
  readonly page: number;
  readonly per_page: number;
  readonly total: number;
  readonly page_count: number;
  readonly has_previous_page: boolean;
  readonly has_next_page: boolean;

  constructor({ total, pageOptionsDto }: PageMetaDtoParameters) {
    this.page = pageOptionsDto?.page || 1;
    this.per_page = pageOptionsDto?.perPage || 10;
    this.total = total;
    this.page_count = Math.ceil(this.total / this.per_page);
    this.has_previous_page = this.page > 1;
    this.has_next_page = this.page < this.page_count;
  }
}
